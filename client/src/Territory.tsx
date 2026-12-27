import { useEffect, useLayoutEffect, useMemo, useRef, useState, lazy, Suspense, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type Awakened, type TerritoryTile, type FieldPlacement, type IslandMarchView, type BrickStandView, type LevitationView, type PeakFlightView, type PassiveLife, type TelekineticFlight, type FallingBrickFlight, type DarkMatterView, type LootView } from "./api";
import { fallingEndsAt } from "./fallingBrickLaw";
import { useTerrainArt, terrainImgFor, stageForTile, TERRAIN_LAYER_ORDER, TERRAIN_LAYER_ART, mixLayerOpacity, mixStands, blendedMixFace, cliffSide, floatGroupBody, onMixLayersReady, primeMixLayers, mixLayersReady, type TileMix } from "./terrainArt";
import { triangleFaceFor, squareFaceFor, affineFor, wallSeatFor, FLOOR_FRAME_W, FLOOR_FRAME_H } from "./buildingFaces";
import { PiecesMenu, isWallKind, type PieceTool, type WallKind } from "./PiecesMenu";
import { abilityByKey, abilityQualifies, elementSumsOfPlacement, qualifiedAbilities, requirementText } from "./abilities";
import EnergyTimer from "./EnergyTimer";
import FrontTitle from "./FrontTitle";
/* AWOKIN v0.8 3D (Piece 1, Nigel 2026-12-05): the voxel face
   loads only for the seat that asks for it — its textures and
   its Three.js chunk never ride the flat homeland's wire. */
const VoxelLand3D = lazy(() => import("./VoxelLand3D"));
import hallBanner from "./assets/hall-of-champions.jpg";
import meteorGif from "./assets/meteor-rain.gif";
// THE STARSEED STAGE FACES (the growth cycle, 2026-10-25):
// Nigel's Sapling of Light and Beacon, drawn by his hand
// (delivered 2026-10-24) and prepared for the map the way
// the bramble's faces were — cropped to the artwork's own
// box and resized only, never redrawn or recoloured. The
// Starseed keeps its standing face (the falling star). The
// Bastion stage has NO face yet — it is Nigel's to draw;
// a Bastion-stage seed wears the Beacon's face on the map
// until his hand delivers its own (flagged in the build
// report, never silently invented).
import glyphTreesImg from "./assets/glyphs/trees.png";
import seedSaplingArt from "./assets/starseed/sapling.png";
import seedBeaconArt from "./assets/starseed/beacon.png";
import runeStoneArt from "./assets/runes/rune-stone.png";
import shrubArt from "./assets/shrubs/shrub.png";

import FieldAwoken from "./FieldAwoken";
import { playSummonFx, playRecallPoof, playFigureRise, figureArtEls } from "./summonFx";
import { RiseChurn } from "./riseChurn";
import { TENDER_CLASSES, tenderDirOf, tenderPose, tenderCastPose, CAST_MS, type TenderClassId, type TenderDir } from "./tenderArt";
import { WEAPONS, WEAPON_ORDER, weaponImg, shieldImg, type WeaponKey } from "./weaponArt";
import { WORKING_DEFS } from "./workingsData";
import { coarsePointer, mobileLandscape, mobilePortrait, loadHotbar, saveHotbar, toggleHotbarKey, HOTBAR_MAX } from "./hotbar";
import GroundWheel, { type WheelEntry, type WheelTabId } from "./GroundWheel";
import { deckWindow, nextDeckPage } from "./deckWindow";
import {
  OBSTACLE_RADIUS_TOWER, OBSTACLE_RADIUS_SAPLING, OBSTACLE_RADIUS_BEACON,
  OBSTACLE_RADIUS_BASTION, BODY_RADIUS_TENDER, resolveSegmentOutside,
} from "./collisionLaw";
import { mergeTilesDelta } from "./territoryDelta";
import { BeaconShadowSvg, purifiedShadowBounds } from "./shadowDarkness";
import { createEnemyGlideStore, foldEnemyGlide, enemyGlidePoint, enemyGlideLive } from "./enemyGlide";
import { MovementBuffers, movementStreamEnabled, openMovementStream } from "./movementStream";
import { orderPrediction } from "./orderPrediction";
import { createJumpEngine, jumpPress, jumpPoseInfo, jumpAirborne, jumpApex, jumpFlipped, jumpRuned, jumpHoverTick, jumpHovering, jumpCurseExempt, jumpEndHover, ladderSpeedAt, ladderTable, JPHYS, type JumpEngine } from "./jump";
import { Corner, TradingCard, elementForPiece, type Element } from "./App";
import { randomWhisper, pickReturnReport } from "./whispers";
import Friends from "./Friends";
import CompaniesPanel from "./CompaniesPanel";
import type { CompanyView } from "./api";
import { useCourtMarks } from "./courtMarks";
import { trackPlayer, type TrackData } from "./trackPlayer";
import Battleground from "./Battleground";
import BuildingMenu, { buildingImage, dreamWeedStageImage } from "./BuildingMenu";
import { DreamshroomArraySvg, dreamshroomGrowth } from "./dreamshroomArray";
import { ChampionsHallSvg, CHAMPIONS_HALL_BASE_FRACTION } from "./championsHall";
import WarGrounds from "./WarGrounds";
import type { MapWorking, GrimoireState, PackView, BuildPiece, MoonShroom, RuneStanding, Shrub, DarkGrowth, WardingView, AlchemyView, StarSeed, IncursionColumn, LootEntry, DropEventView, RoomPackMode, BattleStateView } from "./api";
import { BACKPACK_FACE, faceForDrop, filterForDrop, dropSize, type DropLike } from "./dropFaces";
import {
  axialToPlate, plateToAxial, edgesOf, edgeKeyOf,
  pointInPolygon, pointSegmentDistance, segmentsCrossProper, collisionSegments,
  freePieceAt, pieceOnEdge, polygonsOverlap, matchCandidate, pieceKeyOf,
  type Pt,
} from "./buildGeometry";
import grimGlyphEngine from "./assets/glyphs/engine.png";
import grimGlyphStandard from "./assets/glyphs/standard.png";
import grimGlyphBeacon from "./assets/glyphs/beacon.png";
import grimGlyphBlade from "./assets/glyphs/blade.png";
import grimGlyphBlades from "./assets/glyphs/blades.png";
import grimGlyphCoil from "./assets/glyphs/coil.png";
import { ANIMATED_GLYPH } from "./effects";
import { batsFrameAt, holdRuneFrameAt } from "./workingFx";
import { WORKING_FACE } from "./workingFaces";
import bulwarkShieldImg from "./assets/effects/bulwark-shield.png";
import blackGateImg from "./assets/effects/black-gate.png";
const GRIM_BUNDLED: Record<string, string> = { seal: ANIMATED_GLYPH.seal, engine: grimGlyphEngine, standard: grimGlyphStandard, trees: ANIMATED_GLYPH.trees, beacon: grimGlyphBeacon, lattice: ANIMATED_GLYPH.lattice, blade: grimGlyphBlade, springblade: grimGlyphBlade, blades: grimGlyphBlades, shard: ANIMATED_GLYPH.shard, coil: grimGlyphCoil, ...WORKING_FACE };
/** The hues of the Written Light — the grimoire's filter recipes,
 *  the same as the Table's (Table.tsx). */
const GRIM_HUE_FILTERS: Record<string, string> = {
  unaligned: "none",
  tide: "hue-rotate(155deg) saturate(1.25)",
  sky: "hue-rotate(212deg) saturate(.5) brightness(1.3)",
  stone: "hue-rotate(-8deg) saturate(1.45) brightness(.97)",
  root: "hue-rotate(74deg) saturate(1.15)",
  fire: "hue-rotate(-30deg) saturate(1.6) brightness(1.06)",
};
const GRIM_HUE_GLOWS: Record<string, string> = { unaligned: "#ffd98a", tide: "#57c8ff", sky: "#cdb9ff", stone: "#e8a33d", root: "#7dd069", fire: "#ff7a33" };
import AspectCelebration from "./AspectCelebration";
import { ElementGlyph, type GlyphElement } from "./glyphs";
import { AspectAttunement } from "./AspectAttunement";
import { elementPalette } from "./palette";
import { OrbitShards, ImpactFx, HexBrick, WebCluster, WorldEventFx, GlowingHex, LayeredRain, RainRipples } from "./MatterFxSvg";
import { ELEMENT_FX, clampFx, faceForElement, type ProjectileFx, ARC_TRACE_BACK } from "./matterFx";
import { MATTER_SHARD_FRAMES, SHARD_DRAW_W, SHARD_DRAW_H, shardFlightMsFor, strikeStartsAt, shardTintFilterId, shardTintRamp, SHARD_TINT_ELEMENTS, LAUNCH_SHARD_TINTS, shardFrameViewBox } from "./matterShard";
import { flightMsForPace, sizeScaleForLevel, arcPoint, shotGrowthScale } from "./flightLaw";
import { brickFrame } from "./brickArt";
import { playElementSound } from "./elementSounds";
import { setRainAudio } from "./rainAudio";
import { BRAMBLE_GROW_MS, BRAMBLE_MOTE_GROW_MS, BRAMBLE_ASPECT, BRAMBLE_DRAW_W, BRAMBLE_CENTRE_OFF, BRAMBLE_BASE_OFF, BRAMBLE_MOTE_SCALE, brambleFrameAt, brambleMoteFrameAt } from "./brambleFx";
import { GRASS_SEQS, GRASS_DRAW_W, grassFrameAt, grassTuftSeat, grassTuftSeatWide } from "./grassFx";
import { windLeanDeg, bendDeg, grassThickness } from "./rootGrowthFx";
import { bendMode } from "./elementalBendingFx";
import { targetProfilesFor, targetWordsFor, profileAccepts } from "./workingTargets";
import { useEnemyArt } from "./enemyArt";
import { EnemyFaceSvgImage } from "./EnemyFace";
import HomelandWhisper, { useHomelandLessons } from "./HomelandWhisper";
import { pingRoadNav, useRoadWhispers } from "./EntranceRoad";
import tideImg from "./assets/terrain-iso/tide-v3-light.png";
import skyImg from "./assets/terrain-iso/sky-v3-light.png";
import stoneImg from "./assets/terrain-iso/stone-v3-light.png";
import rootImg from "./assets/terrain-iso/root-v3-light.png";
import neutralImg from "./assets/terrain-iso/neutral-v3-light.png";
import cursedImg from "./assets/terrain-iso/cursed-v3-light.png";

const TERRAIN: Record<string, string> = {
  tide: tideImg, sky: skyImg, stone: stoneImg, root: rootImg,
  neutral: neutralImg, cursed: cursedImg,
};

/** THE GRASS PASSIVE's STAND (Nigel, 2026-11-10; the dealing
 *  re-ruled 2026-11-20 — GRASS TUFT PERMANENCE, and again
 *  2026-12-02 when the stand was still swapping under the
 *  new counts): one tile's grass, drawn as tufts of his
 *  three grass Dreams — up to six tufts of however many
 *  sprigs stand, each playing the ONE sequence grassFx dealt
 *  it from the tile and its index, which it keeps for the
 *  life of the tile's grass (every viewer deals the same
 *  tufts from the tile alone — no hour in the deal, no
 *  re-deal). The stand keeps its OWN small clock, as the
 *  cast pose keeps its own brief clock: the map's one clock
 *  runs only while something moves (flights, marches,
 *  patrols), and the grass sways on quiet ground too — a
 *  passive that only moved during battles would not be
 *  standing grass at all. The timer re-renders this stand
 *  alone, never the map. The group carries the tile's dealt
 *  sequences and the sprig count, and each tuft's image its
 *  own sequence, so the proving drives can read the deal off
 *  the DOM.
 *  THE SPRIGS FILL (Nigel, 2026-11-30): past 30 sprigs the
 *  grass THICKENS toward the seams — one more tuft for
 *  every five sprigs past 30, to twelve tufts at the full
 *  stand of 60 — and the added tufts take the outer seats
 *  (grassTuftSeatWide), ringing the hex so the grass laps
 *  over the joins between tiles. At or below 30 the stand
 *  is exactly the six heart tufts it has always been: no
 *  standing tile's deal changes by a hair. (The thickening
 *  ladder still keys off the count alone since the
 *  2026-12-02 raise made the baseline the full stand: a
 *  root tile now wears all twelve tufts from birth, each
 *  drawn half size — GRASS_DRAW_W in grassFx.) */
function GrassStand({ tileId, sprigs, cx, cy, s, bend = 0 }: { tileId: number; sprigs: number; cx: number; cy: number; s: number; bend?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const iv = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(iv);
  }, []);
  const whole = Math.floor(sprigs);
  if (whole < 1) return null;
  const tufts = whole <= 30 ? Math.min(6, whole) : Math.min(12, 6 + Math.ceil((whole - 30) / 5));
  const deal = Array.from({ length: tufts }, (_, i) => grassFrameAt(now, tileId, i).seq);
  return (
    <g data-grass-tile={tileId} data-grass-seq={deal.join(",")} data-grass-sprigs={whole} pointerEvents="none">
      {Array.from({ length: tufts }, (_, i) => {
        const f = grassFrameAt(now, tileId, i);
        const seat = i < 6 ? grassTuftSeat(tileId, i) : grassTuftSeatWide(tileId, i);
        const w = GRASS_DRAW_W * s * GRASS_SEQS[f.seq].wRel * seat.scale * grassThickness(whole);
        const h = w * GRASS_SEQS[f.seq].hPerW;
        const lean = windLeanDeg(now, tileId * 0.7 + i * 1.3) + bend;
        const bx = cx + seat.dx * s, by = cy + seat.dy * s;
        return <image key={i} data-tuft-seq={f.seq} data-grass-lean={lean.toFixed(1)} href={f.src} x={bx - w / 2} y={by - h} width={w} height={h} preserveAspectRatio="none" transform={`rotate(${lean.toFixed(2)} ${bx} ${by})`} />;
      })}
    </g>
  );
}

// Per-key seating offsets for the tile <image>, in units of s (the map
// tile size), converted from source px at the image's render scale
// (dx: ×2.41/1920, dy: ×1.608/1280). Five tiles share one canvas
// template and need none; neutral's slab sits off-template in its own
// canvas (+94, −24 source px from the shared registration), so only
// neutral is nudged to seat its painted face on the lattice point.
const TERRAIN_IMG_OFFSET: Record<string, { dx: number; dy: number }> = {
  neutral: { dx: -0.1180, dy: 0.0302 },
};

// Per-key render placement for art that leaves the shared 1920x1280
// template. Nigel's cursed tile (v3, hand-drawn 2026-10-14) carries
// flame-wisps rising above its face, so its canvas is 1920x1510 with
// the face centre at (960, 790): h is the render height in units of s,
// dy lifts the image so the face — never the canvas — seats the tile.
// Content-true placement for the buildings that stand alone
// (Nigel, 2026-10-15): each canvas was measured for where its ink
// actually sits, so the BUILDING — not its transparent canvas — is
// what centers on the hex. aspect = canvas W/H; (cx, cy) = the ink's
// centre as canvas fractions; hFrac = the ink's share of the height;
// displayH = the ink's height in tile-widths (the Hall a bit bigger
// than the Tower, on his measure).
const BUILDING_PLACE: Record<string, { aspect: number; cx: number; cy: number; hFrac: number; displayH: number }> = {
  "watchtower": { aspect: 0.3922, cx: 0.5194, cy: 0.5458, hFrac: 0.8874, displayH: 2.0 },
  "hall-of-champions": { aspect: 0.5350, cx: 0.5249, cy: 0.4999, hFrac: 0.9998, displayH: 2.35 },
};

const TERRAIN_IMG_PLACE: Record<string, { dy: number; h: number }> = {
  cursed: { dy: -0.3067, h: 1.8968 },
};

// ── THE hex geometry — one source for map, overlays, and hit-testing ──
//
// The polygon IS the painted face. Fix list #13 drew the Wigner–Seitz
// (Voronoi) cell of the tile lattice — but a Voronoi cell's edges are
// the perpendicular bisectors of the neighbor vectors, and the painted
// face's slants are not: measured, that cell is 1459×961 source px
// against a face of 1730×944, so the #13 outlines crossed the painted
// edges along every slant and no basis correction could ever seat
// them. (Before #13 it was worse: a hand-tuned regular hexagon that
// shared nothing with the lattice at all.)
//
// Measured 2026-10-13 (rim-fit sweep of all six terrain PNGs, ±5 px):
// the FACE_HEX polygon below, and the lattice that translates it —
// E (1292, 470), SE (0, 948) per 796 source px. The face tiles by
// translation: its edge midpoints sit at ±E/2, ±SE/2, ±(E−SE)/2 within
// painting tolerance, so adjacent polygons share full edges by
// construction. Every hex drawn over the map — terrain tint, click
// target, hover, mist, selection — is this face at the tile's lattice
// position, so any set of them reads as ONE fitted hexmap at every
// zoom/pan, and the click target is literally the hex you see.
// The ART is canonical: where measurement and art disagree, the code
// moves, never the art.
const ISO_E: [number, number] = [1292, 470];
const ISO_SE: [number, number] = [0, 948];
const ISO_DEN = 796;

/** The lattice basis (east and south-east neighbor offsets) at a size. */
function isoBasis(size: number): { u: [number, number]; v: [number, number] } {
  const k = size / ISO_DEN;
  return { u: [ISO_E[0] * k, ISO_E[1] * k], v: [ISO_SE[0] * k, ISO_SE[1] * k] };
}

/** Axial → pixel offset, from the same basis (used with an origin). */
/** The hex's base size — the boundary every Awoken and building
 *  lives inside. Nigel (2026-10-15): the hexes were easy to clutter,
 *  so the base grew 24 → 36, still crowded to his eye, then → 54
 *  (each hex's floor area ×5 over the original). EVERY
 *  position on this map derives from this one constant times the
 *  view's zoom — a single source, so the lattice can never drift. */
export const HEX_BASE_SIZE = 54;
/** Buildings keep their own measure: the size they had when the hex
 *  base was 36. The hexes grew for room; the buildings did not grow
 *  with them (Nigel, 2026-10-15). */
export const BUILDING_BASE_SIZE = 36;
/** THE PILLARS' RADII (Nigel, 2026-10-26 — beacons and towers as
 *  pillars on the map): the client mirror of the server's registry
 *  (server/src/actions.ts, standingPillars) — the SAME numbers, in
 *  axial units, derived from the drawn widths of the faces: a
 *  watchtower's face ≈31.8 land units wide, the Sapling's ≈37.5,
 *  the Beacon's ≈64, at ≈78 land units to an axial step. PENCILS,
 *  named for Nigel's eye. A standing thing joins the reckoning by
 *  declaring its base point and its radius — the pieces still to
 *  come enter by the same declaration. */
export const PILLAR_RADIUS_TOWER = OBSTACLE_RADIUS_TOWER;
export const PILLAR_RADIUS_SAPLING = OBSTACLE_RADIUS_SAPLING;
export const PILLAR_RADIUS_BEACON = OBSTACLE_RADIUS_BEACON;
export const PILLAR_RADIUS_BASTION = OBSTACLE_RADIUS_BASTION;
/** Mirror of the server's PILLAR_SEAT_OFFSETS (server/src/
 *  actions.ts — the seat a building is DRAWN at when its hex
 *  is shared, in axial units): the pillar under a shared
 *  hex's tower stands at its drawn seat, not the heart.
 *  scripts/pillar-audit.mjs fails the push if these numbers
 *  ever drift from the server registry's. */
export const PILLAR_SEAT_OFFSETS = [
  { dq: -0.2772, dr: 0.0444 },
  { dq: 0.2772, dr: -0.2305 },
];
/** The eight facings as unit vectors — the weapon's hunting
 *  tips aim along the Tender's facing when no dark stands on
 *  the field (the Proving Ground's fallback, ported 2026-10-20). */
const DIR_VEC: Record<string, [number, number]> = {
  E: [1, 0], SE: [Math.SQRT1_2, Math.SQRT1_2], S: [0, 1], SW: [-Math.SQRT1_2, Math.SQRT1_2],
  W: [-1, 0], NW: [-Math.SQRT1_2, -Math.SQRT1_2], N: [0, -1], NE: [Math.SQRT1_2, -Math.SQRT1_2],
};
function isoOffset(q: number, r: number, size: number): { px: number; py: number } {
  const { u, v } = isoBasis(size);
  return { px: q * u[0] + r * v[0], py: q * u[1] + r * v[1] };
}

/** A tile's screen center for a given camera — the SAME math as
 *  renderGrid's tilePos (origin 250,170, pan, tray lift), factored
 *  out so the Tender's glide engine, which lives outside renderGrid,
 *  reads the land through the one geometry and can never drift from
 *  what is drawn. */
/** A floating isle's hover above its own ground (the Building
 *  System, 2026-10-19): the risen tile floats about half a hex
 *  above the newborn beneath it — near the Sage's leap peak, so
 *  a jump at its height reads as landing on the isle's face. */
export function floatLift(size: number): number { return Math.round(size * 0.48); }

/** THE FLOAT THRESHOLD (Nigel, 2026-11-09 — the floating-tiles
 *  ruling): a tile FLOATS at Z 2 and above; Z 1 stays grounded,
 *  stacked land like any other. Before this ruling every risen
 *  tile (z > 0) read as a floating isle; the one threshold now
 *  stands everywhere the game asks whether a tile floats —
 *  the render, the stride, the roads, the panel's words — and
 *  the server's FLOAT_MIN_Z is its twin. */
export const FLOAT_MIN_Z = 2;
export function tileFloats(t: { z?: number | null }): boolean { return (t.z ?? 0) >= FLOAT_MIN_Z; }
/** How high a tile hovers above its own ground: nothing at
 *  Z 1, one float-step at Z 2, climbing a step per Z beyond —
 *  the rise reads with the Z it has honestly climbed. */
export function floatRise(size: number, z: number | null | undefined): number {
  const zz = z ?? 0;
  return zz >= FLOAT_MIN_Z ? (zz - 1) * floatLift(size) : 0;
}

function tileCenterScreen(t: { q: number; r: number; height?: number; z?: number }, pan: { x: number; y: number }, zoom: number): { cx: number; cy: number } {
  const size = HEX_BASE_SIZE * zoom;
  const TRAY_LIFT = Math.round(size * 0.2);
  const { px, py } = isoOffset(t.q, t.r, size);
  return { cx: 250 + px + pan.x, cy: 170 + py + pan.y - (Math.max(1, t.height || 1) - 1) * TRAY_LIFT - floatRise(size, t.z) };
}

/** A tile's GROUND centre: its lattice place alone, with no
 *  tray lift and no float rise — the reckoning the Tender's
 *  body walks in (2026-12-15, Nigel could not walk: his stand
 *  is the bastion stack's z7 tile, height 5, whose DRAWN
 *  centre sits ~200px above its ground centre; the stride
 *  judged the hex under that drawn point and found the
 *  cursed hex three rows north, so every step was refused
 *  as cursed ground he could not even see, and the anchor
 *  report named that phantom hex to the server, which
 *  refused it by the same law). The body is a ground-plane
 *  point; only the FIGURE is drawn lifted, by tileLiftPx of
 *  the tile under him. The pillars and the build walls
 *  already reckoned in this plane (axialToScreenPt). */
function tileGroundCenterScreen(t: { q: number; r: number }, pan: { x: number; y: number }, zoom: number): { cx: number; cy: number } {
  const size = HEX_BASE_SIZE * zoom;
  const { px, py } = isoOffset(t.q, t.r, size);
  return { cx: 250 + px + pan.x, cy: 170 + py + pan.y };
}

/** How far above its ground centre a tile's face is drawn:
 *  the tray lift plus the float rise, in screen px. */
function tileLiftPx(t: { height?: number; z?: number }, zoom: number): number {
  const size = HEX_BASE_SIZE * zoom;
  return (Math.max(1, t.height || 1) - 1) * Math.round(size * 0.2) + floatRise(size, t.z);
}

/** The inverse of tileCenterScreen for ground points: a
 *  screen point read back into FRACTIONAL axial
 *  coordinates. The click law's blips become standing
 *  points through this door (Nigel, 2026-10-23): a dragged
 *  point is a place on the land, not a pixel, and it is
 *  sent to the march verb whole — never rounded to the
 *  centre of the hex it happens to fall in. */
function screenToAxial(x: number, y: number, pan: { x: number; y: number }, zoom: number): { q: number; r: number } {
  const size = HEX_BASE_SIZE * zoom;
  const { u, v } = isoBasis(size);
  const px = x - 250 - pan.x, py = y - 170 - pan.y;
  const det = u[0] * v[1] - v[0] * u[1];
  return { q: (px * v[1] - py * v[0]) / det, r: (u[0] * py - u[1] * px) / det };
}

/** The painted face, measured from the tile art (source px, relative
 *  to face center, in angular order: TL, TR, R, BR, BL, L). */
const FACE_HEX: [number, number][] = [
  [-406, -468], [415, -468], [861, -6],
  [431, 476], [-431, 472], [-870, -6],
];

/** The six corners of the painted-face polygon around (cx, cy),
 *  optionally scaled about the center (pulses, double outlines). */
function hexCellVertices(cx: number, cy: number, size: number, scale = 1): [number, number][] {
  const k = (size / ISO_DEN) * scale;
  return FACE_HEX.map(([x, y]): [number, number] => [cx + x * k, cy + y * k]);
}

/** The fitted hex cell as an SVG points string. */
function hexCellPoints(cx: number, cy: number, size: number, scale = 1): string {
  return hexCellVertices(cx, cy, size, scale).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

/** The band between two scalings of the fitted hex cell, as a
 *  path string (the outer cell and the inner cell as two
 *  subpaths, even-odd fill): a ring that hugs the cell's own
 *  shape exactly. The cursed glow's slight bleed past the rim
 *  (Nigel, 2026-11-15) is built from two of these. */
function hexRingPath(cx: number, cy: number, size: number, outerScale: number, innerScale: number): string {
  const loop = (scale: number) => hexCellVertices(cx, cy, size, scale)
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ") + " Z";
  return `${loop(outerScale)} ${loop(innerScale)}`;
}

/** The drawn width of the fitted hex cell at a horizontal line
 *  y — the face polygon's own cross-section there, read off the
 *  same vertices the tiles are drawn with, so it is exact at
 *  every zoom. */
function hexWidthAtY(cx: number, cy: number, size: number, y: number): number {
  const verts = hexCellVertices(cx, cy, size);
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < verts.length; i++) {
    const [x1, y1] = verts[i];
    const [x2, y2] = verts[(i + 1) % verts.length];
    if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
      const x = x1 + ((y - y1) / (y2 - y1)) * (x2 - x1);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
  }
  return maxX - minX;
}

/** The six wedge points of a hex (Nigel, 2026-10-18 — his design):
 *  the face divides into six FLAT-EDGED triangles — centre plus two
 *  neighbouring corners each — and the Dream Shroom's plots sit at
 *  their centroids, fitted evenly at the six points. Wedge i lies
 *  between corners i and i+1 (0 = the top wedge, then clockwise, in
 *  the FACE_HEX order). Never a pointy pie slice: the triangle's
 *  outer edge is the hex's own straight side. */
function hexWedgePoint(cx: number, cy: number, size: number, wedge: number): { x: number; y: number } {
  const verts = hexCellVertices(cx, cy, size);
  const w = ((wedge % 6) + 6) % 6;
  const a = verts[w], b = verts[(w + 1) % 6];
  return { x: cx + (a[0] - cx + (b[0] - cx)) / 3, y: cy + (a[1] - cy + (b[1] - cy)) / 3 };
}

/** The wedge a standing shroom holds: its stored wedge, or — for a
 *  row planted before the wedges were law — its seat by age among
 *  the hex's shrooms, exactly as the server seats it. */
function shroomWedgeOf(b: any, siblingsByAge: any[]): number {
  if (typeof b.wedge === "number") return b.wedge;
  const idx = siblingsByAge.findIndex(s => s.id === b.id);
  return idx >= 0 ? idx : 0;
}

/** The six edge directions of a hex, in FACE_HEX corner order
 *  (0 = top edge, then clockwise) — read by the written workings'
 *  edge geometry (grimEdgeTiles). */
const WALL_DIR_DELTAS: [number, number][] = [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0]];
interface Props {
  /** AWOKIN v0.8 3D (Piece 1, Nigel 2026-12-05): when set, the
   *  map's face is the voxel land instead of the flat svg —
   *  the same Territory underneath, the same taps walking the
   *  same door. Only the /3d seat passes it; the homeland's
   *  own face is untouched. */
  face3d?: boolean;
  tenderItems: Awakened[];
  assets: { sourceId: string; name: string; imageUrl: string; category: string }[];
  onUpdate: () => void;
  /** The First Patrol (Wake, Nigel 2026-10-17): Awoken ids sent from the
   *  wake screen's patrol banner. They arrive gathered — as the first
   *  claim's company when no ground is held yet, or readied for battle
   *  when ground already stands. */
  initialPatrolIds?: number[];
  /** The book button at the top of the locked stack
   *  (Nigel, 2026-10-17): My Deck, the same on both
   *  screens — it toggles the collection panel, which
   *  renders above the Terrain as above the home. */
  onToggleDeck?: () => void;
  deckOpen?: boolean;
  /** The Skill Zodiac's door (Nigel's directive via Law,
   *  2026-10-17): the tree-glyph button and the attunement
   *  panel's bottom entry both open the wheel. */
  onOpenZodiac?: () => void;
  /** THE ROOM's other seats (THE HOMELAND SERVES DISCORD,
   *  2026-10-28): the Tenders seated with the viewer on this
   *  land — each drawn standing at their stand in their class's
   *  own idle frame, with their name. Presence only: their
   *  companies are the land's own placements, drawn as ever. */
  roomSeats?: { tenderId: number | null; name: string; classKey: string | null; tileId: number | null; away?: boolean }[];
  /** The viewer's own seat stand, when the payload's Tender
   *  stand is not theirs (a guest in a room: the payload's
   *  stand is the host's). The viewer's figure stands where
   *  their seat stands. */
  roomSelfStand?: { tileId: number; classKey: string; weaponKey?: string | null } | null;
  /** THE ROOM'S PACK (Nigel, ruled 2026-10-28 12:54): in a
   *  room, the Pack on this face is the LAND's shared pile
   *  and its dealing law rides it — the mode, whether the
   *  viewer is the host, and the seats a host may deal to.
   *  Absent at home: the solo face stands exactly as it
   *  always has. */
  roomPack?: {
    mode: RoomPackMode;
    isHost: boolean;
    seats: { tenderId: number; name: string }[];
  } | null;
  /** THE BEACON SWITCH'S WIRE (AWOKIN v0.8 3D, Nigel
   *  2026-12-06 — the switch and the beacon's light missing
   *  from the 3D seat): on the flat face the switch stands in
   *  App's header, reading the patrol read's battle view —
   *  App's own stand, which the /3d seat never reaches (App
   *  returns the seat before its header is ever built). The
   *  battle view rides every territory snapshot this
   *  component applies, so a host that carries the switch
   *  itself (the seat) receives the slice here, the moment a
   *  snapshot lands it: the same record, the same conditions,
   *  handed up instead of read twice. Absent at home, where
   *  App's header switch stands as it always has. */
  onBeaconBattle?: (battle: BattleStateView | null) => void;
}


// MARCH SPEED LAW (War-Ground, Nigel 2026-10-16): a walker's pace is
// its element's gait — sky quickest, stone slowest — weighted by
// SIZE, and size is LEVEL (the ×1.0848077-per-level growth the map
// draws — ×1.25 originally, cut by a quarter to ×1.1875 on
// 2026-10-24, then spread the same day over the road to the new
// level-20 cap: the old nine-step total taken as nineteen steps).
// The trade-off is the law's heart: the more powerful an Awoken, the
// harder it is to move — speed divides by the square root of its
// growth, so a Lv20 sky veteran crosses a hex in ~3.5s where a Lv20
// stone one needs ~9.8s, and the young outrun them both. Mixed
// parts average by their sum; a part with no filed element votes
// the middle road (elementForPiece: the filing is the only judge).
const MARCH_SECONDS_PER_HEX: Record<string, number> = { sky: 1.6, fire: 2.2, tide: 2.6, root: 3.2, stone: 4.5, neutral: 3.0 }; // halved 2026-12-18 (Nigel: movement too fast), mirrors server
function hexDistanceAxial(aq: number, ar: number, bq: number, br: number): number {
  return (Math.abs(aq - bq) + Math.abs(ar - br) + Math.abs((aq + ar) - (bq + br))) / 2;
}

function marchSecondsPerHex(a: Awakened): number {
  const layers = a.layers ?? [];
  let pace = MARCH_SECONDS_PER_HEX.neutral;
  if (layers.length) {
    pace = layers.reduce((sum, l) => sum + (MARCH_SECONDS_PER_HEX[elementForPiece(l.name, (l as any).element)] ?? MARCH_SECONDS_PER_HEX.neutral), 0) / layers.length;
  }
  const level = Math.max(1, (a as any).level ?? Math.floor(Math.sqrt(((a as any).experience ?? 0) / 100)) ?? 1);
  return pace * Math.sqrt(Math.pow(1.0848077, level - 1));
}

// Dominant element of an Awoken, for corner motifs.
function dominantElement(a: Awakened): Element {
  const counts: Record<Element, number> = { tide: 0, sky: 0, stone: 0, root: 0, fire: 0 };
  for (const layer of a.layers ?? []) {
    const el = elementForPiece(layer.name, (layer as any).element);
    if (el !== "neutral") counts[el] = (counts[el] ?? 0) + 1;
  }
  let best: Element = "root";
  let max = -1;
  for (const [el, n] of Object.entries(counts)) {
    if (n > max) { max = n; best = el as Element; }
  }
  return best;
}

// The hex's four fixed keystone points stood here until
// 2026-10-23, when the standing-point system came out whole
// (Nigel): a figure now stands on its own stored free point
// (FieldPlacement.posQ/posR), and both readers this table
// served — the field render and the orders anchor — read
// the point instead. Nothing stands on a keystone any more.

// ORDERS BELOW THE FIGURE (Nigel, 2026-10-18): the stance picker and
// the march / company / patrol bars hang BELOW the Awoken (or the
// chosen company) they command — on the map, never in the fixed
// strip behind the deck hand. A surface asks for an anchor in
// percent of the territory view (the same 500×340 fiction the picker
// has always used); after layout, if that anchor would push the
// surface past the view's foot or sides, it is slid just inside —
// clamped into view, never flipped back behind the hand. The
// surfaces are translate(-50%, 0): the anchor is their top-centre.
function useClampedAnchor(desired: { xPct: number; yPct: number } | null) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [clamped, setClamped] = useState<{ xPct: number; yPct: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !desired) {
      if (clamped) setClamped(null);
      return;
    }
    const parent = el.offsetParent as HTMLElement | null;
    if (!parent) return;
    const viewW = parent.clientWidth, viewH = parent.clientHeight;
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!viewW || !viewH || !w || !h) return;
    let xPx = (desired.xPct / 100) * viewW;
    let yPx = (desired.yPct / 100) * viewH;
    xPx = Math.min(Math.max(xPx, w / 2 + 4), Math.max(w / 2 + 4, viewW - w / 2 - 4));
    yPx = Math.min(yPx, Math.max(0, viewH - h - 6));
    const next = { xPct: (xPx / viewW) * 100, yPct: (yPx / viewH) * 100 };
    if (!clamped || Math.abs(next.xPct - clamped.xPct) > 0.01 || Math.abs(next.yPct - clamped.yPct) > 0.01) {
      setClamped(next);
    }
  });
  if (!desired) return { ref, xPct: null as number | null, yPct: null as number | null };
  const eff = clamped ?? desired;
  return { ref, xPct: eff.xPct as number | null, yPct: eff.yPct as number | null };
}

/** THE TERRAIN CURTAIN's memory (Nigel, 2026-12-05): the
 *  loading screen is a curtain for a load, not a toll on
 *  every visit — once it has lifted in this page session it
 *  does not stand again (Territory remounts on every entry
 *  to the map; this module memory is what survives the
 *  remount). A cold page load earns the curtain again, as
 *  a cold load should. */
let terrainCurtainServed = false;

/** The curtain's shortest stay (Nigel's meteor must be
 *  SEEN crossing, and a warm load must never strobe): the
 *  lift waits for the load AND for this much of the
 *  crossing, whichever finishes last. */
const TERRAIN_CURTAIN_MIN_MS = 900;

/** The watchdog's bound: how long the curtain's progress
 *  signals are given, past the world data's landing, before
 *  the covered view's own standing is allowed to judge the
 *  load (see the watchdog in Territory). Twenty seconds —
 *  an honest load's signals land in a small fraction of it;
 *  the stall this guards against lasted minutes. */
const CURTAIN_WATCHDOG_MS = 20000;

export default function Territory({ face3d, tenderItems, assets, onUpdate, initialPatrolIds, onOpenZodiac, onToggleDeck, deckOpen, roomSeats, roomSelfStand, roomPack, onBeaconBattle }: Props) {
  const queryClient = useQueryClient();
  // The attunement panel works from this query's cache; the moment an
  // aspect is spent (applied or combined away), the cache must die —
  // a stale panel once offered already-consumed aspects and the server
  // answered "Aspect not found." (Nigel's report, 2026-10-17.)
  const refreshAspects = () => { queryClient.invalidateQueries({ queryKey: ["aspectAttunement"] }); };
  // The creator's uploaded stage art, shared cache with the workshop's
  // Terrain Stages section; tiles resolve through terrainImgFor below.
  const { data: terrainArt, isPending: terrainArtPending } = useTerrainArt();
  // THE BLENDED FACE (Nigel, 2026-11-09): the mix textures
  // composite offscreen (terrainArt's blendedMixFace); the first
  // frames may precede their loading, so repaint once when they
  // stand ready and every mixed face lands as one face.
  const [, setMixArtReady] = useState(0);
  useEffect(() => onMixLayersReady(() => {
    // A cliff art load can complete DURING a render (the browser
    // may already hold the bytes) — never set state mid-render;
    // the repaint lands on the next tick instead.
    setTimeout(() => setMixArtReady((n) => n + 1), 0);
  }), []);
  // The creator's live enemy art (UI Workspace uploads/selection),
  // resolved server-side; every enemy on the field wears it.
  const { data: enemyArtData } = useEnemyArt();
  const fireAspectImg = assets.find(a => a.category === "aspect" && (a as any).element === "fire" && /II/.test(a.name))?.imageUrl
    ?? assets.find(a => a.category === "aspect" && (a as any).element === "fire")?.imageUrl
    ?? null;
  const [selectedBuilding, setSelectedBuilding] = useState<any>(null);
  const [showBuildingMenu, setShowBuildingMenu] = useState(false);
  // PASSIVE LIVES (step 4): the server-stored roads, 3D only.
  const [passiveLives, setPassiveLives] = useState<PassiveLife[]>([]);
  const [telekineticFlights, setTelekineticFlights] = useState<TelekineticFlight[]>([]);
  // FALLING-BRICK GRAVITY (Nigel, 2026-12-15): erosion's
  // shed bricks as served falls; the land refresh waits
  // for the bounce to settle so the falling brick is the
  // brick you see, never doubled in the land beneath it.
  const [fallingBricks, setFallingBricks] = useState<FallingBrickFlight[]>([]);
  const fallingRefreshTimer = useRef<number | null>(null);
  const refreshAfterFalling = (flights: FallingBrickFlight[]) => {
    const ends = flights.length ? Math.max(...flights.map(fallingEndsAt)) : 0;
    const wait = Math.min(2600, Math.max(0, ends - Date.now()));
    if (fallingRefreshTimer.current) window.clearTimeout(fallingRefreshTimer.current);
    fallingRefreshTimer.current = window.setTimeout(() => { void refreshTerritory(); }, wait);
  };
  const [darkMatter, setDarkMatter] = useState<DarkMatterView[]>([]);
  const [lootWaiting, setLootWaiting] = useState<LootView[]>([]);
  const [demoMode, setDemoMode] = useState(false);
  // THE HOMELAND'S LESSONS (the tutorial redo, Nigel
  // 2026-10-23 23:23 + 23:33 + the shape law 23:37): the old
  // twelve-step walkthrough card that stood here — auto-shown
  // over a new Tender's first map, re-openable from a "?" —
  // is GONE, whole, with its objectives banner: a walkthrough
  // dump is exactly what the law kills. In its place, Acorn's
  // line: nine short lessons (homelandLessons.ts), each fired
  // ONCE at its system's first touch on this ground, from the
  // front screen's own first-touch registry, extended. The
  // hook is called here; the touches stand at their systems
  // (below, beside the read loop), and the speaking bubble is
  // seated in the render. A lesson never gates: it speaks
  // alongside the touch, dismissible, and every system works
  // read, unread or dismissed.
  const homeland = useHomelandLessons();
  const homelandTouchRef = useRef(homeland.touch);
  homelandTouchRef.current = homeland.touch;
  // The hand's Awoken as a ref, for the strike witness (the
  // FLIGHT LAW, 2026-11-07): a placement's shard is paced
  // by its firer's own march, reckoned from the Awoken the
  // page already holds — notePlacementStrikes reads them
  // here, never from a second fetch.
  const tenderItemsRef = useRef(tenderItems);
  tenderItemsRef.current = tenderItems;
  // THE AWARD ROAD (ENTRANCE BUILD 2, 2026-11-02): the
  // play-along's ear — the road's state turns, the companions
  // speak in step (the hook stands silent for every account
  // the Door did not mark). And the map's own opening is the
  // road's first door: Territory mounted IS the map opened.
  useRoadWhispers(homeland);
  const roadQueryClient = useQueryClient();
  useEffect(() => { pingRoadNav("map", roadQueryClient); }, [roadQueryClient]);
  const [buildings, setBuildings] = useState<any[]>([]);

  const [gameConfig, setGameConfig] = useState<any>(null);
  const [pendingTile, setPendingTile] = useState<number | null>(null);
  // Safety: clear pendingTile if selectedBuilding is lost
  useEffect(() => {
    if (pendingTile !== null && !selectedBuilding) {
      setPendingTile(null);
      setSelectedBuilders([]);
    }
  }, [pendingTile, selectedBuilding]);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [selectedBuilders, setSelectedBuilders] = useState<number[]>([]);
  // The Dream Shroom's chosen wedge in the builder popup (Nigel,
  // 2026-10-18); null lets the popup rest on the first free wedge.
  const [pendingWedge, setPendingWedge] = useState<number | null>(null);
  const [tiles, setTiles] = useState<TerritoryTile[]>([]);
  // THE BEACON'S SERVED STATE (the lighthouse switch's own
  // record): every territory snapshot carries the battle
  // view, and until the 3D seat asked for it this component
  // set it down unread — the flat face reads its own copy in
  // App's header, but the seat's switch and the voxel land's
  // beacon light both read THIS one: kept here, handed up to
  // the seat's switch (onBeaconBattle) and down to the voxel
  // land (the lighthouseLit prop) from the one snapshot.
  const [beaconBattle, setBeaconBattle] = useState<BattleStateView | null>(null);
  // The latest served world's mirror for the strike
  // flights' late endpoint sample (the launched-shot fix,
  // 2026-11-10): a flight's mark is re-read from these at
  // the moment its staggered start arrives.
  const tilesRef = useRef(tiles);
  tilesRef.current = tiles;
  // MARCHING ISLANDS (Nigel, 2026-11-09): the land's live
  // island orders, served with every snapshot — the map
  // drifts each marching group between hexes and traces its
  // road to its flag from these.
  const [islandMarches, setIslandMarches] = useState<IslandMarchView[]>([]);
  // BRICK (Nigel, 2026-10-27 / 2026-11-10): the field's brick
  // stands, served with every snapshot — how many bricks
  // hover over each qualifying Awoken, its capacity, and
  // whether another is rising. The map draws the hovering
  // bricks from these, the ability tab speaks them, and the
  // enemy tap reads them to know a loose can answer.
  const [brickStands, setBrickStands] = useState<BrickStandView[]>([]);
  const brickStandsRef = useRef<BrickStandView[]>([]);
  brickStandsRef.current = brickStands;
  // CUT AND LEVITATE (Nigel, 2026-12-06): the peaks held
  // aloft on this land, served with every snapshot — the
  // voxel seat draws them over their holders — and the
  // freshest landed flight, flown once by the seat. The two
  // armed orders of the working: the Awoken whose Cut order
  // is armed (its tap names the stack to sever), and the
  // Awoken whose Throw order is armed (its tap names the
  // landing point).
  const [levitations, setLevitations] = useState<LevitationView[]>([]);
  const [peakFlight, setPeakFlight] = useState<PeakFlightView | null>(null);
  const [cutFor, setCutFor] = useState<number | null>(null);
  const [peakThrowFor, setPeakThrowFor] = useState<number | null>(null);
  // The First Seed (Nigel via Wake, 2026-10-17): a fresh Tender holds
  // no ground — the empty state is where the Last Bastion begins, not
  // a dead end. The world is sown on mount (ensureFirstSeed), and the
  // seed's hold is how the first ground is earned.
  const [territoryLoaded, setTerritoryLoaded] = useState(false);
  const [seedTeam, setSeedTeam] = useState<number[]>([]);
  const [seedBusy, setSeedBusy] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);
  const [sparkAnimation, setSparkAnimation] = useState<{ phase: "center" | "fly" } | null>(null);
  const [fireFound, setFireFound] = useState(() => localStorage.getItem("awoken-fire-found") === "1");

  const handleSparkClick = async (tileId: number) => {
    try {
      const result = await api.claimSpark({ tileId });
      // Show animation: glyph center screen, then flies to attunement
      setSparkAnimation({ phase: "center" });
      setTimeout(() => setSparkAnimation({ phase: "fly" }), 1500);
      setTimeout(() => {
        setSparkAnimation(null);
        setFireFound(true);
        localStorage.setItem("awoken-fire-found", "1");
      }, 3000);
      // Refresh the land — whole, through the one door.
      await refreshTerritory();
      onUpdate();
    } catch (e) {
      console.error("Spark claim failed", e);
    }
  };

  const [placements, setPlacements] = useState<FieldPlacement[]>([]);
  const placementsRef = useRef(placements);
  placementsRef.current = placements;
  // THE WHEEL'S SUMMON COMPANY (the summoning fix, Nigel
  // 2026-10-22): who the wheel's Awoken branch can call —
  // served by getTerritory with the field (summonCompanyFor
  // on the server), with the summoner's power the cast rolls
  // with and whether the Tender's stand is cursed.
  const [summoning, setSummoning] = useState<{ company: { awakenedId: number; name: string; imageUrl: string | null; power: number; toughness: number; level: number | null; cost: number }[]; reinforcements: { awakenedId: number; name: string; imageUrl: string | null; power: number; toughness: number; level: number | null; cost: number }[]; summonersPower: number; standCursed: boolean }>({ company: [], reinforcements: [], summonersPower: 0, standCursed: false });
  // The company the hand does NOT hold — fielded on this
  // ground, or staged at the bastion — named with where each
  // stands, served by getTerritory beside the placements (the
  // Table's honest margin, brought to the homeland hand).
  const [elsewhere, setElsewhere] = useState<{ name: string; element: string; where: "fielded" | "staged" }[]>([]);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [musicOn, setMusicOn] = useState(false);
  const [trackIdx, setTrackIdx] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [libraryTracks, setLibraryTracks] = useState<{ name: string; url: string }[]>([]);
  // Music's weather-mood trigger (Nigel, 2026-10-13): the server computes
  // the terrain playlist from the CURRENT world mood (her categorization,
  // see server musicMoods). The client holds refs alongside state so the
  // audio handlers never chase stale closures.
  const tracksRef = useRef<{ name: string; url: string }[]>([]);
  const trackIdxRef = useRef(0);
  const moodSeenRef = useRef<string | null>(null);
  const fadeAudio = (audio: HTMLAudioElement, to: number, ms = 1200, done?: () => void) => {
    const from = audio.volume;
    const steps = 12;
    let i = 0;
    const iv = window.setInterval(() => {
      i++;
      audio.volume = Math.max(0, Math.min(1, from + (to - from) * (i / steps)));
      if (i >= steps) { window.clearInterval(iv); done?.(); }
    }, ms / steps);
  };
  const playSongAt = (idx: number) => {
    const tracks = tracksRef.current;
    if (!tracks.length) return;
    const i = ((idx % tracks.length) + tracks.length) % tracks.length;
    trackIdxRef.current = i;
    setTrackIdx(i);
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.loop = false;
      audioRef.current.onended = () => playSongAt(trackIdxRef.current + 1);
    }
    const a = audioRef.current;
    a.src = tracks[i].url;
    a.volume = 0.24;
    a.play().catch(() => {});
  };
  const applyPlaylist = (pl: { tracks: { name: string; url: string }[] }) => {
    tracksRef.current = pl.tracks;
    setLibraryTracks(pl.tracks);
    trackIdxRef.current = 0;
    setTrackIdx(0);
  };
  // Load the mood's playlist for the terrain page and arm the music
  useEffect(() => {
    api.getTerrainPlaylist().then(pl => {
      moodSeenRef.current = pl.mood;
      applyPlaylist(pl);
      if (pl.tracks.length) setMusicOn(true); // starts on first toggle tap (browser gesture rule), as before
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The trigger: when a fetched mood differs from the last one seen, the
  // weather has turned — re-ask for the playlist and, if the music is
  // sounding, crossfade the song over to the new mood's keeping.
  useEffect(() => {
    const iv = window.setInterval(async () => {
      try {
        const m = await api.getMood();
        if (!moodSeenRef.current) { moodSeenRef.current = m.mood; return; }
        if (m.mood === moodSeenRef.current) return;
        moodSeenRef.current = m.mood;
        setMood(m);
        const pl = await api.getTerrainPlaylist();
        const sounding = !!audioRef.current && !audioRef.current.paused;
        applyPlaylist(pl);
        if (sounding) {
          const a = audioRef.current!;
          fadeAudio(a, 0, 1200, () => playSongAt(0));
        }
      } catch {}
    }, 60000);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [zoom, setZoom] = useState(1);
  // ── THE TENDER'S BODY ON THE HOMELAND (Nigel, 2026-10-19) ──────
  // The server holds the ANCHOR: the hex the Tender stands on
  // (getTerritory's tender field — null until a class is chosen;
  // the Class Gate: no choosing, no figure). The GLIDE between
  // anchors is local and presentational, as every march on this
  // map is: the figure walks freely in screen space by key or by
  // tap, and the hex it crosses into is reported back
  // (setTenderTile), so the server keeps the truth of where he
  // stands and his followers muster to that hex. The engine's
  // clocks and mirrors live below, beside refreshTerritory.
  const [tenderStand, setTenderStand] = useState<{ tileId: number; classKey: string; weaponKey?: string | null; hp?: number; maxHp?: number; down?: boolean; downUntil?: number | null; fellCount?: number; anchorSeq?: number } | null>(null);
  // PHASE D — THE BLIND FRAY on the face: the homeland's dark,
  // served by getTerritory beside the Tender's own body — and,
  // since the homeland weapon referee (Nigel, 2026-10-20), with
  // the wound track his weapon writes on them.
  const [wanderers, setWanderers] = useState<{ id: number; tileId: number; kind: string; posQ: number; posR: number; hp?: number; maxHp?: number; species?: string | null; sizeClass?: number; mode?: string; modeUntil?: number }[]>([]);
  const [webPatches, setWebPatches] = useState<{ id: number; q: number; r: number; radius: number; expiresAt: number }[]>([]);
  const wanderersRef = useRef(wanderers);
  wanderersRef.current = wanderers;
  // THE SMOOTH GLIDE (the fix run's last rung, rung 1,
  // 2026-11-11): each wanderer's last two served points and
  // their arrival moments — the map draws the dark BETWEEN
  // serves, gliding from the previous point to the latest
  // over the interval the two serves took, clamped at the
  // latest (never extrapolated) and snapped on teleports.
  // The store is bookkeeping beside the render, folded in
  // applyWorldSnapshot; the math itself lives in
  // enemyGlide.ts, where the drive proves it.
  const enemyGlideRef = useRef(createEnemyGlideStore());
  // The glide's own frame state: while any enemy glide is
  // unfinished, the render clock below runs on
  // requestAnimationFrame and this counter is what it bumps
  // — a frame counter read by nothing, whose ONLY work is to
  // re-render the map so the glide is drawn walking. It
  // carries no truth (the glide reads the wall clock through
  // the store), so a dropped frame loses nothing.
  const [, setGlideFrame] = useState(0);
  // THE PACK (the drop table, ruled 2026-10-23; built
  // 2026-10-25): what the felled dark leaves behind,
  // carried on the Tender's back — served by every
  // territory read, spoken by its drained notice lines.
  const [pack, setPack] = useState<PackView>({ stacks: [], shardCount: 0 });
  // THE LOOT (the loot table fix, 2026-10-25): her
  // unclaimed drops, gathered in her own Pack until she
  // clicks them home; the bag button that opens their
  // panel; and the springs in flight — a fell's drops on
  // their way from the dark's standing place to her.
  const [loot, setLoot] = useState<LootEntry[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  // THE ROOM'S PACK — THE SPLIT (2026-10-28): the measures
  // a seat names at this face, keyed by what they measure —
  // a take by its Pack entry, a give by its stack, a dealing
  // by its entry; and the seat a host's dealing goes to.
  // An unnamed measure claims the whole, as the Pack always
  // stood; choosing the amount IS the act (no gate, no
  // confirm — his standing law).
  const [packTakeAmt, setPackTakeAmt] = useState<Record<number, string>>({});
  const [packGiveAmt, setPackGiveAmt] = useState<Record<string, string>>({});
  const [packAssignTo, setPackAssignTo] = useState<Record<number, number>>({});
  const [dropFx, setDropFx] = useState<{ id: number; fromQ: number; fromR: number; drops: DropLike[]; born: number }[]>([]);
  const dropFxSeq = useRef(0);
  const [defenceWorks, setDefenceWorks] = useState<{ id: number; placementId: number; kind: string; nodes: { q: number; r: number; hp: number; maxHp: number; mote?: number; pq?: number; pr?: number; born?: number; bank?: number }[] }[]>([]);
  // THE SHRUB (Nigel, 2026-11-10): the land's shrubs as the
  // refresh serves them, and the Awoken whose Shrub order
  // is armed (its tap names the ground the shrub rises on).
  const [shrubs, setShrubs] = useState<Shrub[]>([]);
  const [shrubFor, setShrubFor] = useState<number | null>(null);
  // THE DARK'S BUILDING (Dark Builds, Nigel, 2026-11-20):
  // the Root and its tendril chain as the refresh serves
  // them — drawn on the land in the depth pass below, and
  // spoken on the tiles' click cards.
  const [darkGrowth, setDarkGrowth] = useState<DarkGrowth>({ root: null, tendrils: [] });
  // THE WARDING + ALCHEMY (Dark Builds, Build 2, Nigel,
  // 2026-11-20): the warding's standing and the land's kept
  // tiles as the refresh serves them, the brewing shelf,
  // and the draught whose pour is armed (its tap names the
  // mark — a tile, or the Awoken standing on it).
  const [warding, setWarding] = useState<WardingView>({ raised: false, veil: null, keptTileIds: [] });
  const [alchemy, setAlchemy] = useState<AlchemyView>({ families: [] });
  const [potionFor, setPotionFor] = useState<{ itemKey: string; name: string } | null>(null);
  // THE WEAPON'S WITNESS (Nigel, 2026-10-20): the server serves
  // the last strike its homeland referee struck; when a NEWER
  // strike arrives, the weapon lunges at that foe's hex on the
  // map's own clock. The client animates only what the server
  // struck — no blow is ever invented on this side of the glass.
  // EVERY BLOW FLIES (the projectile rendering fix, 2026-10-27):
  // the referee strikes up to forty blows in one settle, and
  // the old single record showed only the latest — the rest
  // were struck invisibly. The server now serves EVERY blow
  // (weaponStrikes, in the order struck); each stands in this
  // queue at its true moment in the settled batch (the same
  // stagger the placements' shards keep), and the flight
  // machine below takes them one by one, in order, as its
  // hand frees — a flown blow is marked consumed so no blow
  // ever flies twice, and none is skipped.
  const [weaponStrikeAnim, setWeaponStrikeAnim] = useState<{ tileId: number; felled: boolean; localAt: number } | null>(null);
  const strikeSeenRef = useRef(0);
  const weaponQueueRef = useRef<{ tileId: number; felled: boolean; startsAt: number; seq: number }[]>([]);
  const weaponQueueSeqRef = useRef(0);
  const weaponAnimConsumedRef = useRef(0);
  const noteWeaponStrikes = (list: { tileId: number; at: number; felled: boolean }[] | null | undefined, latest: { tileId: number; at: number; felled: boolean } | null | undefined) => {
    // An older server serves only the latest record; honour
    // it as a one-blow batch rather than flying nothing.
    const blows = list && list.length ? list : (latest ? [latest] : []);
    const fresh = blows.filter(s => s && typeof s.at === "number" && s.at > strikeSeenRef.current);
    if (!fresh.length) return;
    setServedWeaponStrikes((prev) => [...prev.slice(-30), ...fresh]);
    strikeSeenRef.current = Math.max(strikeSeenRef.current, ...fresh.map(s => s.at));
    const now = Date.now();
    const firstAt = Math.min(...fresh.map(s => s.at));
    const lastAt = Math.max(...fresh.map(s => s.at));
    for (const s of fresh) {
      weaponQueueRef.current.push({ tileId: s.tileId, felled: s.felled, startsAt: strikeStartsAt(s.at, firstAt, lastAt, now), seq: ++weaponQueueSeqRef.current });
    }
    weaponQueueRef.current.sort((a, b) => a.startsAt - b.startsAt || a.seq - b.seq);
  };
  // ── THE PLACEMENT STRIKES' WITNESS (the Token Strip, Nigel
  // 2026-10-23) ────────────────────────────────────────────
  // The living battle's blows ride every territory read in
  // the weaponStrike record's shape, extended to the
  // placements (getTerritory's strikes). A NEW strike becomes
  // a Matter shard's flight from the striker's standing point to the
  // point the dark stood on — this is how Awoken get
  // projectiles: drawn from the engine's strikes, never from
  // a second simulated fight. The first read only sets the
  // watermark — the witness log reaches two minutes back,
  // and the map does not replay a battle it did not watch.
  // THE FLIGHT LAW, RESTATED (the projectile rendering fix,
  // 2026-10-27): every witnessed blow flies — the dark's
  // bites stand in the same log (kind "dark") and fly from
  // the dark to its victim at a third speed. A batch's
  // flights start at their TRUE MOMENTS in the batch (the
  // stagger in matterShard.ts), never all born at the read.
  // A placement's shard runs at half speed (1056 ms) and
  // stands twice its first size (three times, until the
  // launched-shot fix, 2026-11-10); the keep below holds
  // every live flight of the ruled density — it once held
  // 25, and the eldest live flight fell unseen.
  const STRIKE_FLIGHT_KEEP = 240;
  // The 3D seat's projectile feed: the fresh served strikes,
  // raw — the voxel view flies them in its own space.
  const [servedStrikes, setServedStrikes] = useState<import("./api").HomelandStrike[]>([]);
  // WORLD EVENTS (Nigel, 2026-12-22): served happenings —
  // starfall's meteor, gold completion bursts — and the
  // glowing hexes standing on cursed ground.
  const [worldFx, setWorldFx] = useState<{ id: number; kind: string; tileId: number; q: number; r: number; at: number; burst?: number; colour?: string }[]>([]);
  const [bendWork, setBendWork] = useState<import("./api").BendWorkEvent[]>([]);
  const [starHexes, setStarHexes] = useState<{ tileId: number; q: number; r: number }[]>([]);
  // WATER (Nigel, 2026-12-22): served water cells, rain
  // orders and falls — one reckoning, every face.
  const [water, setWater] = useState<{ cells: { i: number; j: number; tileId: number; level: number; source: boolean; lake: boolean; ground: number; purified?: boolean }[]; purifiedHits?: { id: number; at: number; wandererId: number | string; kind: string; i: number; j: number; q: number; r: number; dmg: number; felled: boolean }[]; rain: { tileId: number; raining: boolean; q: number; r: number; columns?: { i: number; j: number }[] }[]; falls: { id: number; i: number; j: number; tileId: number; at: number; edge: boolean }[]; moisture?: { tileId: number; avg: number }[] }>({ cells: [], rain: [], falls: [], moisture: [] });
  const worldSeenRef = useRef(0); const worldInitRef = useRef(false);
  const noteWorldEvents = (evs: { id: number; kind: string; tileId: number; q: number; r: number; at: number; burst?: number; colour?: string }[] | null | undefined) => {
    if (!evs?.length) return;
    const maxId = Math.max(...evs.map(e => e.id));
    if (!worldInitRef.current) { worldInitRef.current = true; worldSeenRef.current = maxId; return; }
    const fresh = evs.filter(e => e.id > worldSeenRef.current);
    worldSeenRef.current = Math.max(worldSeenRef.current, maxId);
    if (fresh.length) setWorldFx(prev => [...prev.slice(-24), ...fresh]);
  };
  const [servedWeaponStrikes, setServedWeaponStrikes] = useState<{ tileId: number; at: number; felled: boolean }[]>([]);
  const [strikeFlights, setStrikeFlights] = useState<{ id: string; fx: number; fy: number; tx: number; ty: number; hit: boolean; element: string; startsAt: number; flightMs: number; dark: boolean; level: number; brick?: boolean; variant?: number; felled?: boolean; seed?: number; pfx?: ProjectileFx | null }[]>([]);
  const strikeIdSeenRef = useRef(0);
  const strikeWitnessInitRef = useRef(false);
  const notePlacementStrikes = (strikes: import("./api").HomelandStrike[] | null | undefined, tilesList: TerritoryTile[]) => {
    if (!strikes || !strikes.length) return;
    const maxId = Math.max(...strikes.map(s => s.id));
    if (!strikeWitnessInitRef.current) {
      strikeWitnessInitRef.current = true;
      strikeIdSeenRef.current = maxId;
      return;
    }
    const fresh = strikes.filter(s => s.id > strikeIdSeenRef.current);
    if (!fresh.length) return;
    setServedStrikes((prev) => [...prev.slice(-30), ...fresh]);
    strikeIdSeenRef.current = maxId;
    // A witnessed blow is the battle's first touch, struck
    // from the real fight (the tutorial redo, 2026-10-23):
    // the battle lesson speaks at the first strike flown.
    homelandTouchRef.current("battle");
    const size = HEX_BASE_SIZE * tenderZoomRef.current;
    const pointOf = (tileId: number, q: number, r: number) => {
      const t = tilesList.find(x => x.id === tileId);
      if (!t) return null;
      const c = tileCenterScreen(t, tenderPanRef.current, tenderZoomRef.current);
      const dp = isoOffset(q, r, size);
      const dc = isoOffset(t.q, t.r, size);
      return { x: c.cx + (dp.px - dc.px), y: c.cy + (dp.py - dc.py) };
    };
    const now = Date.now();
    const firstAt = Math.min(...fresh.map(s => s.at));
    const lastAt = Math.max(...fresh.map(s => s.at));
    for (const s of fresh) {
      const from = pointOf(s.fromTileId, s.fromQ, s.fromR);
      const to = pointOf(s.tileId, s.toQ, s.toR);
      if (!from || !to) continue;
      const dark = s.kind === "dark";
      // THE FLIGHT LAW (Nigel, 2026-11-07): a placement's
      // shard flies at the FIRER's own march pace — her gait
      // reckoned from the Awoken the page already holds, by
      // the same marchSecondsPerHex the walking reads — and
      // stands at her level's size (the level the referee
      // stamped on the blow; 1 when an older server served
      // none). The dark's blow is no part of this law: it
      // keeps its ruled third speed and its standing size.
      const striker = dark ? undefined : tenderItemsRef.current.find(x => x.id === s.awakenedId);
      const flightMs = dark ? shardFlightMsFor(true) : flightMsForPace(shardFlightMsFor(false), striker ? marchSecondsPerHex(striker) : MARCH_SECONDS_PER_HEX.neutral);
      const level = dark ? 1 : Math.max(1, s.level ?? (striker ? Math.max(1, (striker as any).level ?? Math.floor(Math.sqrt(((striker as any).experience ?? 0) / 100)) ?? 1) : 1));
      const startsAt = strikeStartsAt(s.at, firstAt, lastAt, now);
      const wait = Math.max(0, startsAt - now);
      const id = `strike-${s.id}`;
      setStrikeFlights(prev => [...prev.slice(-(STRIKE_FLIGHT_KEEP - 1)), { id, fx: from.x, fy: from.y, tx: to.x, ty: to.y, hit: s.hit, element: s.element ?? "neutral", startsAt, flightMs, dark, level, brick: !!s.brick, variant: Math.abs(s.id) % 3, felled: s.felled, seed: s.id, pfx: clampFx(s.fx) }]);
      // THE MARK, READ AT THE LAUNCH (the launched-shot
      // fix, 2026-11-10): the endpoint above is the mark's
      // stand as the delivering read reckoned it — but a
      // staggered flight is born up to the span (2.6 s)
      // before it flies, and the mark walks meanwhile, so
      // the shot dove onto the ground the enemy had left.
      // At the flight's own starting moment the mark is
      // re-read from the latest world the page holds — the
      // wanderer a placement struck, the placement or the
      // Tender a dark blow bit — and the flight is re-aimed
      // at that stand. It is a sample, not a pursuit: from
      // its first drawn frame the road is fixed again, and
      // a mark already gone from the field leaves the road
      // as the read reckoned it. A flight born at its own
      // moment (no wait) already stands on the freshest
      // reckoning there is, and keeps it.
      if (wait > 0) {
        setTimeout(() => {
          const lt = tilesRef.current;
          const ptOf = (tileId: number, q: number, r: number) => {
            const t = lt.find(x => x.id === tileId);
            if (!t) return null;
            const c = tileCenterScreen(t, tenderPanRef.current, tenderZoomRef.current);
            const dp = isoOffset(q, r, size);
            const dc = isoOffset(t.q, t.r, size);
            return { x: c.cx + (dp.px - dc.px), y: c.cy + (dp.py - dc.py) };
          };
          let mark: { x: number; y: number } | null = null;
          if (!dark) {
            const w = wanderersRef.current.find(x => x.id === s.wandererId);
            if (w) mark = ptOf(w.tileId, w.posQ, w.posR);
          } else if (s.awakenedId > 0) {
            const p = placementsRef.current.find(x => x.awakenedId === s.awakenedId);
            if (p) {
              if (p.posQ != null && p.posR != null) mark = ptOf(p.tileId, p.posQ, p.posR);
              else { const t = lt.find(x => x.id === p.tileId); if (t) mark = ptOf(t.id, t.q, t.r); }
            }
          } else {
            const ts = tenderStandRef.current;
            if (ts) { const t = lt.find(x => x.id === ts.tileId); if (t) mark = ptOf(t.id, t.q, t.r); }
          }
          if (mark) setStrikeFlights(prev => prev.map(f => f.id === id ? { ...f, tx: mark.x, ty: mark.y } : f));
        }, wait);
      }
      setTimeout(() => setStrikeFlights(prev => prev.filter(f => f.id !== id)), wait + flightMs + 1960); // impact effects finish
      // THE STRIKE'S VOICE (Nigel, 2026-10-26: "add these
      // sounds for he elemental attacks"): the loosed
      // strike sounds its element's cast as its flight
      // leaves, and — only if the referee's blow landed —
      // its hit as the shard arrives. A miss sounds no
      // hit; a neutral blow sounds nothing at all (the
      // module keeps the five elements and no others) —
      // and a dark blow, wearing the element "dark", keeps
      // the same silence the Table's dark strikes keep.
      setTimeout(() => playElementSound(s.element, "cast"), wait);
      if (s.hit) setTimeout(() => playElementSound(s.element, "hit"), wait + flightMs);
    }
  };
  // ── THE RAIN'S WITNESS (Nigel's play report, 2026-11-03:
  // the rain was "not casting when clicked as it should,
  // summoning the png flip book") ─────────────────────────
  // A fall of Shard Rain rides every territory read in the
  // rainFalls record — the server's own witness that the
  // sky opened, over which ground, over how many of the
  // dark. A NEW fall draws Nigel's drawn rain
  // (ANIMATED_GLYPH.shardrain — shard-rain.gif, the rain he
  // drew for this spell, bound as its face in the book) AS
  // THE SPELL'S OWN PROVING GROUND PLAYS IT — the demo of
  // 2026-10-17 (your_files/shard-rain-demo.html, where the
  // spell was proven before it was built; Nigel's
  // correction, 2026-11-03: "Shard rain plays the correct
  // file in the proving grounds"): ONE image laid over the
  // whole fall, screen-blended, standing for the gif's
  // full play — the measures live at the fall layer below
  // (RAIN_W below). The first read only sets the
  // watermark — the witness reaches two minutes back, and
  // the map does not replay a fall it did not watch,
  // exactly as the strike witness stands. No fall is ever
  // invented here: the server records one only where the
  // dark truly stood under the writing.
  const RAIN_FALL_MS = 3700;
  const [rainFallFx, setRainFallFx] = useState<{ id: number; at: number; tileIds: number[] }[]>([]);
  const rainIdSeenRef = useRef(0);
  const rainWitnessInitRef = useRef(false);
  const noteRainFalls = (falls: import("./api").HomelandRainFall[] | null | undefined) => {
    // The watermark is set by the FIRST applied snapshot,
    // empty list or no — a fall is a rare, single event,
    // and the strike witness's init-on-first-nonempty-list
    // would swallow the very first fall whole (the list
    // would BE that fall). Falls struck before this map
    // opened stand in the first list and are watermarked,
    // never replayed; every fall after it is witnessed.
    if (!rainWitnessInitRef.current) {
      rainWitnessInitRef.current = true;
      rainIdSeenRef.current = falls && falls.length ? Math.max(...falls.map(f => f.id)) : 0;
      return;
    }
    if (!falls || !falls.length) return;
    const maxId = Math.max(...falls.map(f => f.id));
    const fresh = falls.filter(f => f.id > rainIdSeenRef.current);
    if (!fresh.length) return;
    rainIdSeenRef.current = maxId;
    for (const f of fresh) {
      const entry = { id: f.id, at: f.at, tileIds: f.tileIds };
      setRainFallFx(prev => [...prev.slice(-7), entry]);
      setTimeout(() => setRainFallFx(prev => prev.filter(x => x.id !== f.id)), RAIN_FALL_MS + 120);
    }
  };
  // THE WEAPON'S FLIGHT (the Proving Ground's motion, ported
  // 2026-10-20): a witnessed strike becomes a flight of the
  // weapon itself — the bladed forms jab and return on the
  // Ground's own timing, the arrow steers its homing circuit
  // out and loops home with its fading tracer. The flight is
  // integrated on the map's renders; while one is live, the
  // weapon keeps its own 50 ms clock — the stride clock's
  // cadence — so the flight is drawn at the body's own rate.
  // The referee still strikes every blow: a flight begins
  // only where noteWeaponStrike witnessed one, and it flies
  // only to that foe's hex.
  const weaponFlightRef = useRef<null | {
    strikeLocalAt: number; key: WeaponKey; tileId: number;
    fx: number; fy: number; tx: number; ty: number;
    x: number; y: number; heading: number; phase: "out" | "loop";
    lastT: number; shx: number; shy: number; arcStart?: number;
  }>(null);
  const weaponTrailRef = useRef<{ x: number; y: number; t: number }[]>([]);
  const weaponLandedRef = useRef<{ x: number; y: number; at: number; felled: boolean } | null>(null);
  // The map's own clock (marchNow) only runs while a patrol
  // or a march is on the road — at rest the map is a still
  // painting, which is why the weapon hung frozen with it.
  // The weapon keeps a clock of its own while one is wielded:
  // the map's 125 ms cadence at rest (the orbit's period is
  // eight seconds; the map's motion has always lived at this
  // grain), and the stride's 50 ms while a flight is live, so
  // the arrow's steering is drawn at the body's own rate.
  const weaponTickRef = useRef(0);
  const [, setWeaponTick] = useState(0);
  useEffect(() => {
    const iv = window.setInterval(() => {
      if (!tenderStandRef.current?.weaponKey) return;
      const now = Date.now();
      // THE QUEUE'S HAND (the projectile rendering fix,
      // 2026-10-27): with no flight live and the queue's
      // head at its moment, the head becomes the standing
      // strike the flight machine flies — one at a time, in
      // the order the referee struck them, so every blow of
      // a settle is flown, never just the latest.
      if (!weaponFlightRef.current) {
        const head = weaponQueueRef.current[0];
        if (head && head.startsAt <= now) {
          weaponQueueRef.current.shift();
          setWeaponStrikeAnim({ tileId: head.tileId, felled: head.felled, localAt: now });
        }
      }
      if (weaponFlightRef.current || now - weaponTickRef.current >= 120) {
        weaponTickRef.current = now;
        setWeaponTick(t => t + 1);
      }
    }, 50);
    return () => window.clearInterval(iv);
  }, []);
  const [tenderFig, setTenderFig] = useState<{ x: number; y: number; dir: TenderDir; walking: boolean; step: number; jh?: number; flipU?: number | null } | null>(null);
  // THE JUMP (Nigel, 2026-10-19) come home to the real map: the
  // Proving Ground's engine (client/src/jump.ts) rides the stride
  // clock — Space leaps, the class's own arc raises the figure,
  // and the traversal law judges his crossings (two-tray
  // rises, floating isles) on the stride and the anchor
  // report, with the server's setTenderTile as the final word.
  // THE QUICKNESS LADDER rides the same engine (Nigel,
  // 2026-10-22; Recovery R14): the stride below runs at the
  // class's ladder pace, and the Witch's hover — Space held,
  // her purse charged by the engine's own clock through the
  // hoverSpend door — is ticked on this same clock.
  const tenderJumpRef = useRef<JumpEngine>(createJumpEngine());
  const spaceHeldRef = useRef(false);
  const energyRef = useRef(10);
  // THE BUILDING SYSTEM's face (Nigel, 2026-10-19): the terrain
  // bank the land has paid, and the open build card — a ghost hex
  // on the void, or a work already rising.
  const [terrainBank, setTerrainBank] = useState(0);
  const [buildSel, setBuildSel] = useState<{ kind: "ghost"; q: number; r: number } | { kind: "tile"; tileId: number } | null>(null);
  const [buildPools, setBuildPools] = useState<Record<string, number> | null>(null);
  /** The locator's pulse (2026-10-19): when the compass's 🧭 is
   *  tapped, the camera swings to the Tender and a gold ring
   *  breathes over him for a moment — on a grown map a planted
   *  figure needs a way to be FOUND. */
  const [findPulseAt, setFindPulseAt] = useState(0);
  // THE TENDER CONTROLLER, THE WHEEL, THE HOTBAR (Nigel,
  // 2026-10-19): on a touch hand, tapping the Tender himself
  // pops his controller (a glide pad driving this engine's
  // own held-keys, the wheel's button beside it); on PC a
  // right-click anywhere on the map — mid-glide — opens the
  // same radial the Table wears. The wheel's branches are all
  // live: Weapon (the real wield), Ability (Follow, the
  // locator), and — since Homeland Casting (Nigel, 2026-10-20)
  // — the spell branches: the homeland keeps the Table's own
  // casting law now, and a row readies its working in the
  // hand's cast mode for the tap-to-cast on the land.
  const touchForm = coarsePointer();
  // Joystick only in landscape mobile (Nigel, 2026-12-22),
  // read live so turning the phone shows/hides it at once.
  const [joyGround, setJoyGround] = useState(() => mobileLandscape());
  const [portraitGround, setPortraitGround] = useState(() => mobilePortrait());
  useEffect(() => {
    const read = () => { setJoyGround(mobileLandscape()); setPortraitGround(mobilePortrait()); };
    const mqs = ["(pointer: coarse) and (orientation: landscape)", "(pointer: coarse) and (orientation: portrait)", "(any-pointer: fine)"]
      .map(q => window.matchMedia(q));
    mqs.forEach(m => m.addEventListener?.("change", read));
    window.addEventListener("resize", read); window.addEventListener("orientationchange", read);
    read();
    return () => { mqs.forEach(m => m.removeEventListener?.("change", read));
      window.removeEventListener("resize", read); window.removeEventListener("orientationchange", read); };
  }, []);
  const [tenderCtl, setTenderCtl] = useState(false);
  const tenderTouchRef = useRef<{ x: number; y: number } | null>(null);
  const [tenderRadial, setTenderRadial] = useState<{ x: number; y: number } | null>(null);
  // THE WHEEL, RESTORED (Nigel, 2026-10-20): the branch
  // standing open on the Ground's two-tier radial — the tab
  // keeps its place between openings, as the Ground's does.
  const [wheelTab, setWheelTab] = useState<WheelTabId>("spell");
  // THE DECK WINDOW'S PAGE (Nigel, 2026-10-23 — the R6
  // in-wheel fix): which window of six deck entries the
  // Awoken branch is showing; the "More" entry inside the
  // wheel advances it (deckWindow.ts clamps and wraps it).
  const [deckPage, setDeckPage] = useState(0);
  // The working branches' window (Bind Them All,
  // 2026-10-25): which window of six pages an open working
  // branch shows; its More entry advances it, and changing
  // branch returns it to the first window.
  const [spellPage, setSpellPage] = useState(0);
  const TERRITORY_HOTBAR_KEY = "awokin-hotbar-territory";
  const [hotbarKeys, setHotbarKeys] = useState<string[]>(() => loadHotbar(TERRITORY_HOTBAR_KEY));
  const toggleHotbar = (key: string) => {
    setHotbarKeys(ks => { const next = toggleHotbarKey(ks, key); saveHotbar(TERRITORY_HOTBAR_KEY, next); return next; });
  };
  const padKeysRef = useRef<string[]>([]);
  const [padKnob, setPadKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const rightPressRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const linePressRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const tenderStandRef = useRef<{ tileId: number; classKey: string; weaponKey?: string | null } | null>(null);
  // The room seat's own stand (see Props.roomSelfStand), kept in
  // a ref so the snapshot applier reads the seat's latest stand.
  const roomSelfStandRef = useRef<{ tileId: number; classKey: string; weaponKey?: string | null } | null>(null);
  roomSelfStandRef.current = roomSelfStand ?? null;
  // The beacon switch's wire, kept in a ref the same way —
  // the snapshot applier hands the battle view up the moment
  // it lands, reading the host's latest callback.
  const onBeaconBattleRef = useRef<((battle: BattleStateView | null) => void) | undefined>(undefined);
  onBeaconBattleRef.current = onBeaconBattle;
  const tenderPosRef = useRef<{ x: number; y: number } | null>(null);
  const tenderAnchorRef = useRef<number | null>(null);
  const tenderKeysRef = useRef<Set<string>>(new Set());
  // WASD in the 3D seat (Nigel, 2026-12-11): VoxelLand3D reads
  // the keys camera-relative and writes the stride direction
  // here in this face's screen reckoning; the stride engine
  // below walks it with the same collision and sequenced
  // anchor reports as the flat face. Null at rest.
  const tenderStrideVecRef = useRef<{ x: number; y: number } | null>(null);
  // THE BODY ITSELF, for the 3D face (Nigel, 2026-12-17:
  // "the tender is still not responding to wasd"): the 3D
  // figure once stood on the SERVER's stand tile alone, so
  // it never moved until the body crossed a whole territory
  // tile and the snapshot returned — and on his stand
  // (height 1, neighbours height 4-6 and cursed) W and A
  // walk half a tile and refuse at the crossing, so the
  // figure never moved at all and WASD read dead, though
  // the body walked and the refusal was spoken. The stride
  // engine publishes the body's true fractional place here
  // every tick; the 3D figure stands where the body stands.
  const tenderBodyRef = useRef<{ q: number; r: number; walking: boolean; dir: TenderDir; jh: number } | null>(null);
  // CONTINUOUS MOVEMENT (Nigel, 2026-12-18): the 10 Hz
  // delta stream's interpolation buffers, handed to the 3D
  // seat by ref — figure places move every frame without a
  // React render, and a snapshot arrival no longer re-seats
  // a moving figure. The snapshot road stands underneath:
  // if the stream drops, buffers go stale and the seat
  // rides the old roads whole.
  const movementRef = useRef<MovementBuffers>(new MovementBuffers());
  // THE MOBILE JOYSTICK (Nigel, 2026-12-15): a digital thumb
  // stick standing on the left of the screen on touch hands.
  // Screen vector (x right, y down); VoxelLand3D reads it
  // camera-relative in 3D, the flat face walks it as drawn.
  const tenderJoystickRef = useRef<{ x: number; y: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const tenderTargetRef = useRef<{ x: number; y: number } | null>(null);
  const tenderFacingRef = useRef<TenderDir>("S");
  const tenderWasMovingRef = useRef(false);
  // Movement mirrors for the stride clock (2026-12-15): the
  // warding's standing and the face, read by clocks bound on
  // the first render — state alone would stand stale there.
  const wardingRef = useRef<WardingView>({ raised: false, veil: null, keptTileIds: [] });
  const face3dRef = useRef(!!face3d);
  face3dRef.current = !!face3d;
  const strideRefusalAtRef = useRef(0);
  const tenderReportRef = useRef(0);
  // THE SEQUENCED ANCHOR (2026-12-03): every anchor report
  // carries this client's rising sequence — seeded upward
  // from the server's accepted word whenever a read brings
  // it, so a fresh page never restarts beneath the record.
  // The tiles this client has reported are remembered with
  // it: the stand effect reads them to tell an echo of this
  // client's own reporting from another writer's teleport.
  const tenderReportSeqRef = useRef(0);
  const tenderReportedTilesRef = useRef<number[]>([]);
  // The camera this body was last carried through — a pan or
  // zoom remaps the body's ground place through the change
  // instead of re-anchoring it (see the camera effect).
  const tenderCamPrevRef = useRef<{ pan: { x: number; y: number }; zoom: number } | null>(null);
  const tenderRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tenderTilesRef = useRef<TerritoryTile[]>([]);
  const tenderPanRef = useRef({ x: 0, y: 0 });
  const tenderZoomRef = useRef(1);
  const tenderInputBlockedRef = useRef(false);
  const [energy, setEnergy] = useState(10);
  // The energy CAP is the server's word alone (calculateMaxEnergy:
  // the doubled scale over everything owned, plus building bonuses).
  // The client once kept its own tripled formula under a comment
  // claiming the two agreed — they did not, and the battle screen
  // promised room the server refused. (Nigel's retune was 2026-10-13;
  // the client half of it was found and fixed 2026-10-16.) The cap
  // now rides the same getEnergy reply the energy number already
  // takes — EnergyTimer has always read it this way.
  const [serverMaxEnergy, setServerMaxEnergy] = useState(10);
  const refreshEnergy = async () => {
    try {
      const { energy: e, maxEnergy: m } = await api.getEnergy();
      setEnergy(e);
      setServerMaxEnergy(m);
    } catch {}
  };
  // The purse's mirror for the stride clock: the Witch's hover
  // charges are asked at stride cadence, faster than a render
  // promise should be chased — the mirror answers, and every
  // charge is settled against the server's word (hoverSpend).
  useEffect(() => { energyRef.current = energy; }, [energy]);
  const [selectedAwoken, setSelectedAwoken] = useState<number | null>(null); // awakenedId selected on field
  // CLICK INFORMATION OVER THE ENERGY ORB (Nigel, 2026-11-12):
  // a tap on a hex raises its tile card — attunement levels, and
  // for cursed ground its curse health and thorns — and a tap on
  // a field Awoken raises that Awoken's card, both in the one
  // spot above the energy orb. The numbers came OFF the faces
  // (the under-feet readout, the cursed tiles' ♥/🌵) and live
  // here now. The last tap names what stands; an empty-map tap
  // dismisses it with the choosing, as selections already close.
  const [orbInfo, setOrbInfo] = useState<{ kind: "tile"; tileId: number; colI?: number; colJ?: number } | { kind: "awoken"; awakenedId: number } | null>(null);
  const [wgTileId, setWgTileId] = useState<number | null>(null); // War-Grounds fine-edit panel: the tile under the warden's hand
  // The marching layer (War-Ground, Nigel 2026-10-16): patrol roads
  // are data; positions are derived. Setting state + the march clock.
  const [patrolSettingFor, setPatrolSettingFor] = useState<number | null>(null);
  // MARCHING ISLANDS: the Awokin whose island order is armed
  // (the next tap on the land is its destination) and the
  // quote the server has spoken for the tapped destination,
  // standing in the march bar until the Tender confirms.
  const [islandMarchFor, setIslandMarchFor] = useState<number | null>(null);
  const [islandQuote, setIslandQuote] = useState<(Awaited<ReturnType<typeof api.quoteIslandMarch>>) | null>(null);
  const [patrolDraft, setPatrolDraft] = useState<number[]>([]);
  // THE ORDERS WHEEL (Nigel, 2026-10-22 — the marching-orders
  // spec, ported from the Proving Ground's proof): clicking a
  // fielded Awokin opens ITS wheel; a drag-chosen company's
  // wheel speaks for the whole selection. The wheel carries
  // March · Attack · Defend · Follow (and the rest of the
  // Awokin's doors); picking March arms the order — the next
  // tap on the land, or a line dragged
  // under the button law, is obeyed AT ONCE. The quote→confirm march bars and
  // the under-figure stance picker are retired by this law:
  // click the action, tap the target, obey — no confirm.
  const [ordersWheel, setOrdersWheel] = useState<{ ids: number[]; x: number; y: number } | null>(null);
  const [pendingMarch, setPendingMarch] = useState<{ ids: number[] } | null>(null);
  const [lineDrag, setLineDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const lineDragRef = useRef<{ sx: number; sy: number } | null>(null);
  // THE FREEHAND LINE (Nigel, 2026-12-16): the march line
  // is drawn freely, not straight — the hand's own path,
  // blips spread evenly along its true length.
  const [linePath, setLinePath] = useState<{ x: number; y: number }[] | null>(null);
  const linePathRef = useRef<{ pts: { x: number; y: number }[]; cx: number; cy: number; active: boolean } | null>(null);
  // Feeding lives in the energy globe now (Nigel, 2026-10-18): the
  // bump re-reads the orb's own energy after a feed lands.
  const [orbBump, setOrbBump] = useState(0);
  // Drag-selection (War-Ground, Nigel 2026-10-16): a left-drag on the
  // map draws a band; the wardens inside it are chosen together and
  // can be given a company march. (By the button law, Nigel
  // 2026-10-23, the left hand always chooses on a mouse — the
  // middle hand alone moves the screen, the right only clicks.)
  const [selectedGroup, setSelectedGroup] = useState<number[]>([]);
  // SAVED COMPANIES (Nigel, 2026-12-26): the company whose
  // members stand chosen for orders, when the choosing came
  // from the companies panel (tab, mascot, Select company).
  // Left-click on the map deselects it whole; left-click on
  // one of its members reselects the same company; left-
  // click on another Awokin chooses that one instead.
  const [selectedCompany, setSelectedCompany] = useState<{ id: number; name: string; memberIds: number[] } | null>(null);
  const selectCompanyForOrders = (company: CompanyView | null) => {
    if (!company) { setSelectedCompany(null); setSelectedGroup([]); return; }
    const memberIds = company.members.map(m => m.awakenedId);
    const fielded = memberIds.filter(id => placements.some(pl => pl.awakenedId === id));
    setSelectedCompany({ id: company.id, name: company.name, memberIds });
    setSelectedAwoken(null);
    setSelectedGroup(fielded);
    setOrdersWheel(null);
    showHexNotice(fielded.length
      ? `${company.name} stands chosen — ${fielded.length} on the field. Right-click to order them, right-drag to draw their line.`
      : `${company.name} stands chosen, but none of its Awokin stand on the field — summon them first.`);
  };
  // SUMMON COMPANY TO A TARGET (Nigel, 2026-12-27): the
  // companies menu's Summon company button arms this; the
  // next ground tap is the muster point, Esc or right-click
  // puts it down. The ghost ring in the seat is the verdict
  // at the pointer; the call itself is the server's one
  // summon road, member by member.
  const [summonCompanyFor, setSummonCompanyFor] = useState<{ id: number; name: string; memberIds: number[] } | null>(null);
  const summonCompanyRef = useRef<{ id: number; name: string; memberIds: number[] } | null>(null);
  const armSummonCompany = (company: CompanyView) => {
    const armed = { id: company.id, name: company.name, memberIds: company.members.map(m => m.awakenedId) };
    summonCompanyRef.current = armed;
    setSummonCompanyFor(armed);
    setSelectedCompany(armed);
    setSelectedAwoken(null);
    setOrdersWheel(null);
    (window as unknown as Record<string, unknown>).__summonCompanyArmed = armed;
    showHexNotice(`Summon ${company.name} — click the ground to summon the whole company there. Esc or right-click cancels.`);
  };
  const cancelSummonCompany = (spoken = true) => {
    const armed = summonCompanyRef.current;
    summonCompanyRef.current = null;
    setSummonCompanyFor(null);
    (window as unknown as Record<string, unknown>).__summonCompanyArmed = null;
    if (spoken && armed) showHexNotice(`The summoning of ${armed.name} is put down.`);
  };
  const [band, setBand] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const bandRef = useRef<{ cx: number; cy: number; sx: number; sy: number; active: boolean } | null>(null);
  // The band's live rect, mirrored into a ref beside the state:
  // the band's completion (below) reads the rect from here, so
  // the SAME completion can be run by the map's own pointer-up
  // and by the window-level release listener — a drag that ends
  // over the dock or the hand tray still completes its choosing
  // (the group-orders fix, Nigel 2026-10-23 23:42: he could
  // select a group of Awoken but the action menu did not
  // appear, so he could not give them orders).
  const bandRectRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const completeBandRef = useRef<(clientX: number, clientY: number) => void>(() => {});
  const bandClosedAt = useRef(0);
  // TOUCH ORDER, flat face (Nigel, 2026-12-26): a long-
  // press on the ground with Awokin chosen is the right-
  // click order there, as in the 3D seat.
  const longPressRef = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null);
  // THE 3D MOUSE LAW (Nigel, 2026-12-10): the voxel seat's
  // camera, spoken to by the compass below.
  const camera3dCtlRef = useRef<((act: string) => void) | null>(null);
  // TERRAFORM (Nigel, 2026-12-10): hex = 1 block, column =
  // all its hex blocks, territory = the full collection of
  // columns ready for attunement. The mode's selection is
  // columns by "tileId:i:j"; a lifted hex waits for its
  // placing tap. Shift adds, Ctrl toggles, plain is fresh.
  const [terraformMode, setTerraformMode] = useState(false);
  // BUILD PALETTE (Nigel, 2026-12-18): the palette held in
  // the hand in the 3D homeland — pick an element brick, a
  // sprig, a tree, a light, then paint columns with the
  // brush instead of menus. Painting lays the same orders
  // the lasso lays (Raise/Mine/Purify marks, sprig marks,
  // the building road for tree and light); Awokin hands do
  // the work, nearest first, orders top priority. Brush
  // radius in columns is a Keeper measure.
  type PaletteTool = "lasso" | "root" | "sky" | "tide" | "stone" | "fire"
    | "mine" | "purify" | "sprig" | "tree" | "light" | "water"
    | "spring" | "waterlogged" | "outlet" | "clear";
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteTool, setPaletteTool] = useState<PaletteTool>("lasso");
  const [paletteBrush, setPaletteBrush] = useState(1);
  // TENDER TERRAFORM (Nigel, 2026-12-15): the Tender's own
  // telekinesis, armed from the zodiac wheel's Ability
  // branch — hold a point, nearest top bricks orbit it,
  // release and they fall where let go.
  const [tenderTerraformArmed, setTenderTerraformArmed] = useState(false);
  const [tfSelection, setTfSelection] = useState<string[]>([]);
  const [tfHeld, setTfHeld] = useState<string | null>(null);
  const tfApplySelection = (keys: string[], mods: { shift: boolean; ctrl: boolean }) => {
    setTfSelection((prev) => {
      if (mods.ctrl) {
        const next = new Set(prev);
        for (const k of keys) { if (next.has(k)) next.delete(k); else next.add(k); }
        return [...next];
      }
      if (mods.shift) return [...new Set([...prev, ...keys])];
      return [...new Set(keys)];
    });
  };
  const tfParse = (key: string) => { const [tileId, i, j] = key.split(":").map(Number); return { tileId, i, j }; };
  const tfMark = async (mark: "raise" | "mine" | "purify" | null) => {
    if (!tfSelection.length) { showHexNotice("Choose columns first — draw a lasso round them, Shift adds, Ctrl toggles."); return; }
    const ghosts = tfSelection.filter((k) => k.startsWith("ghost:"));
    const cols = tfSelection.filter((k) => !k.startsWith("ghost:"));
    try {
      if (ghosts.length && mark === "raise") {
        const f = await api.terraformFound({ coords: ghosts.map((k) => { const [, q, r, z] = k.split(":").map(Number);
          const near = tiles.filter((t: any) => !t.cursed && (t.z ?? 0) >= 2 &&
            (Math.abs(t.q - q) + Math.abs(t.r - r) + Math.abs((t.q + t.r) - (q + r))) / 2 === 1)
            .sort((a: any, b: any) => (b.z ?? 0) - (a.z ?? 0))[0] as any;
          return { q, r, z: z || (near ? (near.z ?? 0) : 0) }; }) });
        if (!cols.length) {
          setTfSelection([]); await refreshTerritory();
          showHexNotice(`New territory founded on ${f.founded.length} empty hex${f.founded.length === 1 ? "" : "es"} — the Awokin will raise it column by column.`);
          return;
        }
      } else if (ghosts.length && mark !== null) {
        showHexNotice(mark === "purify" ? "Empty hexes hold no curse to purify." : "Empty hexes can only be Raised — that founds new territory there.");
        if (!cols.length) return;
      }
      // raising on chosen ghost tiles stacks another
      // phantom layer on them (Nigel, 2026-12-23)
      const ghostCols = mark === "raise" ? cols.filter((k) => {
        const { tileId, i, j } = tfParse(k);
        return tiles.find((t: any) => t.id === tileId)?.columns?.some((c: any) => c.i === i && c.j === j && c.mark === "raise");
      }).length : 0;
      const r = await api.terraformMark({ mark, columns: cols.map(tfParse) });
      await refreshTerritory();
      showHexNotice(mark === null ? `The mark is lifted from ${r.marked} columns.`
        : mark === "purify" ? `${r.marked} columns marked Purify — the Awokin will cleanse them column by column, at an energy cost; the territory claims when every column stands clean.${r.skippedClean ? ` ${r.skippedClean} already stand clean.` : ""}`
        : mark === "raise" ? (ghostCols
          ? `${r.marked} columns marked Raise — another ghost layer stands on ${ghostCols} of them, and the Awokin will build the stack layer by layer.`
          : `${r.marked} columns marked Raise — the Awokin will bring blocks here, from the middle out, and a peak will grow in your shape.`)
        : `${r.marked} columns marked Mine — the Awokin will remove the top brick here, from the middle out, and carry the blocks to your Raise ground.${r.skippedAtFloor ? ` ${r.skippedAtFloor} already stand at the dig floor, so no mark was laid there.` : ""}`);
    } catch (e) { showHexNotice(refusalText(e, "The mark would not take.")); }
  };
  const palettePaint = async (cols: { tileId: number; i: number; j: number }[]) => {
    const tool = paletteTool;
    if (tool === "lasso") return;
    const tileOf = (id: number) => tiles.find((x) => x.id === id);
    const cleanCols = cols.filter((c) => {
      const t = tileOf(c.tileId);
      return t && !t.cursed && !((t.buildStage ?? 0) >= 1 && (t.buildStage ?? 0) <= 4)
        && !(t as any).founding && !t.baked;
    });
    const cursedCols = cols.filter((c) => tileOf(c.tileId)?.cursed);
    // RIM OF A FLOATING ISLAND: painting an element on a
    // ghost hex beside floating land founds rim territory
    // at island height, built column by column.
    const ghostCols = cols.filter((c) => c.tileId === 0);
    if (ghostCols.length && !["mine","purify","sprig","tree","light","water","spring","waterlogged","outlet","clear"].includes(tool)) {
      const coords = ghostCols.map((c) => {
        const near = tiles.filter((t: any) => !t.cursed && (t.z ?? 0) >= 2 &&
          (Math.abs(t.q - c.i) + Math.abs(t.r - c.j) + Math.abs((t.q + t.r) - (c.i + c.j))) / 2 === 1)
          .sort((a: any, b: any) => (b.z ?? 0) - (a.z ?? 0))[0] as any;
        return { q: c.i, r: c.j, z: near ? (near.z ?? 0) : 0 };
      });
      try {
        const f = await api.terraformFound({ coords });
        await refreshTerritory();
        showHexNotice(coords.some((c) => c.z >= 2)
          ? `Rim territory founded beside the floating island on ${f.founded.length} hex${f.founded.length === 1 ? "" : "es"} — the Awokin will raise it column by column at island height, and it joins the island when complete.`
          : `New territory founded on ${f.founded.length} empty hex${f.founded.length === 1 ? "" : "es"} — the Awokin will raise it column by column.`);
      } catch (e) { showHexNotice(refusalText(e, "That rim would not take.")); }
      return;
    }
    try {
      if (tool === "spring" || tool === "waterlogged" || tool === "outlet") {
        // WATER-EMITTING BRICKS (Nigel, 2026-12-23): paint
        // exact hex columns; no Tide attunement, no energy
        // — rivers and waterfalls produce water on their
        // own. Paint again lifts (an outlet turns to aim).
        if (!cleanCols.length) { showHexNotice("Paint clean finished ground — water bricks stand on purified land."); return; }
        const r = await api.placeWaterEmitter({ kind: tool, columns: cleanCols });
        await refreshTerritory();
        showHexNotice(r.notice);
        return;
      }
      if (tool === "water") {
        // CREATE WATER (Nigel, 2026-12-22): paint a tile and
        // Tide Awokin converge over it and rain, costing
        // Tide attunement points over time; paint again to
        // call the rain off.
        const byTile = new Map<number, { i: number; j: number }[]>();
        for (const c of cols) if (c.tileId > 0) byTile.set(c.tileId, [...(byTile.get(c.tileId) ?? []), { i: c.i, j: c.j }]);
        if (!byTile.size) { showHexNotice("Paint the ground to create water — Tide Awokin will converge and rain exactly where you drew."); return; }
        let notice = "";
        for (const [tileId, columns] of byTile) {
          try { const r = await api.createWater({ tileId, columns }); notice = r.notice; }
          catch (e) { notice = refusalText(e, "The rain would not take."); }
        }
        await refreshTerritory();
        showHexNotice(notice);
        return;
      }
      if (tool === "tree" || tool === "light") {
        // Tree and light stand on a hex, not a column: the
        // brush names hexes, one planting a hex a stroke,
        // through the standing building road (its price and
        // building time stand). Light is the glowing Dream
        // Shroom — the land's faint light, as ruled.
        const tileIds = [...new Set(cleanCols.map((c) => c.tileId))];
        if (!tileIds.length) { showHexNotice(tool === "tree" ? "Paint clean finished ground to plant a Dream Tree." : "Paint clean finished ground to plant a glowing Dream Shroom."); return; }
        let planted = 0; let firstRefusal = "";
        for (const tileId of tileIds) {
          try {
            await api.placeBuilding({ tileId, buildingType: tool === "tree" ? "tree" : "dream-wheat" });
            planted++;
          } catch (e) { if (!firstRefusal) firstRefusal = refusalText(e, ""); }
        }
        await refreshTerritory();
        showHexNotice(planted
          ? `${tool === "tree" ? "Dream Tree" : "Glowing Dream Shroom"} ordered on ${planted} hex${planted === 1 ? "" : "es"} — it will stand when its building time is done.${firstRefusal ? ` Some ground refused: ${firstRefusal}` : ""}`
          : firstRefusal || "That ground would not take the planting.");
        return;
      }
      if (tool === "purify") {
        if (!cursedCols.length) { showHexNotice("Purify paints cursed columns — paint the dark ground."); return; }
        const r = await api.terraformMark({ mark: "purify", columns: cursedCols });
        await refreshTerritory();
        showHexNotice(`${r.marked} columns marked Purify — the Awokin will cleanse them column by column, at an energy cost.${r.skippedClean ? ` ${r.skippedClean} already stand clean.` : ""}`);
        return;
      }
      if (tool === "clear") {
        const r = await api.terraformMark({ mark: null, columns: cols });
        const realCols = cols.filter((c) => c.tileId > 0);
        const e = realCols.length ? await api.placeWaterEmitter({ kind: "clear", columns: realCols }) : null;
        await refreshTerritory();
        showHexNotice(e && e.lifted
          ? `The mark is lifted from ${r.marked} columns, and ${e.lifted} water brick${e.lifted === 1 ? "" : "s"} lifted with it.`
          : `The mark is lifted from ${r.marked} columns.`);
        return;
      }
      if (!cleanCols.length) {
        showHexNotice(cursedCols.length
          ? "That ground is still cursed — Purify is the order it takes."
          : "Paint clean finished ground — building, founding or baked-sealed ground takes no orders.");
        return;
      }
      if (tool === "mine" || tool === "sprig") {
        const r = await api.terraformMark({ mark: tool, columns: cleanCols });
        await refreshTerritory();
        showHexNotice(tool === "mine"
          ? `${r.marked} columns marked Mine — the Awokin will remove the top brick here and carry the blocks to your Raise ground.${r.skippedAtFloor ? ` ${r.skippedAtFloor} already stand at the dig floor.` : ""}`
          : `${r.marked} columns marked for sprigs — Awokin hands will plant them, at an energy cost.${r.skippedFull ? ` That ground already wears its full stand of sprigs.` : ""}`);
        return;
      }
      // an element brick in hand: Raise, wanting that element
      const names: Record<string, string> = { root: "Root", sky: "Air", tide: "Tide", stone: "Rock", fire: "Fire" };
      const r = await api.terraformMark({ mark: "raise", element: tool, columns: cleanCols });
      await refreshTerritory();
      showHexNotice(`${r.marked} columns painted for ${names[tool]} bricks — Awokin hands will bring real ${names[tool]} bricks here, mined from Mine-marked ground first, then the nearest unmarked ${names[tool]} ground. No brick is conjured; where no ${names[tool]} ground stands, the order waits.`);
    } catch (e) { showHexNotice(refusalText(e, "The paint would not take.")); }
  };
  const tfTap = async (t: { id: number }, tap: { colI?: number; colJ?: number }, mods: { shift: boolean; ctrl: boolean }) => {
    if (t.id === 0) { tfApplySelection([`ghost:${tap.colI}:${tap.colJ}`], mods); return; }
    const tile = tiles.find((x) => x.id === t.id);
    // Cursed columns select for Purify marks (Nigel,
    // 2026-12-17); Raise/Mine refuse them at the mark.
    if (tile && (tile.buildStage ?? 0) >= 1 && (tile.buildStage ?? 0) <= 4) {
      showHexNotice("That territory is still building — it takes no orders until it stands complete."); return;
    }
    if ((tile as any)?.founding) { showHexNotice("That territory is still founding — it takes no orders until its columns stand complete."); return; }
    if (tile?.baked) { showHexNotice("That ground is baked sealed — it takes no Terraform orders."); return; }
    if (tap.colI == null || tap.colJ == null) { showHexNotice("Tap a column of the land to choose it."); return; }
    const key = `${t.id}:${tap.colI}:${tap.colJ}`;
    if (tfHeld && !mods.shift && !mods.ctrl && key !== tfHeld) {
      const from = tfParse(tfHeld); const to = tfParse(key);
      try {
        const r = await api.terraformMoveHex({ fromTileId: from.tileId, fromI: from.i, fromJ: from.j, toTileId: to.tileId, toI: to.i, toJ: to.j });
        setTfHeld(null); setTfSelection([key]);
        await refreshTerritory();
        showHexNotice("The hex is placed.");
      } catch (e) { showHexNotice(refusalText(e, "The hex would not move.")); }
      return;
    }
    tfApplySelection([key], mods);
  };
  const panDragRef = useRef<{ cx: number; cy: number; panX: number; panY: number; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const svgPoint = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: pt.x, y: pt.y };
  };
  const bandJustClosed = () => Date.now() - bandClosedAt.current < 300;
  const [marchNow, setMarchNow] = useState(() => Date.now());
  const anyPatrol = placements.some(p => !!p.patrolPath);
  const anyMarch = placements.some(p => !!p.marchPath);
  // Patrol and march glides ride the map's ONE clock (see
  // THE MAP'S ONE CLOCK below, where the blade's flights
  // are reckoned — every clock-drawn motion shares it).
  // THE SHARD'S CLOCK (the projectile repair, 2026-10-24):
  // a strike flight is drawn from this same map clock, the
  // way the weapon's flight is integrated on the map's
  // renders — while a shard is live, the clock ticks at the
  // stride's 50 ms, the cadence the weapon keeps for its
  // own flight, so the shard's road is walked render by
  // render. It is NOT drawn by SMIL: the flight's first
  // telling rode <animateMotion> and per-frame <animate>,
  // which iPad Safari never runs — every frame sat at the
  // SVG origin with its base opacity 0, and the Tender,
  // iPad-first, never saw a single shot.
  const anyStrikeFlight = strikeFlights.length > 0;
  // Strike flights ride the map's ONE clock (below).
  // ── THE BRAMBLE'S BIRTHDAYS (the Bramble 1 binding,
  // 2026-10-24): a standing bramble node grows in from the
  // moment the map first sees it raised — the served nodes
  // carry no clock of their own, so the map remembers each
  // node's first sighting by its work and its own free point,
  // and forgets it when the node falls, so a work raised
  // anew grows anew. The birthday is kept in wall time (the
  // Hold Rune's bornAt keeps the same tongue): the map's own
  // clock stands frozen at rest, and a birthday read off the
  // frozen hand would let the first tick of the growth clock
  // below leap the whole run at once. While any node is
  // still inside its growth, the map's clock ticks at the
  // stride's 50 ms, the cadence the flights keep, so the
  // growth is walked render by render.
  // A MOTE keeps a different tongue (the refinement,
  // 2026-10-24): its birth moment is the ENGINE's, stored
  // in its served entry and read off its served age — the
  // map's own memory below is only the fallback for a mote
  // served without one (a work not yet settled under the
  // growth law), and a mote's run is the slowed one
  // (BRAMBLE_MOTE_GROW_MS), not the node's.
  const brambleBornRef = useRef<Map<string, number>>(new Map());
  const brambleKeyOf = (workId: number, n: { q: number; r: number }) => `${workId}:${n.q.toFixed(2)},${n.r.toFixed(2)}`;
  let anyBrambleGrowing = false;
  {
    const liveKeys = new Set<string>();
    for (const wk of defenceWorks) {
      if (wk.kind !== "bramble") continue;
      for (const n of wk.nodes) {
        if (n.hp <= 0) continue;
        const key = brambleKeyOf(wk.id, n);
        liveKeys.add(key);
        let born = brambleBornRef.current.get(key);
        if (born === undefined) { born = Date.now(); brambleBornRef.current.set(key, born); }
        if (n.mote) {
          const moteBorn = typeof n.born === "number" ? n.born : born;
          if (marchNow - moteBorn < BRAMBLE_MOTE_GROW_MS) anyBrambleGrowing = true;
        } else if (marchNow - born < BRAMBLE_GROW_MS) anyBrambleGrowing = true;
      }
    }
    for (const key of [...brambleBornRef.current.keys()]) {
      if (!liveKeys.has(key)) brambleBornRef.current.delete(key);
    }
  }
  // Bramble growth rides the map's ONE clock (below).
  // ── THE SUMMON SEQUENCE (Nigel, 2026-10-23 — the Proving
  // Ground's theatre, ported whole; see summonFx.ts) ────────
  // A landed summon cast leaves its reckoning here; the
  // placements effect below plays the sequence the moment
  // the figure stands in the field. NOTHING else raises it:
  // not the first read, not a figure marching in, not a
  // newborn — only the Tender's own landed cast.
  const pendingSummonRef = useRef<{ awakenedId: number; name: string; at: number } | null>(null);
  const prevPlacementsRef = useRef<FieldPlacement[] | null>(null);
  // The Tender's cast gesture — the Ground's cast() — raised
  // by castSummon at the tap and by doCastMap at a working
  // cast's firing, each in its facing of the moment.
  const [tenderCastAt, setTenderCastAt] = useState(0);
  const tenderCastDirRef = useRef<TenderDir>("S");
  // The gesture's clock: while it plays, the map's own clock
  // ticks so tenderLayer can walk tenderArt's beats.
  useEffect(() => {
    if (!tenderCastAt) return;
    const iv = window.setInterval(() => setMarchNow(Date.now()), 100);
    const to = window.setTimeout(() => { window.clearInterval(iv); setMarchNow(Date.now()); }, CAST_MS + 150);
    return () => { window.clearInterval(iv); window.clearTimeout(to); };
  }, [tenderCastAt]);
  /** A tile's centre (the svg's own 500×340 measure) carried
   *  into client coordinates through the letterboxed frame —
   *  the fx layer's tongue. */
  const territoryToClient = (cx: number, cy: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const k = Math.min(rect.width / 500, rect.height / 340);
    return { x: rect.left + (rect.width - 500 * k) / 2 + cx * k, y: rect.top + (rect.height - 340 * k) / 2 + cy * k };
  };
  /** A standing figure's height on the screen, for a poof
   *  whose figure is already gone: the Lv 1 measure (20 units
   *  at the standing scale), carried through the frame. */
  const fieldFigureHeightClient = (): number => {
    const svg = svgRef.current;
    if (!svg) return 73;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return 73;
    return 20 * (0.8 + tenderZoomRef.current * 0.5) * Math.min(rect.width / 500, rect.height / 340);
  };
  useEffect(() => {
    const prev = prevPlacementsRef.current;
    prevPlacementsRef.current = placements;
    if (!prev) return; // the first read only seeds the reckoning — the standing field plays nothing
    const nowIds = new Set(placements.map(p => p.id));
    // Departures take the recall's poof with them — the
    // Ground's toggle the other way, at the figure's last tile.
    for (const p of prev) {
      if (nowIds.has(p.id)) continue;
      const c = tenderTileCenter(p.tileId);
      const pt = c ? territoryToClient(c.cx, c.cy) : null;
      if (pt) playRecallPoof(pt.x, pt.y, fieldFigureHeightClient());
    }
    // The landed summon: the sequence plays at the figure
    // itself, timed as it appears — shards converging at its
    // ground point while the figure rises.
    const pend = pendingSummonRef.current;
    if (!pend) return;
    if (Date.now() - pend.at > 5000) { pendingSummonRef.current = null; return; }
    const prevIds = new Set(prev.map(p => p.id));
    const stood = placements.find(p => p.awakenedId === pend.awakenedId && !prevIds.has(p.id));
    if (!stood) return;
    pendingSummonRef.current = null;
    const node = document.querySelector(`g[data-summon-fig="${pend.awakenedId}"]`);
    if (node) {
      const rect = node.getBoundingClientRect();
      playSummonFx(rect.left + rect.width / 2, rect.bottom, rect.height, { name: pend.name });
      playFigureRise(node, figureArtEls(node));
    } else {
      const c = tenderTileCenter(stood.tileId);
      const pt = c ? territoryToClient(c.cx, c.cy) : null;
      if (pt) playSummonFx(pt.x, pt.y, fieldFigureHeightClient(), { name: pend.name });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placements]);
  const patrolRoadOf = (p: { patrolPath?: string | null }): number[] => {
    try {
      const v = JSON.parse(p.patrolPath ?? "[]");
      return Array.isArray(v) ? v.filter((x: any) => typeof x === "number") : [];
    } catch { return []; }
  };
  const marchRoadOf = (p: { marchPath?: string | null }): number[] => {
    try {
      const v = JSON.parse(p.marchPath ?? "[]");
      return Array.isArray(v) ? v.filter((x: any) => typeof x === "number") : [];
    } catch { return []; }
  };
  // The road over the Tender's own ground — the client's mirror
  // of the server's curse-daring road (findAnyRoad), for quoting
  // a march before it is given. Cursed ground is priced, never
  // barred (Nigel, 2026-10-23): the mirror dares it as the
  // server does. The server's road is the one the walker walks.
  const findRoadClient = (fromId: number, toId: number): number[] | null => {
    const byId = new Map(tiles.map(t => [t.id, t]));
    const byCoord = new Map(tiles.map(t => [`${t.q},${t.r}`, t]));
    const from = byId.get(fromId), to = byId.get(toId);
    if (!from || !to) return null;
    if (fromId === toId) return [fromId];
    const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    const prev = new Map<number, number>([[fromId, fromId]]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const [dq, dr] of DIRS) {
        const n = byCoord.get(`${cur.q + dq},${cur.r + dr}`);
        if (!n || prev.has(n.id)) continue;
        prev.set(n.id, cur.id);
        if (n.id === toId) {
          const road = [toId];
          let walk = toId;
          while (walk !== fromId) { walk = prev.get(walk)!; road.unshift(walk); }
          return road;
        }
        queue.push(n);
      }
    }
    return null;
  };
  const fmtMarchTime = (sec: number) => {
    const s = Math.max(0, Math.round(sec));
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  };
  const PATROL_SPEED = 26; // px per second — a hex crossing in ~3.5s
  // ── THE HEX BUILDING SYSTEM (Nigel, 2026-10-25 — "IMPLEMENT"),
  // slice 1: the construction's pieces on this land, served by
  // getTerritory with their footprints and derived protection;
  // build mode's own state — the tool in hand, the ghost the
  // scaffolding shows, and the menu's spoken line. (The mode is
  // entered from the pieces menu; the construction toggle and
  // bar that once carried these are struck, whole — see the
  // stripped ledger. THE STONE CAST, 2026-10-28: the pieces
  // menu's seat is the building ability tab on a Stone Awoken's
  // wheel, and pieces laid from it RISE instead of appearing.)
  const [buildPieces, setBuildPieces] = useState<BuildPiece[]>([]);
  const [snapBuild, setSnapBuild] = useState<any>(undefined);
  // THE MOON SHROOM (Nigel, 2026-11-10): the land's standing
  // shrooms, as the server serves them, and the Awoken whose
  // channel order is armed (its next tap on the land names
  // the shroom's ground).
  const [moonShrooms, setMoonShrooms] = useState<MoonShroom[]>([]);
  // PURIFY (Nigel, 2026-11-15): the tiles under a purify
  // order and the Awoken holding each, as the server serves
  // them — the tile card names the work wearing the curse
  // down (a living readout, the play itself).
  const [purifies, setPurifies] = useState<{ tileId: number; purifiers: number[] }[]>([]);
  const [moonShroomFor, setMoonShroomFor] = useState<number | null>(null);
  // THE RUNE (Nigel, 2026-11-10): the land's standing Runes,
  // as the server serves them, and the Awoken whose channel
  // order is armed (its next tap on the land names the
  // Rune's ground).
  const [runes, setRunes] = useState<RuneStanding[]>([]);
  const [runeFor, setRuneFor] = useState<number | null>(null);
  const buildPiecesRef = useRef<BuildPiece[]>([]);
  useEffect(() => { buildPiecesRef.current = buildPieces; }, [buildPieces]);
  // THE PILLARS the stride must reckon with (2026-10-26): the
  // ref itself is declared here with the build system's refs;
  // it is FILLED by an effect further down, once the seeds'
  // state exists to be read (see pillarsRef's filling effect).
  const pillarsRef = useRef<{ q: number; r: number; radius: number }[]>([]);
  const [buildMode, setBuildMode] = useState(false);
  const [buildTool, setBuildTool] = useState<PieceTool>("triangle");
  const buildToolRef = useRef(buildTool);
  useEffect(() => { buildToolRef.current = buildTool; }, [buildTool]);
  // THE TWO PLACING MODES (Nigel, 2026-10-26): SNAP is the
  // default — pieces click edge-to-edge onto the work already
  // standing, never onto the world. FREE PLACE is the player's
  // own switch in the pieces menu: pieces land exactly where
  // the tap puts them and do not snap together at all. The
  // palette is the same in both; only the floors' seating
  // changes.
  const [buildPlaceMode, setBuildPlaceMode] = useState<"snap" | "free">("snap");
  const buildPlaceModeRef = useRef(buildPlaceMode);
  useEffect(() => { buildPlaceModeRef.current = buildPlaceMode; }, [buildPlaceMode]);
  type BuildGhost =
    | { type: "floor"; kind: "triangle" | "square"; verts: Pt[]; snapped: boolean }
    | { type: "blocked"; verts: Pt[] }
    | { type: "wall"; kind: WallKind; edge: [Pt, Pt] }
    | { type: "remove"; piece: BuildPiece }
    | null;
  const [buildGhost, setBuildGhost] = useState<BuildGhost>(null);
  const [buildNote, setBuildNote] = useState<string>("");
  const buildDragRef = useRef<{ cx: number; cy: number; panX: number; panY: number; moved: boolean } | null>(null);
  // ── THE ABILITIES SECTION (2026-10-29): the ability tab ──
  // The individual Awoken's action wheel carries an Abilities
  // door that catches the abilities of the registry
  // (client/src/abilities.ts): it pulls every ability THIS
  // Awoken's element sums qualify it for, and stands only
  // when at least one qualifies (Nigel, 2026-10-29). The
  // registry's first ability is BUILDING, the Stone Cast
  // (2026-10-28) — the stone build pieces, asking 2 Rock.
  // abilityLeadId is the Awoken whose tab stands open;
  // abilityActiveKey is the ability begun from the tab's
  // list (null = the list alone stands). For Building, the
  // lead is the lead builder, named in every cast. The
  // free-standing pieces seat in the building panel is
  // CLOSED — one door, and the door is the Awoken.
  const [abilityLeadId, setAbilityLeadId] = useState<number | null>(null);
  const [abilityActiveKey, setAbilityActiveKey] = useState<string | null>(null);
  const abilityLeadIdRef = useRef<number | null>(null);
  useEffect(() => { abilityLeadIdRef.current = abilityLeadId; }, [abilityLeadId]);
  // Strike the work, armed from the tab: the next taps on
  // pieces strike them with the chosen fielded Awoken's hand —
  // a Stone hand mends, another hand breaks.
  const [strikeArmed, setStrikeArmed] = useState(false);
  const strikeArmedRef = useRef(false);
  useEffect(() => { strikeArmedRef.current = strikeArmed; }, [strikeArmed]);
  const [strikeStrikerId, setStrikeStrikerId] = useState<number | null>(null);
  const strikeStrikerIdRef = useRef<number | null>(null);
  useEffect(() => { strikeStrikerIdRef.current = strikeStrikerId; }, [strikeStrikerId]);
  // The tab stands on its lead: if the lead leaves the field,
  // the tab closes and the hand empties with it.
  useEffect(() => {
    if (abilityLeadId != null && !placements.some(p => p.awakenedId === abilityLeadId)) {
      setAbilityLeadId(null);
      setAbilityActiveKey(null);
      setBuildMode(false);
      setBuildGhost(null);
      setStrikeArmed(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abilityLeadId, placements]);
  // ── The Written Light on the land (the Grimoire, Nigel 2026-10-17) ──
  // The Tender's own castings from the book: standings served by
  // getTerritory, the book itself by getGrimoire, the Lv 3 gate by
  // getTenderExp. Casting mode turns hex taps into castings: a ward
  // wants an anchor hex (ANY hex of his land, since 2026-10-20)
  // then one of its edges; a rune wants a hex's floor; Heal wants
  // a hex my wounded stand on. A tap CASTS — no confirm stands
  // between the tap and the cast (Nigel, 2026-10-20: a misscast
  // is a skill issue) — and the mode is sticky: it casts on
  // until the player sets it down or readies another working
  // (Nigel, 2026-10-23 23:39, corrected 23:40: "click cast,
  // cast, cast" — a fizzle keeps it readied too, and an empty
  // purse refuses that cast alone, never the readying).
  const [workings, setWorkings] = useState<MapWorking[]>([]);
  // The new workings' frames ride the map's clock; while a
  // swarm or a hold rune stands, the clock ticks at the
  // map's own cadence so Nigel's frames play (the map is
  // otherwise a still painting at rest).
  const anyTransientFx = workings.some((w) => w.engine === "bats" || w.engine === "holdrune");
  // Transient workings' frames ride the map's ONE clock (below).
  const [grim, setGrim] = useState<GrimoireState | null>(null);
  const [grimGate, setGrimGate] = useState<{ level: number; wardRuneUnlocked: boolean; healAmount: number; startingSpellKey: string | null; unlockedSpells: string[] }>({ level: 1, wardRuneUnlocked: false, healAmount: 5, startingSpellKey: null, unlockedSpells: [] });
  const [castMode, setCastMode] = useState(false);
  // THE ATTUNE ABILITY (Nigel, 2026-10-21): Attune is an
  // ability on the wheel — Ability → Attune → element —
  // and the readied element stands here: while it stands,
  // taps on the land lay its points (one tap, one point of
  // that element from the pools) instead of casting or
  // marching. Sticky like casting: it ends when it is set
  // down (Esc, or readying a working), or when the pool's
  // refusal speaks. The reach — his hex and its ring, plus
  // the zodiac's attunement-reach bonus — is the server's
  // reckoning, refused in its own plain words.
  const [attuneElement, setAttuneElement] = useState<string | null>(null);
  // THE HAND HAS ONE FACE (Nigel, 2026-10-22): the hand
  // holds the Awoken cards, and nothing else — the Spells
  // & Glyphs tray that once stood as its second face is
  // gone everywhere, forever ("this menu should not show
  // up anywhere ever"). Casting lives wholly in the
  // wheel: right-click opens it, its branches ready the
  // book's workings into castMode, and taps on the land
  // cast them, click after click.
  const [castSpellKey, setCastSpellKey] = useState<string | null>(null);
  // THE POUR MENU IS GONE (Nigel, 2026-10-20): no hue/points
  // choice stands between readying and casting, and powering
  // lives in the Grimoire now: the server takes no pour at a
  // cast; a cast carries what its page holds in the book.
  // THE CAST'S COLOUR IS DERIVED (Nigel, 2026-10-20 19:35):
  // the server judges each cast's hue from its page's
  // standing — this mirror of the book's judging (pageHueFor)
  // names the form a cast will wear, here in the cast
  // controls, BEFORE the tap. No hue is sent with a cast;
  // the server derives its own, and this reading only ever
  // labels. Shard Rain is judged by the pools' bands, as the
  // book judges it (the Zodiac's grants ride the server's
  // reading only, so a granted band can outrun this label —
  // the cast itself is always the server's).
  const castHueFor = (sp: { key: string; engine: string } | null | undefined): string => {
    if (!sp) return "unaligned";
    const judge = (standing: Record<string, number>): string => {
      let best = 0;
      let winners: string[] = [];
      for (const el of ["tide", "sky", "stone", "root", "fire"]) {
        const n = standing[el] ?? 0;
        if (n > best) { best = n; winners = [el]; }
        else if (n === best && n > 0) winners.push(el);
      }
      return winners.length === 1 ? winners[0] : "unaligned";
    };
    if (["seal", "trees", "lattice", "shard"].includes(sp.engine)) return judge(grim?.pageAttunements?.[sp.key] ?? {});
    if (sp.engine === "shardrain") {
      const bands: Record<string, number> = {};
      for (const el of ["tide", "sky", "stone", "root", "fire"]) bands[el] = Math.min(3, Math.floor(Math.max(0, buildPools?.[el] ?? 0) / 10));
      return judge(bands);
    }
    return "unaligned";
  };
  // (The ward anchor state died with the two-tap ward flow — the T, Nigel 2026-10-24.)

  const [applyingAspect, setApplyingAspect] = useState<any | null>(null); // aspect orb selected, tap Awoken to apply
  // An aspect looking for a card brings the Awoken face forward.
  useEffect(() => { if (applyingAspect) { setCastMode(false); } }, [applyingAspect]);
  const [applyingToTarget, setApplyingToTarget] = useState<number | null>(null); // if set, orb tap applies directly to this Awoken ID
  const [celebration, setCelebration] = useState<any | null>(null);
  const [purifyTargeting, setPurifyTargeting] = useState(false); // true when a Purify order awaits its cursed tile (the wheel's Purify entry arms it — an order, not a stance; Nigel, 2026-11-15)
  // The hex currently targeted in a tap-to-target flow (fix list #13) —
  // set on the very tap that chooses it, cleared when the flow ends or
  // is cancelled, so the gold marker never lags a server round-trip.
  const [targetHexId, setTargetHexId] = useState<number | null>(null);
  // #13 refined (Nigel): it is about the hex you are ABOUT to touch.
  // Input modality decides the manners: desktop glows on hover and
  // shines on click (commit at once); touch has no hover, so the
  // first tap raises a MIST preview and a confirm bar commits.
  const [touchMode, setTouchMode] = useState<boolean>(
    () => {
      if (typeof window === "undefined") return false;
      // An iPad is a touch device even when a keyboard makes its PRIMARY
      // pointer report "fine", and webviews disagree with Safari here —
      // (pointer: coarse) alone left Nigel's iPad on the desktop path
      // (2026-10-14: card readied, tap deployed-or-died invisibly, no
      // mist, no confirm bar). Any touch capability earns touch manners:
      // the mist + confirm flow is strictly safer than instant commit.
      const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
      return coarse || navigator.maxTouchPoints > 0 || "ontouchstart" in window;
    }
  );
  const [hoverHexId, setHoverHexId] = useState<number | null>(null);
  const [hexConfirm, setHexConfirm] = useState<{ kind: "purify" | "move"; tileId: number } | null>(null);
  const raiseHexConfirm = (kind: "purify" | "move", tileId: number) => setHexConfirm({ kind, tileId });
  const clearHexConfirm = () => setHexConfirm(null);
  // Refusals must SPEAK (Nigel's iPad, 2026-10-14: "I tapped to place and
  // nothing happened at all"). Every guard on the hex flows — staging,
  // energy, and every server refusal — lands here in words, never in a
  // silent return or a console line the player will never see.
  const [hexNotice, setHexNotice] = useState<string | null>(null);
  const hexNoticeTimer = useRef<number | null>(null);
  // A REFUSAL OUTRANKS WHIM CHATTER (2026-12-17): one notice
  // slot, and passive-work notices overwrote the stride's
  // refusal within the second — Nigel's WASD refused at his
  // ringed stand and the reason never stayed on screen.
  // Priority notices hold the slot; ordinary ones wait.
  const hexNoticePriorityUntilRef = useRef(0);
  const showHexNotice = (msg: string, priority = false) => {
    if (!priority && Date.now() < hexNoticePriorityUntilRef.current) return;
    if (priority) hexNoticePriorityUntilRef.current = Date.now() + 4000;
    setHexNotice(msg);
    if (hexNoticeTimer.current) window.clearTimeout(hexNoticeTimer.current);
    hexNoticeTimer.current = window.setTimeout(() => setHexNotice(null), 7000);
  };
  const showHexNoticeRef = useRef(showHexNotice);
  showHexNoticeRef.current = showHexNotice;
  const refusalText = (e: unknown, fallback: string) =>
    (e as { message?: string })?.message && (e as { message?: string }).message !== "Failed to fetch"
      ? (e as { message?: string }).message as string
      : fallback;
  const runHexConfirm = () => {
    const pending = hexConfirm;
    if (!pending) return;
    setHexConfirm(null);
    // The mist gives way to the committed shine while it resolves.
    setTargetHexId(pending.tileId);
    if (pending.kind === "purify") handlePurifyOrder(pending.tileId);
    else if (pending.kind === "move") handleMove(pending.tileId);
  };
  const [moveTargeting, setMoveTargeting] = useState(false); // true when move mode awaits target tile
  const [spendOpenId, setSpendOpenId] = useState<number | null>(null);
  const [wave, setWave] = useState<{ waveNumber: number; wavesDefeated: number; frayCount: number; unravelers: number; totalPower: number; nextWaveAt?: string | null; hollows?: number; tangles?: number } | null>(null);
  // THE BATTLE MIRROR IS RETIRED (the Token Strip, Nigel
  // 2026-10-23: "Get rid of all the letters and skull UI").
  // The in-map simulated battle — its unit chips (battleUnits /
  // simUnits), its turn phases, its local HP maps and its
  // resolution write-back — is gone whole. The homeland's one
  // real fight is the server's living battle (settleHomeland
  // Battle), read on the battle's own cadence by the read loop
  // below; the dark on this map is only the real wanderers,
  // drawn with their drawn faces at their free points. The
  // Battleground (the Defend order's wave battle) keeps
  // its own surface and its own resolution, untouched —
  // the wave-pull battles that once also opened it are
  // struck whole with their mode (Nigel, 2026-11-15).
  const [showBattleground, setShowBattleground] = useState(false);
  const [bonusTiles, setBonusTiles] = useState<{ id: number; q: number; r: number }[]>([]);
  const battleResolvedRef = useRef(false);
  /** A written working's two hexes:  /** A written working's two hexes: its own, and the one
   *  across its written direction. */
  const grimEdgeTiles = (w: MapWorking): [{ q: number; r: number }, { q: number; r: number }] => {
    const a = { q: w.q ?? 0, r: w.r ?? 0 };
    const d = WALL_DIR_DELTAS[w.dir ?? 0];
    return [a, { q: a.q + d[0], r: a.r + d[1] }];
  };
  /** The overlay referee's lookups, precomputed from the map's
   *  geometry: each ward's two tiles, the tiles its Standard and
   *  Beacon light, and every standing's poured name. */
  const grimBattleProps = () => {
    const wardTiles: Record<number, [number, number]> = {};
    const wardsByTile: Record<number, number[]> = {};
    const stdTiles: Record<number, number> = {};
    const bcnTiles: Record<number, number> = {};
    const names: Record<number, string> = {};
    const tileAt = (q: number, r: number) => tiles.find((t) => t.q === q && t.r === r);
    for (const w of workings) {
      names[w.id] = grim?.spells.find((sp) => sp.key === w.spellKey)?.forms[w.hue] ?? w.spellKey;
      if (w.kind !== "ward") continue;
      const [ea, eb] = grimEdgeTiles(w);
      const ta = tileAt(ea.q, ea.r)?.id ?? w.tileId ?? -1;
      const tb = tileAt(eb.q, eb.r)?.id ?? (ta === w.tileId ? -1 : (w.tileId ?? -1));
      wardTiles[w.id] = [ta, tb];
      for (const tid of [ta, tb]) if (tid >= 0) (wardsByTile[tid] ??= []).push(w.id);
      if (w.engine === "standard") for (const tid of [ta, tb]) if (tid >= 0) stdTiles[tid] = Math.max(stdTiles[tid] ?? 0, w.nums.strikeBonus ?? 1);
      if (w.engine === "beacon") {
        for (const e of [ea, eb]) for (const t of tiles) if (hexDist({ q: e.q, r: e.r } as any, t) <= 1) bcnTiles[t.id] = Math.max(bcnTiles[t.id] ?? 0, w.nums.darkBonus ?? 1);
      }
    }
    return { wardTiles, wardsByTile, stdTiles, bcnTiles, names };
  };
  // THE SINGLE BLADE'S FLIGHTS (Nigel, 2026-10-20; re-ruled
  // 2026-10-23 — Recovery R4): a loosed Blade drawn on this
  // ground — the blades rise from the rune's hex and spear
  // down into the mark from above. The harm is refereed
  // where the loose is ordered (the server for the
  // wandering dark; this battle's mirror for its own
  // units); only the flight is drawn here. THE DELIVERY
  // (Nigel, 2026-10-24): a written Blade no longer appears
  // at the tap — at its writing it FLIES from the caster's
  // standing point to the cast target and sticks there;
  // cast on an enemy, it flies right into that enemy. Both
  // flights are drawn on the map's own clock (marchNow),
  // the shard's road — SMIL never moves a blade again:
  // <animateMotion> is the meteor-pattern disease, dead on
  // the browsers the Tender actually plays on.
  const BLADE_FLIGHT_MS = 700;
  const BLADE_CAST_MS = 700;
  const [bladeFlights, setBladeFlights] = useState<{ id: string; fx: number; fy: number; tx: number; ty: number; bornAt: number }[]>([]);
  const pushBladeFlight = (fx: number, fy: number, tx: number, ty: number) => {
    const id = `bladeflight-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setBladeFlights((prev) => [...prev.slice(-6), { id, fx, fy, tx, ty, bornAt: Date.now() }]);
    setTimeout(() => setBladeFlights((prev) => prev.filter((f) => f.id !== id)), 1200);
  };
  // THE CAST'S OWN FLIGHT (Nigel, 2026-10-24): the blade
  // thrown from the caster's hand to the writing's ground.
  // While it flies, the workings layer holds the written
  // blade's own glyph back (it is matched by working id) —
  // the blade seen flying IS the blade that sticks.
  const [bladeCastFlights, setBladeCastFlights] = useState<{ id: string; workingId: number; fx: number; fy: number; tx: number; ty: number; bornAt: number }[]>([]);
  const pushBladeCastFlight = (workingId: number, fx: number, fy: number, tx: number, ty: number) => {
    const id = `bladecast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setBladeCastFlights((prev) => [...prev.slice(-6), { id, workingId, fx, fy, tx, ty, bornAt: Date.now() }]);
    setTimeout(() => setBladeCastFlights((prev) => prev.filter((f) => f.id !== id)), BLADE_CAST_MS + 80);
  };
  // THE MISSCASTS (Nigel, 2026-11-03): where a cast's roll
  // falls short, no text box reads the failure — the word
  // MISSCAST in glowing red pops beside the target click,
  // flashes twice on its CSS clock (theme.css's
  // miscast-flash, 1.2 s), and is gone. The state forgets
  // each pop as its flash ends, on the blade flights' own
  // discipline.
  const MISCAST_MS = 1200;
  const [miscastPops, setMiscastPops] = useState<{ id: string; x: number; y: number }[]>([]);
  const pushMiscast = (x: number, y: number) => {
    const id = `miscast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setMiscastPops((prev) => [...prev.slice(-3), { id, x, y }]);
    setTimeout(() => setMiscastPops((prev) => prev.filter((p) => p.id !== id)), MISCAST_MS + 120);
  };
  // THE BLADE'S CLOCK (the delivery, 2026-10-24): while any
  // blade flight is live — a loose or a cast — the map's
  // clock ticks at the stride's 50 ms, the shard's cadence,
  // so the blade's road is walked render by render.
  const anyBladeFlight = bladeFlights.length > 0 || bladeCastFlights.length > 0;
  // A fell's drops in flight (the loot table fix) ride
  // the fast clock too, for their flight's moment.
  const anyDropFlight = dropFx.some(f => Date.now() - f.born < 1200);
  // ── THE MAP'S ONE CLOCK (the summon cluster repair,
  // 2026-10-24) ──────────────────────────────────────────
  // Every clock-drawn motion on the land rides marchNow:
  // patrol and march glides, strike flights, blade flights,
  // bramble growth, the transient workings' frames. Each
  // once kept its OWN interval waking this clock, and in a
  // busy battle they stacked — four or five intervals
  // re-rendering the whole map fifty times a second and
  // more (measured in the repair drive: six to twelve
  // thousand DOM mutations in five seconds of thick fight,
  // against ~120 at rest) — the flashing and clipping a
  // Tender sees when the fight gets thick. One clock now
  // ticks at the fastest rate any live motion needs and
  // stops when nothing moves. The cadences are unchanged:
  // 50 ms while a flight or a growth is live (the shard's
  // road is still walked render by render — never SMIL,
  // which iPad Safari does not run), 125 ms for glides and
  // standing frames. The cast pose keeps its own brief
  // clock above, as it carries the pose's settle timeout.
  const clockFast = anyStrikeFlight || anyBladeFlight || anyBrambleGrowing || anyDropFlight;
  // ELEMENTAL BENDING on the flat face rides the one
  // clock only while working/defending; idle bending
  // stands still-drawn so rest never burns the iPad.
  const anyBendingWork = passiveLives.some(l => {
    const m = bendMode(l.element, l.intent, false);
    return m === "work";
  });
  const clockSlow = anyPatrol || anyMarch || patrolSettingFor !== null || anyTransientFx || islandMarches.length > 0 || anyBendingWork;
  useEffect(() => {
    if (!clockFast && !clockSlow) return;
    const iv = window.setInterval(() => setMarchNow(Date.now()), clockFast ? 50 : 125);
    return () => window.clearInterval(iv);
  }, [clockFast, clockSlow]);
  // THE GLIDE'S OWN CLOCK (the smooth glide, rung 1,
  // 2026-11-11): while any enemy glide is unfinished, the
  // map re-renders on requestAnimationFrame, so the dark
  // walks at the display's own rate between serves instead
  // of stepping at the interval clock's 50/125 ms grain.
  // The loop is SELF-GATING: each frame asks the store
  // whether any glide is still live, and the moment none is
  // — every enemy arrived, or standing still — the loop
  // stops and does not restart until a fresh render finds
  // live motion again (a new snapshot's fold, above). At
  // rest there is no loop at all: no idle battery burn on
  // the iPad this surface is built for. The loop bumps only
  // the frame counter and reads marchNow never — the drawn
  // point comes from the store and the wall clock directly
  // in the wanderer binding below, so the ONE CLOCK's
  // cadences for flights and growths are untouched.
  const glideLiveNow = enemyGlideLive(enemyGlideRef.current, Date.now());
  useEffect(() => {
    if (!glideLiveNow) return;
    let raf = 0;
    let stopped = false;
    const step = () => {
      if (stopped) return;
      if (!enemyGlideLive(enemyGlideRef.current, Date.now())) return;
      setGlideFrame(f => f + 1);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, [glideLiveNow, wanderers]);
  /** The order to the written Blade on one of the
   *  wandering dark, refereed by the server (api.looseBlade).
   *  A loose that lands speaks for itself here (the flight,
   *  the harm); a refusal is RETURNED, not shown — the
   *  click router decides whose words answer the click (a
   *  readied working that can take the click casts over a
   *  held refusal; the refusal is spoken only when nothing
   *  else took the click). */
  const attemptLooseBlade = async (w: { id: number; tileId: number; posQ: number; posR: number }): Promise<{ loosed: boolean; refusal?: string }> => {
    try {
      const res = await api.looseBlade({ wandererId: w.id });
      const wTile = tiles.find((t) => t.id === w.tileId);
      if (wTile) {
        const base = tileCenterScreen(wTile, pan, zoom);
        const size = HEX_BASE_SIZE * zoom;
        const dp = isoOffset(w.posQ, w.posR, size);
        const dc = isoOffset(wTile.q, wTile.r, size);
        const markX = base.cx + (dp.px - dc.px), markY = base.cy + (dp.py - dc.py);
        // THE VOLLEY'S FLIGHTS (Nigel, 2026-11-03): the click
        // launched EVERY blade that answered — each flies
        // from its OWN written ground: the point it was laid
        // at, where the writing carries one, else its hex's
        // heart. (The referee's loosedBlades names them all;
        // an older answer naming only the first still flies
        // that one.)
        const flown = res.loosedBlades ?? [{ workingId: res.workingId, fromTileId: res.fromTileId, harm: res.harm, chargesLeft: res.chargesLeft }];
        for (const lb of flown) {
          const bt = tiles.find((t) => t.id === lb.fromTileId);
          if (!bt) continue;
          const bc = tileCenterScreen(bt, pan, zoom);
          let fx = bc.cx, fy = bc.cy;
          const bw = workings.find((x) => x.id === lb.workingId);
          const bn = (bw?.nums ?? {}) as any;
          if (typeof bn.aimQ === "number" && typeof bn.aimR === "number") {
            const dp2 = isoOffset(bn.aimQ, bn.aimR, size);
            const dc2 = isoOffset(bt.q, bt.r, size);
            fx = bc.cx + (dp2.px - dc2.px); fy = bc.cy + (dp2.py - dc2.py);
          }
          pushBladeFlight(fx, fy, markX, markY);
        }
      }
      // THE LOOSE'S VOICE (Nigel, 2026-10-26): the written
      // Blade rises with its hue's cast sound, and its hit
      // sounds as the blades spear down (the flight's own
      // 1200 ms) — a loose always lands on the dark thing
      // it was loosed at; the referee has already said so.
      const bladeHue = workings.find((x) => x.id === res.workingId)?.hue
        ?? workings.find((x) => x.engine === "blade" && x.tileId === res.fromTileId)?.hue;
      playElementSound(bladeHue, "cast");
      setTimeout(() => playElementSound(bladeHue, "hit"), 1200);
      const volleyN = (res.loosedBlades ?? []).length;
      showHexNotice(res.felled
        ? volleyN > 1
          ? `Every armed blade is loosed — ${volleyN} blades rise and spear down from above, and the dark falls (${res.harm} harm in all).`
          : `The Single Blade is loosed — its blades rise and spear down from above, and the dark falls (${res.harm} harm).`
        : volleyN > 1
          ? `Every armed blade is loosed — ${volleyN} blades rise and spear down from above (${res.harm} harm in all).`
          : `The Single Blade is loosed — its blades rise and spear down from above (${res.harm} harm).`);
      void refreshTerritory();
      return { loosed: true };
    } catch (e) {
      return { loosed: false, refusal: refusalText(e, "The blade could not answer.") };
    }
  };
  /** The click on one of the wandering dark with nothing
   *  else claiming it (the homeland ground): the standing
   *  road unchanged — an ORDER to the written Blade, and a
   *  plain answer rides the refusal's own words into the
   *  notice. The router's road is handleEnemyTap below. */
  const looseBladeAtWanderer = async (w: { id: number; tileId: number; posQ: number; posR: number }) => {
    const r = await attemptLooseBlade(w);
    if (!r.loosed && r.refusal) showHexNotice(r.refusal);
  };
  /** Whether a written Blade stands armed on the land —
   *  the router's first question on any enemy tap. */
  const bladeStandsArmed = () => workings.some((x) => x.engine === "blade" && x.kind === "rune" && (x.charges ?? 0) > 0);
  /** BRICK's reach (Nigel, 2026-10-27 / 2026-11-10):
   *  whether any raised brick can answer this dark — a
   *  fielded Awoken holding bricks aloft within four tiles
   *  of where the dark stands (its free point, never its
   *  hex: no hex-lock, range is the gate). The server judges
   *  the same reach at its own door; this only keeps the
   *  click from being spent on a loose that cannot fly. */
  const brickCanAnswer = (w: { id: number; tileId: number; posQ: number; posR: number }): boolean => {
    const stands = brickStandsRef.current;
    if (!stands.length) return false;
    return stands.some(s => {
      if (s.hovering <= 0) return false;
      const p = placements.find(x => x.awakenedId === s.awakenedId);
      if (!p) return false;
      const t = tiles.find(x => x.id === p.tileId);
      const q = p.posQ != null ? p.posQ : (t?.q ?? 0);
      const r = p.posR != null ? p.posR : (t?.r ?? 0);
      const d = (Math.abs(q - w.posQ) + Math.abs(q + r - w.posQ - w.posR) + Math.abs(r - w.posR)) / 2;
      return d <= 4;
    });
  };
  /** The order to the raised bricks on one of the wandering
   *  dark, refereed by the server (api.looseBricks): every
   *  raised brick in range flies at the dark's whole area.
   *  A loose that lands speaks for itself here; a refusal is
   *  RETURNED, not shown — the click router decides whose
   *  words answer the click, as the Blade's loose above. */
  const attemptLooseBricks = async (w: { id: number; tileId: number; posQ: number; posR: number }): Promise<{ loosed: boolean; refusal?: string }> => {
    try {
      const res = await api.looseBricks({ wandererId: w.id });
      const n = res.throws.reduce((sum, t) => sum + t.bricks, 0);
      showHexNotice(res.felled.length
        ? `The bricks fly — ${n} ${n === 1 ? "brick" : "bricks"} rain on the dark's ground, and ${res.felled.length === 1 ? "it falls" : `${res.felled.length} of the dark fall`} (${res.harm} harm in all).`
        : `The bricks fly — ${n} ${n === 1 ? "brick" : "bricks"} rain on the dark's ground (${res.harm} harm in all).`);
      void refreshTerritory();
      return { loosed: true };
    } catch (e) {
      return { loosed: false, refusal: refusalText(e, "The bricks could not answer.") };
    }
  };
  /** The router's naming refusal (target profiles, Nigel
   *  2026-10-24): a click the readied working cannot take
   *  is answered naming THE READIED WORKING and what IT
   *  targets — never another working's name. */
  const profileRefusal = (sp: { key: string; engine: string; kind: string; name: string; forms: Record<string, string> }): string => {
    const formName = sp.forms[castHueFor(sp)] ?? sp.name;
    return `${formName} is not cast on that — it targets ${targetWordsFor(sp)}.`;
  };
  /** The dark a tap names (target profiles): the wanderer
   *  whose standing point lies within half a hex of the
   *  tapped point — the measure the foe-naming casts
   *  themselves read by (Hold Rune, Rune Shatter) — else
   *  one filed under the tapped hex itself. */
  const shadeUnderTap = (tile: { id: number }, pt?: { q: number; r: number } | null) => {
    if (pt) {
      let best: (typeof wanderers)[number] | null = null;
      let bestD = Infinity;
      for (const w of wanderers) {
        const d = (Math.abs(w.posQ - pt.q) + Math.abs(w.posQ + w.posR - pt.q - pt.r) + Math.abs(w.posR - pt.r)) / 2;
        if (d < bestD) { bestD = d; best = w; }
      }
      if (best && bestD <= 0.5) return best;
    }
    return wanderers.find((w) => w.tileId === tile.id) ?? null;
  };
  /** THE ENEMY CLICK (target profiles, Nigel 2026-10-24
   *  22:20–22:23): a tap on one of the wandering dark is
   *  routed by the profiles, in the order Nigel ruled —
   *   1. THE BLADE'S FIRST CLICK: "a planted blade flies
   *      on first click no matter what is readied — it
   *      flies at the first enemy target." While a written
   *      Blade stands armed it answers first (each loose
   *      spends a charge, so the priority stands while
   *      charges stand). An armed Blade that cannot reach
   *      this dark does not spend the click: its refusal
   *      is HELD and spoken only if nothing else takes it.
   *   2. THE READIED WORKING takes the click when its
   *      declared profiles take an enemy (profileAccepts);
   *      an ENEMY-profile working is cast AT this dark —
   *      the cast names its ground and its own standing
   *      point, the tongue the foe-naming referees read.
   *   3. A MISMATCH refuses naming the readied working
   *      and what it targets (profileRefusal).
   *   4. The Attune ability armed: it feeds GROUND, and
   *      says so in its own name.
   *   5. The strike order (an Awoken's attack stance
   *      awaiting its target) takes the dark's hex, as a
   *      tile tap there always did.
   *   6. Nothing readied: the standing road — the loose's
   *      own plain answer, exactly as it always was. */
  const handleEnemyTap = async (w: { id: number; tileId: number; posQ: number; posR: number }) => {
    if (bandJustClosed()) return;
    let heldRefusal: string | null = null;
    if (bladeStandsArmed()) {
      const r = await attemptLooseBlade(w);
      if (r.loosed) return;
      heldRefusal = r.refusal ?? null;
    }
    if (castMode && castSpell) {
      const profiles = targetProfilesFor(castSpell);
      if (profileAccepts(profiles, "enemy")) {
        if (profiles.includes("enemy")) void doCastMap({ tileId: w.tileId, pointQ: w.posQ, pointR: w.posR });
        else void doCastMap({ tileId: w.tileId });
        return;
      }
      showHexNotice(profileRefusal(castSpell));
      return;
    }
    if (attuneElement) { showHexNotice("Attune feeds a hex of ground — tap the land to feed it, not the dark."); return; }
    if (purifyTargeting && selectedAwoken !== null) {
      const t = tiles.find((x) => x.id === w.tileId);
      if (t) handleHexTap(t);
      return;
    }
    // BRICK (Nigel, 2026-10-27 / 2026-11-10): raised bricks
    // answer the click here, after the strike order — every
    // brick within four tiles of the dark looses at the
    // ground around it, over a held blade refusal exactly as
    // a readied working casts over one. Bricks aloft but out
    // of reach do not spend the click: the router falls
    // through, and the standing road below speaks the
    // loose's own refusal when no blade took the click.
    if (brickCanAnswer(w)) {
      const r = await attemptLooseBricks(w);
      if (r.loosed) return;
      if (r.refusal) { showHexNotice(r.refusal); return; }
    }
    if (heldRefusal) { showHexNotice(heldRefusal); return; }
    if (brickStandsRef.current.some(s => s.hovering > 0)) {
      const r = await attemptLooseBricks(w);
      if (!r.loosed && r.refusal) showHexNotice(r.refusal);
      return;
    }
    void looseBladeAtWanderer(w);
  };
  const [legends, setLegends] = useState<{ champion: Awakened | null; legends: { id: number; awakenedId: number; deed: string; count: number; awokenName: string }[] }>({ champion: null, legends: [] });
  const [showChampionPicker, setShowChampionPicker] = useState(false);
  const [showChampionTab, setShowChampionTab] = useState(false);

  const [showAspects, setShowAspects] = useState(false);
  const [returnReport, setReturnReport] = useState<{ awakenedId: number; text: string } | null>(null);
  const [mood, setMood] = useState<{ mood: string; description: string; endsAt: string } | null>(null);
  // RAIN SOUNDS (Nigel, 2026-12-24): his uploaded rain
  // recordings play while the served water view rains
  // (flat + 3D seat share this face); storm adds thunder.
  useEffect(() => {
    setRainAudio({ rainingTiles: water.rain.filter(rn => rn.raining).length, storm: mood?.mood === "storm" });
  }, [water.rain, mood?.mood]);
  useEffect(() => () => setRainAudio({ rainingTiles: 0, storm: false }), []);
  const [showFriends, setShowFriends] = useState(false);
  const [waveTarget, setWaveTarget] = useState<{ tile: { id: number; q: number; r: number } | null; defenderIds: number[] } | null>(null);
  // THE PARTY (Nigel, 2026-10-20; built 2026-10-21): the
  // membership read — the War-Grounds orders bar below offers
  // adding the chosen Awokin to the party, and says so when
  // it already stands there.
  const partyQ = useQuery({ queryKey: ["party"], queryFn: () => api.getParty() });
  const seedsQ = useQuery({ queryKey: ["seeds"], queryFn: () => api.getSeeds(), refetchInterval: 30000 });
  // ── THE MAP'S ONE SNAPSHOT (the one-pass render, Nigel
  // 2026-10-25: "im still getting a lot of flickerin on
  // screen") ─────────────────────────────────────────────
  // The seed layer and the incursion-columns layer once read
  // these two queries directly — snapshots up to THIRTY
  // SECONDS away from the ground and the figures, which ride
  // the read loop's 2.8 s beat. A seed could wear its old
  // stage over ground that had already turned; a column's
  // line could outlive the battle it announced by half a
  // minute, then jump. The map's layers now read ONLY the
  // snapshot state below, applied whole by the one door
  // (applyWorldSnapshot) from reads that fetch the territory,
  // the seeds and the incursions TOGETHER. The queries
  // themselves still serve the panels that read them (the
  // War-Grounds' seed record) — panels are not the map,
  // and the map no longer paints from them.
  const [mapSeeds, setMapSeeds] = useState<StarSeed[]>([]);
  const [mapColumns, setMapColumns] = useState<IncursionColumn[]>([]);
  // THE PILLARS, FILLED (2026-10-26): the land's watchtowers
  // and grown seeds as axial base points with their radii —
  // the client's mirror of the server's standingPillars,
  // derived from the same served record the map already
  // reads (the buildings list and the seed snapshot). The
  // stride below collides against these, as it collides
  // against the construction's walls.
  useEffect(() => {
    const out: { q: number; r: number; radius: number }[] = [];
    const tileById = new Map(tiles.map(t => [t.id, t]));
    // A shared hex's tower is drawn at its seat (the seat
    // drawing below), so its pillar stands at the seat too —
    // the server registry (standingPillars) computes the same
    // seats from the same building rows, in the same order:
    // every building on the tile but the Dream Shroom wedges.
    const seatsByTile = new Map<number, typeof buildings>();
    for (const b of buildings) {
      if (b.buildingType === "dream-wheat") continue;
      const arr = seatsByTile.get(b.tileId) ?? [];
      arr.push(b);
      seatsByTile.set(b.tileId, arr);
    }
    for (const arr of seatsByTile.values()) {
      arr.forEach((b, seatIndex) => {
        if (b.buildingType !== "watchtower") return;
        const t = tileById.get(b.tileId);
        if (!t) return;
        if (arr.length === 1) {
          out.push({ q: t.q, r: t.r, radius: PILLAR_RADIUS_TOWER });
        } else {
          const off = PILLAR_SEAT_OFFSETS[seatIndex === 0 ? 0 : 1];
          out.push({ q: t.q + off.dq, r: t.r + off.dr, radius: PILLAR_RADIUS_TOWER });
        }
      });
    }
    for (const sd of mapSeeds) {
      if (sd.state !== "held" && sd.state !== "first") continue;
      if (sd.stage === "starseed") continue;
      const t = tileById.get(sd.tileId);
      const q = sd.q ?? t?.q, r = sd.r ?? t?.r;
      if (q == null || r == null) continue;
      out.push({ q, r, radius: sd.stage === "sapling" ? PILLAR_RADIUS_SAPLING : sd.stage === "bastion" ? PILLAR_RADIUS_BASTION : PILLAR_RADIUS_BEACON });
    }
    // THE BASTION BUILDING IS A SOLID (Nigel's photo,
    // 2026-12-24): a bastion raised as a building stood
    // drawn with no pillar at all, here and server-side.
    // It joins the registry, deduped against a grown seed
    // on the same tile (one trunk, one disc).
    for (const t of tiles) {
      if (t.building !== "bastion") continue;
      const standing = out.find((p) => p.q === t.q && p.r === t.r &&
        (p.radius === PILLAR_RADIUS_BASTION || p.radius === PILLAR_RADIUS_BEACON));
      if (standing) standing.radius = Math.max(standing.radius, PILLAR_RADIUS_BASTION);
      else out.push({ q: t.q, r: t.r, radius: PILLAR_RADIUS_BASTION });
    }
    pillarsRef.current = out;
  }, [buildings, mapSeeds, tiles]);
  // The First Seed's hold, polled gently — faster while waves fall.
  const firstSeedQ = useQuery({
    queryKey: ["firstSeedEvent"],
    queryFn: () => api.getFirstSeedEvent(),
    refetchInterval: (q) => ((q.state.data as any)?.event?.state === "holding" ? 5000 : 20000),
  });
  const firstSeedEv = firstSeedQ.data?.event ?? null;
  // When the hold's truth moves (a wave lands, the bank falls), the
  // map's own state is re-read so the ground agrees with the ledger.
  const firstSeedSig = firstSeedEv
    ? `${firstSeedEv.state}|${firstSeedEv.banked}|${firstSeedEv.wavesCleared}|${firstSeedEv.seedStage}|${firstSeedEv.fedEnergy}|${firstSeedEv.defenders.map(d => `${d.awakenedId}:${d.hp}`).join(",")}`
    : "";
  const lastFirstSeedSig = useRef("");
  useEffect(() => {
    if (!firstSeedEv) return;
    if (lastFirstSeedSig.current && lastFirstSeedSig.current !== firstSeedSig) {
      void refreshTerritory();
    }
    lastFirstSeedSig.current = firstSeedSig;
  }, [firstSeedSig]);
  // THE GROWTH-LESSONS + THE CEREMONY (the growth cycle,
  // 2026-10-25; the ceremony and lessons designed 2026-10-24
  // 19:14, ratified 19:21): a lesson slips in at each stage
  // of the FIRST seed's first growth — first entry teaches
  // the draw when a defender first stands at the seed; the
  // Sapling's lesson fires the first time the served stage
  // reads sapling; the Beacon's, the first time it reads
  // beacon (or bastion beyond it). Once per Tender, first
  // trigger only — the registry remembers (frontLessons),
  // and only the first seed teaches: starfield seeds grow
  // by the same law in silence. The CEREMONY is a short
  // story, not a lesson: served once while the first seed's
  // hold still stands unfinished — at the claim's own seat,
  // the name having been chosen at the claim — and
  // remembered by the same registry under its own key.
  const seedFeedTouched = useRef(false);
  useEffect(() => {
    if (seedFeedTouched.current) return;
    if (firstSeedEv && firstSeedEv.state !== "done" && firstSeedEv.defenders.length > 0) {
      seedFeedTouched.current = true;
      homeland.touch("seedfeed");
    }
  }, [firstSeedEv]);
  const seedStageSeen = useRef<string | null>(null);
  useEffect(() => {
    const stage = firstSeedEv?.seedStage;
    if (!stage) return;
    if (seedStageSeen.current === stage) return;
    seedStageSeen.current = stage;
    if (stage === "sapling") homeland.touch("seedsapling");
    if (stage === "beacon" || stage === "bastion") homeland.touch("seedbeacon");
  }, [firstSeedEv?.seedStage]);
  const [ceremonyOpen, setCeremonyOpen] = useState(false);
  const ceremonyChecked = useRef(false);
  useEffect(() => {
    if (ceremonyChecked.current) return;
    if (!firstSeedEv) return;
    ceremonyChecked.current = true;
    if (firstSeedEv.state === "done") return; // the story belongs to the growing, not to a finished lighthouse
    api.getFrontLessons().then(r => { if (!r.seen.includes("ceremony")) setCeremonyOpen(true); }).catch(() => {});
  }, [firstSeedEv]);
  const closeCeremony = () => {
    setCeremonyOpen(false);
    api.markFrontLesson({ lessonKey: "ceremony" }).catch(() => {});
  };
  const bastionQ = useQuery({ queryKey: ["bastion"], queryFn: () => api.getBastion(), refetchInterval: 30000 });
  const handleFetchSeed = async (seedId: number, awakenedIds: number[]) => {
    try {
      await api.fetchSeed({ seedId, awakenedIds });
      showHexNotice("The fetch party rides — may they come home heavy.");
      void seedsQ.refetch();
      void refreshTerritory();
    } catch (e) { showHexNotice(refusalText(e, "The fetch could not ride.")); }
  };
  const handleHoldSeed = async (seedId: number) => {
    try {
      await api.holdSeed({ seedId });
      showHexNotice("The bastion rises — the seed is HELD.");
      void seedsQ.refetch();
      void refreshTerritory();
      const rb = await api.getBuildings();
      setBuildings(rb.buildings);
    } catch (e) { showHexNotice(refusalText(e, "The hold could not be raised.")); }
  };
  const [showTargetMap, setShowTargetMap] = useState(false);

  // Hand = Awoken not on field
  const placedIds = useMemo(() => new Set(placements.map(p => p.awakenedId)), [placements]);
  // THE HAND OF TWENTY (Station 4, Nigel 2026-10-20): the dock
  // holds the play hand — the twenty the Tender keeps ready —
  // once the bastion's ledger has been read. The reserve waits
  // in the deck (the collection hosts them all); the staged
  // wait at the bastion. Neither stands in the dock.
  const hand = useMemo(() => {
    const bv = bastionQ.data;
    if (!bv) return tenderItems.filter(a => !placedIds.has(a.id));
    const inHand = new Set(bv.hand.ids);
    const staged = new Set(bv.staged.map(s => s.awakenedId));
    return tenderItems.filter(a => !placedIds.has(a.id) && inHand.has(a.id) && !staged.has(a.id));
  }, [tenderItems, placedIds, bastionQ.data]);

  // Energy cap: 10 base + power-based bonus per Awoken (hand AND field).
  // TRIPLED 2026-10-13 (Nigel): 1-3 power: +3, 4-6: +6, 7-9: +9, 10+: +12.
  // The cap itself is serverMaxEnergy (see refreshEnergy above) —
  // no local formula remains to drift away from the server again.
  const maxEnergy = serverMaxEnergy;

  // Whisper state: which field Awoken is speaking
  const [whisper, setWhisper] = useState<{ awakenedId: number; text: string } | null>(null);

  useEffect(() => {
    api.getLegends().then(setLegends).catch(() => {});
    // Return report: an Awoken speaks of buildings and needs
    api.getTerritory().then(t => {
      if (t.mood) { setMood(t.mood); moodSeenRef.current = t.mood.mood; }
      const fieldAwoken = t.placements.map((p: any) => p.awakenedId);
      if (!fieldAwoken.length) return;
      const buildings = t.buildings ?? [];
      const hasBuildings = buildings.length > 0;
      const hasWatchtower = buildings.some((b: any) => b.type === "watchtower");
      const hasDefense = buildings.some((b: any) => b.type === "thorn_wall" || b.type === "watchtower");
      const curseNear = t.tiles.some((tile: any) => tile.cursed);
      const text = pickReturnReport(hasBuildings, hasWatchtower, curseNear, hasDefense);
      if (text) {
        const speaker = fieldAwoken[Math.floor(Math.random() * fieldAwoken.length)];
        setReturnReport({ awakenedId: speaker, text });
        // Clear after 12 seconds
        setTimeout(() => setReturnReport(null), 12000);
      }
    }).catch(() => {});
    refreshEnergy();
    const onFocus = () => refreshEnergy();
    window.addEventListener("focus", onFocus);
    if (tiles.length) {
      api.getWave().then(w => {
        setWave(w);
      }).catch((e) => {
        console.error("[Territory] getWave failed:", e);
      });
    } else {
      console.warn("[Territory] Skipping getWave: tiles.length is 0");
    }
    return () => window.removeEventListener("focus", onFocus);
  }, [tiles.length]);

  // Load buildings + game config
  useEffect(() => {
    api.getBuildings().then(r => setBuildings(r.buildings)).catch(() => {});
    api.call("getGameConfig", {}).then(setGameConfig).catch(() => {});
  }, []);

  // Field Awoken whisper from time to time (only on field, never in hand)
  useEffect(() => {
    if (placements.length === 0) return;
    const whisperTimer = setInterval(() => {
      const placement = placements[Math.floor(Math.random() * placements.length)];
      setWhisper({ awakenedId: placement.awakenedId, text: randomWhisper() });
      setTimeout(() => setWhisper(null), 7000);
    }, 20000 + Math.random() * 15000);
    return () => clearInterval(whisperTimer);
  }, [placements]);

  useEffect(() => {
    (async () => {
      try {
        let snap = await readWorldSnapshot();
        if (snap.t.tiles.length === 0) {
          // No ground at all: sow the first seed's world (idempotent
          // on the server) and read the land again — the seed waits
          // at its cursed center from the first glance.
          await api.ensureFirstSeed().catch(() => {});
          snap = await readWorldSnapshot();
        }
        applyWorldSnapshot(snap);
      } catch (e) {
        console.error("[Territory] getTerritory failed:", e);
      } finally {
        setTerritoryLoaded(true);
      }
    })();
  }, []);

  // The First Patrol arrives gathered (Wake, Nigel 2026-10-17): seed
  // the patrol ONCE, when the territory's true state is known. While
  // the first seed's hold stands open, the patrol is named to the
  // seed's company — the deploy selection, up to the hex's four.
  // The event done (or never sown) → they simply stand in the party
  // as woken; the wheel's cast fields them at the Tender's side.
  const patrolSeededRef = useRef(false);
  useEffect(() => {
    if (patrolSeededRef.current || !territoryLoaded || firstSeedQ.isPending) return;
    if (!initialPatrolIds || initialPatrolIds.length === 0) return;
    patrolSeededRef.current = true;
    const mine = initialPatrolIds.filter(id => tenderItems.some(a => a.id === id));
    if (mine.length === 0) return;
    if (firstSeedEv && firstSeedEv.state !== "done") {
      setSeedTeam(mine.slice(0, 4));
    }
  }, [territoryLoaded, tiles, placements, initialPatrolIds, tenderItems, firstSeedQ.isPending, firstSeedEv]);

  useEffect(() => {
    api.getGrimoire().then(setGrim).catch(() => {});
    api.getTenderExp().then((g) => setGrimGate({ level: g.level, wardRuneUnlocked: g.wardRuneUnlocked, healAmount: g.healAmount, startingSpellKey: g.startingSpellKey ?? null, unlockedSpells: g.unlockedSpells ?? [] })).catch(() => {});
  }, []);

  // The read loop's turn-keeping (see THE READ LOOP below):
  // a sequence per loop read, and the moment the live one
  // began, so a read that never settles can be given up on
  // without a late answer rewinding the land.
  const readLoopBusyRef = useRef(false);
  const readLoopSeqRef = useRef(0);
  const readLoopSinceRef = useRef(0);
  // Whether a battle stands on the land as the latest read
  // served it (darks standing) — the read loop below reads
  // at the realtime grain while one does, and relaxes to
  // the battle beat when none does (THE TWO GEARS'
  // amendment, 2026-10-28).
  const battleLiveRef = useRef(false);
  // ── THE LAND SPEAKS ITS LOSSES (the summon cluster
  // repair, 2026-10-24) ─────────────────────────────────
  // A follower bitten down in the fight goes home to the
  // hand — her placement simply stops being served, and
  // until this watch nothing said so: from the Tender's
  // side of the screen she had only "stopped following"
  // and "wasn't doing anything", even after a reload.
  // Each read remembers the field it held; when the next
  // read misses a figure, the land speaks her fall in its
  // standing notice. The one innocent disappearance is
  // never mourned: a figure who arrived at the bastion
  // stands in the elsewhere ledger as staged, and is
  // skipped — every other road off the field (death in
  // the battle, dispersal in a siege defeat) is a fall,
  // and is named as one.
  const lastFieldRef = useRef<Map<number, string>>(new Map());
  const rememberField = (ps: FieldPlacement[]) => {
    lastFieldRef.current = new Map(ps.map((p) => [p.awakenedId, p.name]));
  };
  const noteFieldLosses = (refreshed: { placements: FieldPlacement[]; elsewhere?: { name: string; where: string }[] }) => {
    const prev = lastFieldRef.current;
    if (prev.size > 0) {
      const stillThere = new Set(refreshed.placements.map((p) => p.awakenedId));
      const stagedNames = new Set((refreshed.elsewhere ?? []).filter((e) => e.where === "staged").map((e) => e.name));
      const fallen: string[] = [];
      for (const [id, name] of prev) {
        if (stillThere.has(id) || stagedNames.has(name)) continue;
        fallen.push(name);
      }
      if (fallen.length === 1) showHexNotice(`${fallen[0]} has fallen — she returns to your hand.`);
      else if (fallen.length > 1) showHexNotice(`${fallen.join(", ")} have fallen — they return to your hand.`);
    }
    rememberField(refreshed.placements);
  };
  // THE DROP TABLE'S VOICE: a territory read carries the
  // pack's new face and the spoken lines of what the dark
  // left behind since the last read (the server drains
  // them once) — speak them as the land speaks its losses.
  const noteDropNotices = (t: { pack?: PackView; dropNotices?: string[]; loot?: LootEntry[]; dropEvents?: DropEventView[] }) => {
    if (t.pack) setPack(t.pack);
    if (t.loot) setLoot(t.loot);
    // THE SPRING (the loot table fix): each drained drop
    // event takes flight — the faces spring out of the
    // place the dark stood and fly to the Tender (the
    // land-front layer draws them on the march clock).
    if (t.dropEvents && t.dropEvents.length > 0) {
      const born = Date.now();
      setDropFx((prev) => [
        ...prev.filter((f) => born - f.born < 1400),
        ...t.dropEvents!.map((ev) => ({ id: ++dropFxSeq.current, fromQ: ev.fromQ, fromR: ev.fromR, drops: ev.drops as DropLike[], born })),
      ]);
    }
    const lines = t.dropNotices ?? [];
    if (lines.length > 0) {
      showHexNotice(lines.slice(0, 3).join(" ") + (lines.length > 3 ? " And more besides." : ""));
    }
  };
  // ── THE ONE DOOR (the one-pass render, Nigel 2026-10-25) ──
  // Every read of the world — the loop's beat, the first
  // load, and every action's refresh after it acts — comes
  // through readWorldSnapshot, which fetches the territory,
  // the seeds and the incursions TOGETHER, and lands through
  // applyWorldSnapshot, which sets every slice of the map's
  // state in the one batch. Before this door, the action
  // handlers each applied the slices they fancied from their
  // own reads — placements without ground, ground without
  // the dark — and a loop read already in flight could then
  // land and rewind the fresher slices to its older moment:
  // the mosaic a Tender sees as figures vanishing and tiles
  // flashing. Now a snapshot is stamped with the token of
  // its read's beginning, and a read that lands after a
  // NEWER snapshot has been applied is turned away whole —
  // the loop's old sequence guard, widened to every door.
  // The land's voices (losses, drops, strike witnesses) are
  // spoken only by the snapshot that is applied, and each is
  // seen-guarded, as they always were.
  const snapshotTokenRef = useRef(0);
  const appliedTokenRef = useRef(0);
  const frameIdRef = useRef(0);
  const [frameId, setFrameId] = useState(0);
  type WorldSnapshot = {
    token: number;
    t: Awaited<ReturnType<typeof api.getTerritory>>;
    seeds: StarSeed[] | null;
    columns: IncursionColumn[] | null;
  };
  // DELTA SYNC (smooth-running Build 3): this face's own
  // held tile set and its stamp. Per face, never shared —
  // a room seat and the homeland are different lands, and
  // each merges only against the base its own last answer
  // named. The base is captured BEFORE the read goes out:
  // two reads in flight both name the same base, each
  // delta merges onto that exact base (never onto
  // whatever landed meanwhile), and only the newest
  // token's merge becomes the held set — a late older
  // answer is turned away by applyWorldSnapshot's guard
  // and must not rewind the held set either.
  const heldTilesRef = useRef<{ version: string | null; tiles: TerritoryTile[]; token: number }>(
    { version: null, tiles: [], token: 0 });
  const readWorldSnapshot = async (): Promise<WorldSnapshot> => {
    const token = ++snapshotTokenRef.current;
    const base = heldTilesRef.current;
    const [t, s, inc] = await Promise.all([
      api.getTerritory(base.version),
      api.getSeeds().catch(() => null),
      api.getIncursions().catch(() => null),
    ]);
    if (t.tilesDelta && !base.version) {
      // A delta against a base this face does not hold
      // cannot be merged — ask again for the whole land.
      // (The server only deltas against a stamp it was
      // sent; this is the floor under that promise.)
      Object.assign(t, await api.getTerritory());
    }
    if (t.tilesDelta && base.version) {
      const merged = mergeTilesDelta(base.tiles, t);
      if (merged) {
        t.tiles = merged;
      } else {
        // The delta does not account for every tile it
        // names — the whole land, again, rather than a
        // land with a hole in it.
        Object.assign(t, await api.getTerritory());
      }
    }
    if (t.tilesVersion && token > heldTilesRef.current.token) {
      heldTilesRef.current = { version: t.tilesVersion, tiles: t.tiles, token };
    }
    return { token, t, seeds: s ? (s.seeds ?? []) : null, columns: inc ? (inc.columns ?? []) : null };
  };
  /** Apply one whole snapshot. Returns false when the read
   *  was overtaken by a newer applied snapshot — its moment
   *  must not rewind the land. */
  // STRUCTURAL SHARING (Nigel, 2026-12-17: "page stop
  // loading where everything is every 3s causing jitter"):
  // a snapshot slice whose record did not change keeps its
  // very object, so signatures, effects and the voxel seat
  // see the same land and do no work for a read that moved
  // nothing. Only changed slices are set.
  const sliceJsonRef = useRef(new Map<string, string>());
  const tilesVersionRef = useRef<string | null>(null);
  const applyWorldSnapshot = (snap: WorldSnapshot): boolean => {
    if (snap.token < appliedTokenRef.current) return false;
    appliedTokenRef.current = snap.token;
    const refreshed = snap.t;
    let anyChanged = false;
    const setIfChanged = (key: string, value: unknown, setter: (v: any) => void) => {
      const j = JSON.stringify(value ?? null);
      if (sliceJsonRef.current.get(key) !== j) {
        sliceJsonRef.current.set(key, j); setter(value); anyChanged = true;
      }
    };
    if ((refreshed as any).tilesVersion !== tilesVersionRef.current) {
      tilesVersionRef.current = (refreshed as any).tilesVersion ?? null;
      setTiles(refreshed.tiles); anyChanged = true;
    }
    setIfChanged("placements", refreshed.placements, setPlacements);
    setIfChanged("elsewhere", refreshed.elsewhere ?? [], setElsewhere);
    setIfChanged("beaconBattle", refreshed.battle ?? null, (v) => {
      setBeaconBattle(v); onBeaconBattleRef.current?.(v);
    });
    setIfChanged("islandMarches", refreshed.islandMarches ?? [], setIslandMarches);
    setIfChanged("brickStands", refreshed.bricks ?? [], setBrickStands);
    setIfChanged("levitations", refreshed.levitations ?? [], setLevitations);
    setIfChanged("peakFlight", refreshed.peakFlight ?? null, setPeakFlight);
    setIfChanged("buildPieces", refreshed.buildPieces ?? [], setBuildPieces);
    setIfChanged("snapBuild", refreshed.snapBuild, setSnapBuild);
    setIfChanged("moonShrooms", refreshed.moonShrooms ?? [], setMoonShrooms);
    setIfChanged("purifies", refreshed.purifies ?? [], setPurifies);
    setIfChanged("runes", refreshed.runes ?? [], setRunes);
    setIfChanged("workings", refreshed.workings ?? [], setWorkings);
    setIfChanged("tenderStand", roomSelfStandRef.current ?? refreshed.tender ?? null, setTenderStand);
    const anchorSeqSeen = (refreshed.tender as { anchorSeq?: number } | null)?.anchorSeq;
    if (typeof anchorSeqSeen === "number" && anchorSeqSeen > tenderReportSeqRef.current) {
      tenderReportSeqRef.current = anchorSeqSeen;
    }
    setIfChanged("summoning", refreshed.summoning ?? { company: [], reinforcements: [], summonersPower: 0, standCursed: false }, setSummoning);
    setIfChanged("wanderers", refreshed.wanderers ?? [], setWanderers);
    setIfChanged("webPatches", refreshed.webPatches ?? [], setWebPatches);
    foldEnemyGlide(enemyGlideRef.current, refreshed.wanderers ?? [], Date.now());
    battleLiveRef.current = (refreshed.wanderers ?? []).length > 0;
    noteDropNotices(refreshed);
    setIfChanged("defenceWorks", refreshed.defenceWorks ?? [], setDefenceWorks);
    setIfChanged("shrubs", refreshed.shrubs ?? [], setShrubs);
    setIfChanged("darkGrowth", refreshed.darkGrowth ?? { root: null, tendrils: [] }, setDarkGrowth);
    setIfChanged("warding", refreshed.warding ?? { raised: false, veil: null, keptTileIds: [] }, setWarding);
    setIfChanged("alchemy", refreshed.alchemy ?? { families: [] }, setAlchemy);
    noteWeaponStrikes(refreshed.weaponStrikes, refreshed.weaponStrike);
    notePlacementStrikes(refreshed.strikes, refreshed.tiles);
    noteWorldEvents(refreshed.worldEvents);
    setIfChanged("starHexes", refreshed.starHexes ?? [], setStarHexes);
    setIfChanged("water", refreshed.water ?? { cells: [], rain: [], falls: [], moisture: [] }, setWater);
    setIfChanged("bendWork", refreshed.bendWork ?? [], setBendWork);
    noteRainFalls(refreshed.rainFalls);
    if (typeof refreshed.terrainBank === "number") setTerrainBank(refreshed.terrainBank);
    noteFieldLosses(refreshed);
    if (snap.seeds) setIfChanged("seeds", snap.seeds, setMapSeeds);
    if (snap.columns) setIfChanged("columns", snap.columns, setMapColumns);
    if (anyChanged) { frameIdRef.current += 1; setFrameId(frameIdRef.current); }
    // The frame's census, kept where a drive (or a curious
    // hand in the console) can read it: the counts the map
    // is painting from, under the frame's one number.
    (window as any).__awokenWorldFrame = {
      id: frameIdRef.current,
      tiles: refreshed.tiles.length,
      placements: refreshed.placements.length,
      wanderers: (refreshed.wanderers ?? []).length,
      seeds: snap.seeds ? snap.seeds.length : -1,
      columns: snap.columns ? snap.columns.length : -1,
    };
    // THE GLIDE'S CENSUS (the smooth glide's drive,
    // 2026-11-11): the glide store's tracks, exposed the
    // same way — a drive reads the drawn point's own inputs
    // (prev/latest/arrival moments) without touching the
    // module, and asserts the draw from them.
    (window as any).__awokenEnemyGlide = [...enemyGlideRef.current.entries()].map(([id, tr]) => ({
      id, prev: tr.prev, prevAt: tr.prevAt, latest: tr.latest, latestAt: tr.latestAt,
    }));
    return true;
  };
  const refreshTerritory = async (loopSeq?: number) => {
    const snap = await readWorldSnapshot();
    // A read the loop already gave up on (see THE READ LOOP
    // below) lands too late to speak: a newer read has the
    // land, and this one's older snapshot must not rewind it.
    if (loopSeq !== undefined && readLoopSeqRef.current !== loopSeq) return;
    applyWorldSnapshot(snap);
  };

  // PASSIVE LIVES (step 4, Nigel 2026-12-10): in the 3D seat
  // the Awokin walk and work at their own whim from the
  // moment of entry. The tick is server authority; this
  // seat only asks, draws the stored roads, and refreshes
  // the land when work lands so marks, thickness and the
  // pool visibly answer. The flat face never ticks it.
  useEffect(() => {
    if (!face3d) return;
    let alive = true;
    let busy = false;
    let lastRefresh = 0;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const r = await api.passiveLivesTick();
        if (!alive) return;
        const keep = (key: string, value: unknown, setter: (v: any) => void) => {
          const j = JSON.stringify(value ?? null);
          if (sliceJsonRef.current.get(key) !== j) { sliceJsonRef.current.set(key, j); setter(value); }
        };
        keep("passiveLives", r.lives, setPassiveLives);
        keep("telekineticFlights", r.telekineticFlights ?? [], setTelekineticFlights);
        if (r.fallingBricks?.length) keep("fallingBricks", r.fallingBricks, setFallingBricks);
        keep("darkMatter", r.darkMatter ?? [], setDarkMatter);
        keep("lootWaiting", r.loot ?? [], setLootWaiting);
        setEnergy(r.energy);
        const telling = r.events.find((e) => /Erosion|found|complete|lake|loot|dark|island|tosses|orbit|coalesce/i.test(e));
        if (telling) showHexNotice(telling);
        // PURIFY RESPONDS (Nigel, 2026-12-21): a cleansing
        // act answers at once, not on the 4 s throttle —
        // each column turns as its purify lands.
        const purifyLanded = r.events.some((e) => /purifies \d+ column/.test(e));
        if (r.changed && (purifyLanded || Date.now() - lastRefresh > 4000)) {
          lastRefresh = Date.now();
          // shed bricks fall first; the land answers after
          if (r.fallingBricks?.length) refreshAfterFalling(r.fallingBricks);
          else void refreshTerritory();
        }
      } catch { /* the next beat asks again */ }
      busy = false;
    };
    void tick();
    const iv = window.setInterval(() => { void tick(); }, 1200);
    return () => { alive = false; window.clearInterval(iv); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face3d]);

  // CONTINUOUS MOVEMENT (Nigel, 2026-12-18): in the 3D seat
  // the position stream stands beside the snapshot reads —
  // 10 Hz, delta-only, read-only on the server. It carries
  // places only; land, inventory, battle and every other
  // record still ride the snapshot, and if the stream drops
  // the snapshot roads carry the figures as before.
  useEffect(() => {
    if (!face3d || !movementStreamEnabled()) return;
    const buffers = movementRef.current;
    (window as any).__awokenMovement = buffers;
    return openMovementStream(buffers);
  }, [face3d]);

  // ── THE READ LOOP (the Token Strip, Nigel 2026-10-23) ───
  // The living battle settles only inside getTerritory reads
  // — and until this loop, NOTHING polled it while the map
  // stood open, so a fight arrived in sixty-second lumps: a
  // dark invisible at one glance, standing at the next, dead
  // at the third (the uncle's first entry died of exactly
  // this). The loop reads on the battle's own cadence — the
  // server's BATTLE_BEAT_MS, 2800 ms — for as long as the
  // map is mounted. It starts no fight and simulates none:
  // every settle happens server-side inside the read it
  // makes, and what it carries back (wanderers, wounds,
  // strike witnesses) is the one real fight, witnessed.
  const HOMELAND_BATTLE_BEAT_MS = 2800;
  // THE TWO GEARS' AMENDMENT (Nigel, 2026-10-28 16:29:
  // attacks and movement reconciled LIVE, like a realtime
  // strategy game — attunement was the only thing he
  // wanted tracked at 60 seconds). The server now settles
  // the war itself on its realtime gear (500 ms, the
  // battle engine's own sub-step grain); a map that only
  // read every 2.8 s would still SHOW the fight in lumps.
  // So while a battle stands on the land — darks standing
  // in the latest read — this loop reads at the realtime
  // grain, and figures move and shots land as they
  // happen; when no battle stands it relaxes to the
  // battle beat, as it always has. The loop still starts
  // no fight and simulates none: it only reads sooner.
  const HOMELAND_REALTIME_READ_MS = 500;
  // A read is given twenty seconds — far beyond any healthy
  // read — before the loop calls it lost. The fetch beneath
  // carries no timeout of its own, so a request that hangs
  // (a connection dropped mid-flight) would otherwise hold
  // the busy mark FOREVER: the land would never be read
  // again, followers would freeze mid-march and no strike
  // would ever land, until a reload — and the same hang
  // after the reload would read as "reloaded and things
  // were the same" (the summon cluster, 2026-10-24). The
  // loop now lets a lost read go and reads again; the lost
  // read's late answer is turned away by its sequence, and
  // it cannot clear a newer read's turn.
  const READ_LOOP_LOST_MS = 20000;
  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const beat = () => {
      if (stopped) return;
      // The next beat is laid down FIRST, at the cadence
      // the land's state now calls for (the realtime grain
      // while a battle stands, the battle beat when none
      // does) — so a read that hangs can never stop the
      // loop: the lost-read escape below rides on the
      // beats continuing without it.
      timer = window.setTimeout(beat, battleLiveRef.current ? HOMELAND_REALTIME_READ_MS : HOMELAND_BATTLE_BEAT_MS);
      if (readLoopBusyRef.current && Date.now() - readLoopSinceRef.current < READ_LOOP_LOST_MS) return;
      const seq = ++readLoopSeqRef.current;
      readLoopBusyRef.current = true;
      readLoopSinceRef.current = Date.now();
      refreshTerritory(seq)
        .catch(() => {})
        .finally(() => { if (readLoopSeqRef.current === seq) readLoopBusyRef.current = false; });
    };
    timer = window.setTimeout(beat, HOMELAND_BATTLE_BEAT_MS);
    return () => { stopped = true; if (timer !== undefined) window.clearTimeout(timer); };
    // refreshTerritory is the component's standing read; the
    // loop binds the one from the first render, whose state
    // setters and refs are the component's own throughout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── THE WAKE IS SPOKEN (the summon cluster repair,
  // 2026-10-24) ─────────────────────────────────────────
  // A Tender who stands in the curse is worn down by it,
  // beat on beat; when he falls he wakes — half-healed —
  // at his bastion or his safe hex, which may stand clear
  // across the land from where he fell. Nothing used to
  // say so: the figure simply was not where the player
  // left it, and a reload "brought him back" only because
  // it re-centred the view. The wake is now spoken in the
  // land's standing notice, the same voice that answers a
  // summon, the moment a read first shows him standing
  // again on different ground than he fell on.
  const prevStandRef = useRef<{ tileId: number; down: boolean } | null>(null);
  useEffect(() => {
    const prev = prevStandRef.current;
    const cur = tenderStand ? { tileId: tenderStand.tileId, down: !!tenderStand.down } : null;
    prevStandRef.current = cur;
    if (prev && cur && prev.down && !cur.down && prev.tileId !== cur.tileId) {
      showHexNotice(placements.length > 0
        ? "You fell in the curse. You wake where the light holds, half-healed — your company musters to you there."
        : "You fell in the curse. You wake where the light holds, half-healed.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenderStand]);

  // ── THE HOMELAND LESSONS' TOUCHES (the tutorial redo,
  // Nigel 2026-10-23 23:23 + 23:33; shape law 23:37) ──────
  // Each homeland system is touched at its FIRST touch, and
  // the registry (the front screen's own, extended) keeps
  // each touch to once per Tender, ever. The touches observe
  // their systems; they never sit inside them.
  //
  // THE FIRST VISIT (23:33): the ground's first loading is
  // the first visit's door. Three lessons queue in the
  // visit's own order — the PARTY first (setting the party
  // is the first thing done on this ground; the first three
  // stand pre-set by piece 4, and the lesson teaches
  // CHANGING it at the real controls: while it speaks, the
  // 🌳 door it names wears the pointing ring in the render,
  // and the book's Party tab it opens adds and returns
  // Awokin in the one ledger), then the WAY BACK (the map's
  // button, which now reads RETURN), then the SAFE HEX (the
  // ground's first truth, taught at the ground's first
  // touch).
  useEffect(() => {
    if (!territoryLoaded) return;
    homeland.touch("party");
    homeland.touch("return");
    homeland.touch("safehex");
    // The registry's once-only law makes this arrival queue
    // fire exactly once per Tender, however often the ground
    // loads after.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [territoryLoaded]);
  // THE BATTLE YOU CAN WATCH: the first dark standing on
  // this ground is the battle system's first touch — the
  // fight is live from that moment, beat by beat (the strike
  // witness touches it too, at the first blow flown).
  useEffect(() => {
    if (territoryLoaded && wanderers.length > 0) homeland.touch("battle");
  }, [territoryLoaded, wanderers.length, homeland.touch]);
  // CASTING BY RANGE: the first readying of a working —
  // by the wheel, the hotbar or the book, every readying
  // road lands in castMode + castSpellKey — is the cast's
  // first touch.
  useEffect(() => {
    if (castMode && castSpellKey) homeland.touch("cast");
  }, [castMode, castSpellKey, homeland.touch]);
  // ORDERS: the orders wheel's first opening teaches the
  // wheel that opened — one Awokin's wheel for a single
  // choosing, the company's wheel for a band of many (the
  // band's completion in completeBand is the only road that
  // opens it with many).
  useEffect(() => {
    if (!ordersWheel) return;
    homeland.touch(ordersWheel.ids.length > 1 ? "group" : "orders");
    // THE AWARD ROAD (§1): the wheel opened — a door of the road.
    pingRoadNav("wheel", roadQueryClient);
  }, [ordersWheel, homeland.touch]);
  // THE WARNING WITH TEETH (23:33): the first step toward
  // the cursed lands. The server's own reckoning of the
  // Tender's stand (getTerritory's standCursed, carried in
  // the summoning view) standing cursed IS that step taken
  // — the early-entry raise's own ground.
  useEffect(() => {
    if (summoning.standCursed) homeland.touch("warning");
  }, [summoning.standCursed, homeland.touch]);

  // ── THE BUILDING SYSTEM (Nigel, 2026-10-19) ──────────────────
  // The map is the UI: a dashed ghost on the void founds the
  // work; a tap on a rising work opens its card; pours of 10
  // from the Tender's own pools fill its stages (the presence
  // of Awokin standing on it builds slowly for free).
  const fetchBuildPools = async () => {
    try {
      const att = await api.getAspectAttunement();
      setBuildPools(att.levels ?? {});
    } catch { setBuildPools(null); }
  };
  const openBuildGhost = (q: number, r: number) => {
    setBuildSel({ kind: "ghost", q, r });
    void fetchBuildPools();
  };
  const openBuildTile = (tileId: number) => {
    setBuildSel({ kind: "tile", tileId });
    void fetchBuildPools();
  };
  const handleBeginBuild = async (q: number, r: number) => {
    try {
      const res = await api.beginBuild({ q, r });
      await refreshTerritory();
      setBuildSel({ kind: "tile", tileId: res.tileId });
      showHexNotice("The work is founded — stone begins to gather, piece by piece.");
    } catch (err) {
      showHexNotice(err instanceof Error ? err.message : "The work would not begin.");
    }
  };
  // ── THE ATTUNE ABILITY'S TAP (Nigel, 2026-10-21):
  // Attune rides the wheel now — the readied element
  // (attuneElement) takes the tap: one point of it leaves
  // the pool and pours into the tapped tile's bank, the
  // very bank the standing press pours into. The tap names
  // its tile; the server measures the reach from where the
  // Tender stands (his hex, its ring, and his skill's
  // bonus) and answers in its own plain words. Ground a
  // rune or ward of his stands on takes the point the same
  // way, and the answer names the working. The mode is
  // sticky — tap on to lay on — and only the pool's dry
  // refusal sets it down unasked, as a cast run ends on
  // the purse's refusal.
  const handleAttuneTap = async (tile: { id: number }, elementOverride?: string, pt?: { colI?: number; colJ?: number } | null) => {
    const element = elementOverride ?? attuneElement;
    if (!element) return;
    // ATTUNE AT COLUMN GRAIN (Amendment 24): when the tap
    // names a tiny column inside the hex — the 3D seat's
    // taps do; the flat face's never do — the same armed
    // Attune lands on that column through the column door:
    // the server finds the three columns directly under a
    // standing Awokin. Same button, same cost,
    // same pool; only the grain is finer.
    if (pt && pt.colI != null && pt.colJ != null) {
      try {
        const res = await api.attuneColumn({ element, tileId: tile.id, colI: pt.colI, colJ: pt.colJ });
        await refreshTerritory();
        await fetchBuildPools();
        if (element === "fire") showHexNotice("Fire is imbued into the land — it does not count toward a rise.");
        else if (res.footprint.some((c) => c.ready)) showHexNotice("The columns under the Awokin are ready — select one to raise it or bank its attunement.");
        else showHexNotice("Attunement rests on the three columns directly under the Awokin.");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "The attuning was refused.";
        showHexNotice(msg);
        if (/pool holds 0/.test(msg)) setAttuneElement(null);
      }
      return;
    }
    try {
      const res = await api.attuneTile({ element, tileId: tile.id });
      await refreshTerritory();
      await fetchBuildPools();
      if (res.turned) showHexNotice(`The ground turns — it holds ${res.element} now.`);
      else if (res.working) showHexNotice(`A ${element} point rests on your ${res.working} — that ground now holds ${res.attunePoints} of ${res.attuneElement}, beside everything it already held.`);
      else if (res.attuneElement) showHexNotice(`A ${element} point rests in that ground — it now holds ${res.attunePoints} of ${res.attuneElement}, beside everything it already held.`);
      else showHexNotice(`A ${element} point rests in that ground.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "The attuning was refused.";
      showHexNotice(msg);
      if (/pool holds 0/.test(msg)) setAttuneElement(null);
    }
  };
  const handlePourBuild = async (tileId: number, opts?: { branch?: "tide" | "sky"; finish?: "bake" | "lower" }) => {
    try {
      const res = await api.pourBuild({ tileId, ...opts });
      await refreshTerritory();
      await fetchBuildPools();
      if (res.buildStage >= 5) showHexNotice(res.lowered ? "The work stands finished — lowered deep, and the tide paid its yield." : "The work stands finished — baked sealed, its charge held fast.");
      else if (res.buildStage === 4) showHexNotice("The branch is crowned. Fire finishes what the elements began.");
      else if (res.buildStage === 3) showHexNotice("The hex is woven whole and green. Now the branch: tide's lake, or sky's isle.");
      else if (res.buildStage === 2) showHexNotice("The stone has coalesced — the ground holds. Root weaves it together now.");
    } catch (err) {
      showHexNotice(err instanceof Error ? err.message : "The pour was refused.");
    }
  };

  // ── THE TENDER'S GLIDE ENGINE ─────────────────────────────────
  // Mirror the live land, camera and input gates into refs the
  // engine's clocks read (the state block sits beside the zoom).
  // CASTING DOES NOT STILL THE BODY (Twelve #6 — Nigel,
  // 2026-10-25: "casting is still causing movement to be
  // locked"): a readied working (castMode) is NOT among the
  // gates here — the body walks, leaps and pad-glides while a
  // working stands readied and while a cast fires, exactly as
  // the Attune ability (never a gate) always allowed. The
  // gates that stand are the armed ORDERS flows and panels,
  // whose taps the body would otherwise answer twice.
  useEffect(() => {
    tenderTilesRef.current = tiles;
    tenderPanRef.current = pan;
    tenderZoomRef.current = zoom;
    tenderStandRef.current = tenderStand;
    wardingRef.current = warding;
    tenderInputBlockedRef.current = !!(
      moveTargeting || purifyTargeting ||
      patrolSettingFor !== null || pendingMarch !== null ||
      showBattleground || selectedBuilding || pendingTile !== null || hexConfirm
    );
  });

  const tenderTileCenter = (tileId: number) => {
    const t = tenderTilesRef.current.find(t => t.id === tileId);
    return t ? tileCenterScreen(t, tenderPanRef.current, tenderZoomRef.current) : null;
  };
  /** The stand tile's ground centre — where the BODY stands.
   *  The figure is drawn at tenderTileCenter's lifted point;
   *  the stride, the crossing law and the anchor report all
   *  reckon from here (see tileGroundCenterScreen). */
  const tenderTileGroundCenter = (tileId: number) => {
    const t = tenderTilesRef.current.find(t => t.id === tileId);
    return t ? tileGroundCenterScreen(t, tenderPanRef.current, tenderZoomRef.current) : null;
  };
  /** Publish the body's fractional axial place for the 3D
   *  figure — ground-plane pos through the map's own inverse,
   *  so the figure and the stride can never disagree. */
  const publishTenderBody = (walking: boolean, jh = 0) => {
    const pos = tenderPosRef.current;
    if (!pos) { tenderBodyRef.current = null; return; }
    const a = screenToAxial(pos.x, pos.y, tenderPanRef.current, tenderZoomRef.current);
    tenderBodyRef.current = { q: a.q, r: a.r, walking, dir: tenderFacingRef.current, jh };
  };

  // ── THE TRAVERSAL LAW, the client's half (Nigel, 2026-10-19) ──
  // The same judgements the server makes on the anchor report,
  // kept here so the figure never presses its face into a closed
  // crossing: a rise of two trays wants a leap; a FLOATING ISLE
  // wants the leap at its height. (Edge Works' walls and wards
  // once barred crossings here too; the system is removed whole
  // — Nigel, 2026-10-27. The construction's walls bar the stride
  // through the figure collision below, not through this law.)
  const hexDistOf = (a: { q: number; r: number }, b: { q: number; r: number }) =>
    (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
  const crossingBlocked = (a: TerritoryTile, b: TerritoryTile, now: number): boolean => {
    const eng = tenderJumpRef.current;
    // THE ROAD RULE, client half (2026-12-15, Nigel could not
    // move): cursed ground is entered under the warding or
    // not at all, and stage-1 stone cannot hold him — the
    // server's setTenderTile law, judged here BEFORE the step.
    // Without this the body walked in, the report was refused
    // in silence, and the next read snapped him back to his
    // old hex centre: rubber-band, read as "cannot move".
    if ((b as any).buildStage === 1) return true;
    // Cursed ground does NOT refuse his step (Nigel,
    // 2026-12-17): he walks out there as long as he can
    // survive — the curse withers him and the dark bites,
    // the Warding shelters but no longer permits.
    if (tileFloats(b)) return !jumpApex(eng, now);
    if (hexDistOf(a, b) === 1) {
      if (((b.height ?? 1) - (a.height ?? 1)) >= 2 && !jumpAirborne(eng, now)) return true;
    }
    return false;
  };
  const crossingNeedsAir = (a: TerritoryTile, b: TerritoryTile): boolean => {
    if (tileFloats(b)) return true;
    if (hexDistOf(a, b) === 1) {
      if (((b.height ?? 1) - (a.height ?? 1)) >= 2) return true;
    }
    return false;
  };
  /** The hex under a GROUND point, for the stride's judgement:
   *  the ground does the choosing — nearest lattice centre,
   *  never the drawn centre, whose tray/float lift once put
   *  the judgement three cursed rows north of Nigel's bastion
   *  stand (2026-12-15). Layers stacked on the winning hex
   *  share its ground centre, so the tie goes to the TOPMOST
   *  grounded layer (highest z, then tallest): the clean tile
   *  he sees and stands on, never a cursed or still-building
   *  tile buried beneath it. The isle above the winning hex
   *  is taken at a leap's height — the highest isle there —
   *  or kept, while he stands on it (an isle holds its
   *  Tender until he walks off its air). */
  const tileUnderPoint = (x: number, y: number, now: number): TerritoryTile | null => {
    let best: TerritoryTile | null = null;
    let bestD = Infinity;
    for (const t of tenderTilesRef.current) {
      if (tileFloats(t)) continue;
      const c = tileGroundCenterScreen(t, tenderPanRef.current, tenderZoomRef.current);
      const d = Math.hypot(c.cx - x, c.cy - y);
      if (d < bestD - 0.001 ||
          (Math.abs(d - bestD) <= 0.001 && best &&
           ((t.z ?? 0) > (best.z ?? 0) ||
            ((t.z ?? 0) === (best.z ?? 0) && (t.height ?? 0) > (best.height ?? 0))))) {
        bestD = d; best = t;
      }
    }
    if (!best) return null;
    const cur = tenderTilesRef.current.find(t => t.id === tenderAnchorRef.current);
    if (cur && tileFloats(cur) && cur.q === best.q && cur.r === best.r) return cur;
    if (jumpApex(tenderJumpRef.current, now)) {
      let isle: TerritoryTile | null = null;
      for (const t of tenderTilesRef.current) {
        if (tileFloats(t) && t.q === best.q && t.r === best.r &&
            (!isle || (t.z ?? 0) > (isle.z ?? 0))) isle = t;
      }
      if (isle) return isle;
    }
    return best;
  };

  /** The figure's drawn point for a ground-plane body: the
   *  body point lifted by the face of the tile under him, so
   *  he stands on the tile he is judged to stand on. */
  const tenderFigPoint = (pos: { x: number; y: number }, now: number) => {
    const under = tileUnderPoint(pos.x, pos.y, now);
    return { x: pos.x, y: pos.y - (under ? tileLiftPx(under, tenderZoomRef.current) : 0) };
  };

  /** Leap: the Ground's engine, on the map's own body. */
  const pressTenderJump = () => {
    const stand = tenderStandRef.current;
    if (!stand) return;
    jumpPress(tenderJumpRef.current, stand.classKey, Date.now());
  };

  /** Report the hex under the figure's feet — the anchor follows
   *  the body. Fire-and-forget: the server's word returns on the
   *  next read, and the debounced refresh lets the musters his
   *  followers owe him visibly set out. Crossings the traversal
   *  law guards are reported with the airborne word, and only
   *  while the leap is truly off the ground. */
  const reportTenderAnchor = () => {
    const pos = tenderPosRef.current;
    if (!pos || !tenderStandRef.current || tenderTilesRef.current.length === 0) return;
    const now = Date.now();
    const best = tileUnderPoint(pos.x, pos.y, now);
    if (!best) return;
    if (best.id === tenderAnchorRef.current) {
      // Same tile, new fractional place: report it (throttled)
      // so purify-under-him cleanses the columns under his
      // body, not the tile centre (Nigel, 2026-12-17).
      if (now - tenderReportRef.current < 1000) return;
      const a = screenToAxial(pos.x, pos.y, tenderPanRef.current, tenderZoomRef.current);
      tenderReportRef.current = now;
      const seq2 = ++tenderReportSeqRef.current;
      void api.setTenderTile({ tileId: best.id, seq: seq2, posQ: a.q, posR: a.r }).catch(() => {});
      return;
    }
    // The reach is the lattice's own nearest-neighbour spacing: a
    // body between its land's hexes belongs to the nearest one, and
    // a body past the land's edge keeps its last true stand.
    const c = tileGroundCenterScreen(best, tenderPanRef.current, tenderZoomRef.current);
    const bestD = Math.hypot(c.cx - pos.x, c.cy - pos.y);
    const size = HEX_BASE_SIZE * tenderZoomRef.current;
    const e = isoOffset(1, 0, size);
    const se = isoOffset(0, 1, size);
    const spacing = Math.min(
      Math.hypot(e.px, e.py), Math.hypot(se.px, se.py),
      Math.hypot(e.px - se.px, e.py - se.py),
    );
    if (bestD > spacing) return;
    const cur = tenderTilesRef.current.find(t => t.id === tenderAnchorRef.current);
    const airborne = !!(cur && crossingNeedsAir(cur, best) && jumpAirborne(tenderJumpRef.current, now));
    tenderAnchorRef.current = best.id;
    tenderReportRef.current = Date.now();
    // The report carries the rising sequence, and the tile
    // joins this client's remembered reports — the two halves
    // of the sequenced anchor (2026-12-03): the server
    // ignores a report that arrives stale, and the stand
    // effect never lets an echo of these reports drag the
    // body back.
    const seq = ++tenderReportSeqRef.current;
    const reported = tenderReportedTilesRef.current;
    if (reported[reported.length - 1] !== best.id) {
      reported.push(best.id);
      if (reported.length > 64) reported.splice(0, reported.length - 64);
    }
    void api.setTenderTile({ tileId: best.id, seq, posQ: screenToAxial(pos.x, pos.y, tenderPanRef.current, tenderZoomRef.current).q, posR: screenToAxial(pos.x, pos.y, tenderPanRef.current, tenderZoomRef.current).r, ...(airborne ? { airborne: true } : {}) }).catch((err) => {
      // A refused report is spoken, never silent (2026-12-15):
      // the anchor returns to the server's stand so the next
      // read does not drag the body back without a word.
      const stand = tenderStandRef.current;
      if (stand) tenderAnchorRef.current = stand.tileId;
      if (Date.now() - strideRefusalAtRef.current > 4000) {
        strideRefusalAtRef.current = Date.now();
        showHexNotice(err instanceof Error ? err.message : "That ground will not hold you.", true);
      }
    });
    if (tenderRefreshTimerRef.current) clearTimeout(tenderRefreshTimerRef.current);
    tenderRefreshTimerRef.current = setTimeout(() => { void refreshTerritory(); }, 800);
  };

  // Spawn / re-anchor: when the server's stand first appears
  // the figure takes its tile. After that, a read NEVER drags
  // the body back over ground this client itself reported
  // (2026-12-03 — the snap Nigel felt): an echo of this
  // client's own reporting, older than the body's present
  // anchor, is ignored while the body walks, and reconciled
  // only once the body stands still (the one case it can be
  // the server's true word is a report of ours that never
  // landed). A stand tile this client NEVER reported is
  // another writer's doing — the bastion wake, the spawn,
  // a room stand — and the body lands on it at once, glide
  // or no glide, its tap-road forgotten.
  useEffect(() => {
    if (!tenderStand) {
      tenderPosRef.current = null;
      tenderAnchorRef.current = null;
      tenderTargetRef.current = null;
      tenderKeysRef.current.clear();
      setTenderFig(null);
      return;
    }
    // The server's accepted sequence seeds the report
    // counter upward, here as on the snapshot road.
    if (typeof tenderStand.anchorSeq === "number" && tenderStand.anchorSeq > tenderReportSeqRef.current) {
      tenderReportSeqRef.current = tenderStand.anchorSeq;
    }
    if (tenderPosRef.current === null) {
      const c = tenderTileCenter(tenderStand.tileId);
      const g = tenderTileGroundCenter(tenderStand.tileId);
      if (c && g) {
        // The body stands on the ground centre; the figure
        // is drawn at the tile face's lifted centre.
        tenderPosRef.current = { x: g.cx, y: g.cy };
        tenderAnchorRef.current = tenderStand.tileId;
        setTenderFig({ x: c.cx, y: c.cy, dir: tenderFacingRef.current, walking: false, step: 0 });
      publishTenderBody(false);
        publishTenderBody(false);
      }
      return;
    }
    if (tenderStand.tileId === tenderAnchorRef.current) return;
    const midGlide = tenderKeysRef.current.size > 0 || tenderTargetRef.current !== null ||
      tenderStrideVecRef.current !== null || tenderWasMovingRef.current;
    const ownReport = tenderReportedTilesRef.current.includes(tenderStand.tileId);
    if (ownReport && midGlide) return;
    if (!ownReport) tenderTargetRef.current = null;
    const c = tenderTileCenter(tenderStand.tileId);
    const g = tenderTileGroundCenter(tenderStand.tileId);
    if (c && g) {
      tenderPosRef.current = { x: g.cx, y: g.cy };
      tenderAnchorRef.current = tenderStand.tileId;
      setTenderFig({ x: c.cx, y: c.cy, dir: tenderFacingRef.current, walking: false, step: 0 });
      publishTenderBody(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenderStand]);

  // The wheel's Attune branch spends from the pools (and
  // the building faces read them): keep their counts fresh
  // whenever the Tender's stand changes (and after every
  // spend, in handleAttuneTap).
  useEffect(() => {
    if (tenderStand) void fetchBuildPools();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenderStand?.tileId]);

  // Camera moves are the reader's, not the body's (2026-12-03):
  // on pan or zoom the body's ground place — and its tap-road's
  // mark — is carried through the change by the map's own
  // inverse (screen → fractional axial → screen), so the figure
  // keeps its ground and a road in flight keeps its mark. The
  // camera never re-anchors the body to the server's hex and
  // never kills a tap target. (The old law snapped the body to
  // its anchor hex and forgot the road on every camera move.)
  const tenderCamKey = `${pan.x}|${pan.y}|${zoom}`;
  useEffect(() => {
    const prev = tenderCamPrevRef.current;
    tenderCamPrevRef.current = { pan: { x: pan.x, y: pan.y }, zoom };
    if (!prev) return;
    if (prev.pan.x === pan.x && prev.pan.y === pan.y && prev.zoom === zoom) return;
    const remap = (p: { x: number; y: number }) => {
      const a = screenToAxial(p.x, p.y, prev.pan, prev.zoom);
      const o = isoOffset(a.q, a.r, HEX_BASE_SIZE * zoom);
      return { x: 250 + o.px + pan.x, y: 170 + o.py + pan.y };
    };
    if (tenderPosRef.current) tenderPosRef.current = remap(tenderPosRef.current);
    if (tenderTargetRef.current) tenderTargetRef.current = remap(tenderTargetRef.current);
    const pos = tenderPosRef.current;
    if (pos) {
      const fig = tenderFigPoint(pos, Date.now());
      setTenderFig(f => (f ? { ...f, x: fig.x, y: fig.y } : f));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenderCamKey]);

  // WASD BY DEFAULT ON GAME OPEN (Nigel, 2026-12-14): the
  // map takes keyboard focus as it stands, no click first —
  // unless a text field already holds it, whose typing is
  // never stolen. The 3D seat's host does the same.
  const territoryMapRef = useRef<HTMLDivElement | null>(null);
  // THE WHEEL ZOOMS THE FLAT MAP (Nigel, 2026-12-18: "the
  // mouse wheel is no longer zooming in and out on 2d and
  // the ui has shrunk"). The flat face never wired the
  // wheel at all — only the compass buttons moved zoom —
  // so the wheel fell through to the browser: plain wheel
  // scrolled the page and Ctrl-wheel zoomed the whole
  // browser, shrinking every UI piece with it. Now the
  // wheel is the map's, non-passive so preventDefault
  // truly holds (React's onWheel is passive at the root
  // and cannot), zooming to the pointer as the 3D camera
  // does: the ground under the cursor stays under it.
  // Compass bounds stand (0.3..3). The UI shrank in 3D
  // too (Nigel, same day): the voxel host held its own
  // wheel, but Ctrl-wheel over the seat's furniture —
  // header, palette strip, buttons — still reached the
  // browser and zoomed the whole page, both faces at
  // once, since browser zoom is the origin's, not the
  // face's. So a document guard stands on both faces:
  // Ctrl/Meta-wheel NEVER zooms the browser here; it
  // zooms the land instead (flat map directly, 3D by
  // handing the wheel to the voxel host), wherever the
  // cursor stands. Safari's pinch gesture likewise.
  useEffect(() => {
    const el = territoryMapRef.current;
    const zoomFlat = (e: WheelEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable]")) return;
      e.preventDefault();
      const p = svgPoint(e.clientX, e.clientY);
      if (!p) return;
      const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      if (!delta) return;
      const factor = Math.max(0.8, Math.min(1.25, Math.exp(-delta * 0.0012)));
      const z0 = tenderZoomRef.current, pan0 = tenderPanRef.current;
      const z1 = Math.max(0.3, Math.min(3, z0 * factor));
      if (z1 === z0) return;
      const k = z1 / z0;
      const pan1 = {
        x: p.x - 250 - k * (p.x - 250 - pan0.x),
        y: p.y - 170 - k * (p.y - 170 - pan0.y),
      };
      tenderZoomRef.current = z1;
      tenderPanRef.current = pan1;
      setZoom(z1);
      setPan(pan1);
      (window as unknown as Record<string, unknown>).__awoken2dZoom = { zoom: z1, pan: pan1, at: Date.now() };
    };
    const onMapWheel = (e: WheelEvent) => { if (!face3d) zoomFlat(e); };
    const onDocWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey)) return;
      if ((e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable]")) return;
      e.preventDefault();
      if (!face3d) { zoomFlat(e); return; }
      // 3D: hand the wheel to the voxel host, pointer
      // clamped inside its ground, so its own zoom-to-
      // pointer law answers instead of the browser's.
      const host = document.querySelector(".voxel-land-3d") as HTMLElement | null;
      if (!host || (e.target as HTMLElement)?.closest?.(".voxel-land-3d")) return;
      const r = host.getBoundingClientRect();
      host.dispatchEvent(new WheelEvent("wheel", {
        deltaY: e.deltaY, deltaMode: e.deltaMode, bubbles: true, cancelable: true,
        clientX: Math.max(r.left + 1, Math.min(r.right - 1, e.clientX)),
        clientY: Math.max(r.top + 1, Math.min(r.bottom - 1, e.clientY)),
      }));
    };
    const onGesture = (e: Event) => e.preventDefault();
    el?.addEventListener("wheel", onMapWheel, { passive: false });
    document.addEventListener("wheel", onDocWheel, { passive: false });
    document.addEventListener("gesturestart", onGesture);
    return () => {
      el?.removeEventListener("wheel", onMapWheel);
      document.removeEventListener("wheel", onDocWheel);
      document.removeEventListener("gesturestart", onGesture);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face3d]);
  // Re-asked when the land and the Tender stand (2026-12-15,
  // Nigel: WASD did nothing on his home map): the mount ask
  // alone lost to the login/gate/gift-code field that held
  // focus while the map opened — typing there was protected
  // and WASD stayed dead until a map click. A text field
  // OUTSIDE the map (the door he came through) yields when
  // the Tender stands; a field inside the map keeps typing.
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    const typing = !!active && (active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" || active.tagName === "SELECT" ||
      active.isContentEditable);
    const typingInMap = typing && !!territoryMapRef.current?.contains(active);
    if (!typingInMap) {
      try { window.focus(); } catch { /* the map focus below is the road */ }
      territoryMapRef.current?.focus({ preventScroll: true });
    }
  }, [territoryLoaded, tenderStand?.tileId]);

  // Keys: WASD and the arrows walk the body. Text fields keep
  // their keys, and so do the armed orders flows — the body
  // answers only on open ground, only when it stands on the
  // map at all. A readied working is not an orders flow: the
  // body answers with a working in the hand (Twelve #6).
  useEffect(() => {
    const MOVE_KEYS = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"]);
    const isTextTarget = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return false;
      return t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
    };
    const down = (e: KeyboardEvent) => {
      // SPACE LEAPS (Nigel, 2026-10-19): the jump is the body's
      // own verb — it answers even mid-glide, and the Runewright
      // answers it again off his rune.
      if (e.key === " " || e.code === "Space") {
        if (isTextTarget(e) || tenderInputBlockedRef.current || !tenderStandRef.current) return;
        e.preventDefault();
        // Held, not just pressed: the Witch's hover reads the
        // holding of Space (the Ground's spaceDown), where the
        // leap itself reads only the first touch.
        spaceHeldRef.current = true;
        if (!e.repeat) pressTenderJump();
        return;
      }
      // Physical codes too (2026-12-15): an iPad hardware
      // keyboard / shifted layout may report a key name the
      // WASD letters never match; the code is the key itself.
      const CODE_KEYS: Record<string, string> = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d" };
      const k = CODE_KEYS[e.code] ?? e.key.toLowerCase();
      if (!MOVE_KEYS.has(k)) return;
      // In the 3D seat WASD walks the Tender and the arrows
      // move the view (Nigel, 2026-12-11) — the voxel face
      // keeps that hand and speaks the direction through
      // tenderStrideVecRef, so the one key never walks twice.
      if (face3dRef.current) return;
      if (isTextTarget(e) || tenderInputBlockedRef.current || !tenderStandRef.current) return;
      e.preventDefault();
      tenderKeysRef.current.add(k);
      tenderTargetRef.current = null; // the hand outranks the tap
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === " " || e.code === "Space") spaceHeldRef.current = false;
      const CODE_KEYS: Record<string, string> = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d" };
      tenderKeysRef.current.delete(CODE_KEYS[e.code] ?? e.key.toLowerCase());
    };
    const blur = () => { spaceHeldRef.current = false; tenderKeysRef.current.clear(); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // Escape puts the wheel and the controller away — and
  // unloads a readied cast run with them (Nigel, 2026-10-20:
  // a run ends when the player sets it down; Esc is one of
  // the standing unloads, as at the Table).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setTenderRadial(null); setTenderCtl(false); setOrdersWheel(null); setPendingMarch(null); endMapCastRunRef.current();
        if (summonCompanyRef.current) { const n = summonCompanyRef.current.name; summonCompanyRef.current = null; setSummonCompanyFor(null);
          (window as unknown as Record<string, unknown>).__summonCompanyArmed = null; showHexNoticeRef.current?.(`The summoning of ${n} is put down.`); } }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The belt under the number keys (the Ground's casting by
  // number): 1–6 run the locked slots' own acts, reached
  // through this ref, refreshed every render.
  const hotbarActRef = useRef<(i: number) => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const digit = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"].indexOf(e.code);
      if (digit >= 0) hotbarActRef.current(digit);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** The locator, by name: the camera swings to the Tender
   *  and the gold pulse breathes over him — the compass
   *  button's own act, shared with the wheel and the belt. */
  const findMyTender = () => {
    if (!tenderStandRef.current) return;
    const c = tenderTileCenter(tenderAnchorRef.current ?? tenderStandRef.current.tileId);
    if (c) { setPan(p => ({ x: p.x + (250 - c.cx), y: p.y + (170 - c.cy) })); setFindPulseAt(Date.now()); }
  };

  // THE CONTROLLER'S PAD: a thumb's held direction, spoken
  // into the stride engine's own held-keys — the same road
  // the WASD hand walks, so the body cannot tell the two
  // apart. Eight ways, snapped like the lattice's compass.
  const padApply = (keys: string[]) => {
    for (const k of padKeysRef.current) tenderKeysRef.current.delete(k);
    padKeysRef.current = [];
    if (keys.length === 0) return;
    if (tenderInputBlockedRef.current || !tenderStandRef.current) return;
    for (const k of keys) { tenderKeysRef.current.add(k); padKeysRef.current.push(k); }
    tenderTargetRef.current = null; // the hand outranks the tap
  };
  const padClear = () => { padApply([]); setPadKnob({ x: 0, y: 0 }); };
  const onPadVec = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2), dy = e.clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < 10) { padApply([]); setPadKnob({ x: 0, y: 0 }); return; }
    const a = Math.atan2(dy, dx);
    const DIRS: string[][] = [["d"], ["d", "s"], ["s"], ["s", "a"], ["a"], ["a", "w"], ["w"], ["w", "d"]];
    padApply(DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]);
    setPadKnob({ x: Math.cos(a) * 26, y: Math.sin(a) * 26 });
  };
  const joyClear = () => {
    tenderJoystickRef.current = null;
    if (!face3dRef.current) tenderStrideVecRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
  };
  const onJoyVec = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (tenderInputBlockedRef.current || !tenderStandRef.current) { joyClear(); return; }
    const rect = e.currentTarget.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const d = Math.hypot(dx, dy), max = rect.width / 2 - 8;
    if (d < 9) { tenderJoystickRef.current = null; if (!face3dRef.current) tenderStrideVecRef.current = null; setJoyKnob({ x: 0, y: 0 }); return; }
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    setJoyKnob({ x: dx, y: dy });
    tenderJoystickRef.current = { x: dx / max, y: dy / max };
    // Flat face: the stick walks as drawn, through the same
    // stride vector the 3D seat writes. In 3D VoxelLand3D
    // converts camera-relative, so leave its vector to it.
    if (!face3dRef.current) tenderStrideVecRef.current = { x: dx, y: dy };
    tenderTargetRef.current = null;
  };

  /** Wield on the homeland: the arsenal's own server law,
   *  then the land is re-read so the new weapon rides at
   *  his shoulder. */
  const wieldOnHomeland = async (wk: WeaponKey) => {
    try {
      await api.wieldWeapon({ weaponKey: wk });
      await refreshTerritory();
      showHexNotice(`${WEAPONS[wk].name} rides in your hand now.`);
    } catch (err) {
      showHexNotice(err instanceof Error ? err.message : "The wielding was refused.");
    }
  };

  /** THE SUMMON CAST (Nigel, 2026-10-22 — the summoning
   *  fix): the wheel's pick IS the cast. No tile is named —
   *  the server chooses the landing at the Tender's side and
   *  answers with the whole reckoning; a falter spends the
   *  price and stands nothing, and the branch — read fresh
   *  with the field — is ready to pick again at once. */
  const castSummon = async (entry: { awakenedId: number; name: string }) => {
    // The Tender's gesture begins with the order itself —
    // the Proving Ground's cast() at the tap, the Table's
    // beginCast law: he casts, and THEN the reckoning lands.
    tenderCastDirRef.current = tenderFig?.dir ?? "S";
    setTenderCastAt(Date.now());
    try {
      const r = await api.summonAwoken({ awakenedId: entry.awakenedId });
      // A landed cast leaves its reckoning for the placements
      // effect, which plays the Ground's summon sequence the
      // moment the figure stands (see the block at marchNow).
      if (r.summoned) pendingSummonRef.current = { awakenedId: entry.awakenedId, name: r.name, at: Date.now() };
      await refreshEnergy();
      await refreshTerritory();
      if (r.summoned) {
        showHexNotice(`${r.name} answers — the call lands (rolled ${r.roll} against DC ${r.dc}, ✦${r.cost} spent) and stands at your side.`);
      } else {
        showHexNotice(`${r.name} — the call falters (rolled ${r.roll} against DC ${r.dc}): the price (✦${r.cost}) is spent, and nothing stands.${r.refunded ? ` The Witch's mercy returns ✦${r.refunded} of the spent energy.` : ""} Pick again to call once more.`);
      }
    } catch (err) {
      showHexNotice(err instanceof Error ? err.message : "The summoning was refused.");
    }
  };

  /** THE DECK WINDOW'S TAP IS THE SUMMON CAST (Nigel,
   *  2026-10-24 — the gate moved to the following): the
   *  wheel's deck window names a deck Awoken outside the
   *  party, and its tap casts the summon itself, exactly as
   *  a company entry's tap does — the server lands it at the
   *  Tender's side as a follower and enrols it in the party
   *  in the same act. (Until tonight the tap called the
   *  R6 reinforcement door — a join first, capped by the
   *  party, and only then a summon: the two-step was the
   *  gate Nigel struck.) */
  const castDeckSummon = async (entry: { awakenedId: number; name: string }) => {
    await castSummon(entry);
    await partyQ.refetch();
  };

  /** Follow, toggled from the wheel or the belt: the one
   *  server order, then the marching read refreshes. */
  const toggleFollow = async (placementId: number, follow: boolean) => {
    try {
      await api.setPlacementFollow({ placementId, follow });
      await refreshMarching();
    } catch (err) {
      showHexNotice(err instanceof Error ? err.message : "The order was refused.");
    }
  };

  // THE RESTORED WHEEL'S ENTRIES for the homeland: the
  // Ground's six branches fed this ground's real doors — the
  // book's pages readying into the hand's cast mode, the real
  // wield, Find me, the Follow orders, the company read.
  // Every act is the act its row on the old branch card
  // already ran; only the FORM is the Ground's.
  const buildWheelEntries = (): WheelEntry[] => {
    if (wheelTab === "weapon") {
      const wielded = (tenderStand?.weaponKey ?? null) as WeaponKey | null;
      return WEAPON_ORDER.map(wk => ({
        key: `wp-${wk}`, img: weaponImg(wk), label: WEAPONS[wk].name,
        summoned: wielded === wk, pinKey: `wp-${wk}`,
        act: () => { void wieldOnHomeland(wk); },
      }));
    }
    if (wheelTab === "ability") {
      const out: WheelEntry[] = [
        { key: "nav-weapon", sigil: "weapon", label: "Weapon", nav: "weapon" as WheelTabId },
        { key: "nav-attune", sigil: "ability", label: "Attune", nav: "attune" as WheelTabId },
        { key: "tender-terraform", emoji: "⛏", label: "Terraform", lit: tenderTerraformArmed,
          act: () => {
            if (tenderTerraformArmed) { setTenderTerraformArmed(false); showHexNotice("Terraform set down."); return; }
            endMapCastRun(); setAttuneElement(null); setTerraformMode(false);
            setTenderTerraformArmed(true);
            showHexNotice("Terraform — hold a point on your land: the nearest top bricks pull out and orbit it. Drag to carry them, release and they fall where you let go. No energy cost; more bricks as your level grows.");
          } },
        { key: "findme", emoji: "🧭", label: "Find me", pinKey: "findme", dragKey: "findme", act: () => findMyTender() },
      ];
      for (const p of placements.slice(0, 5)) {
        out.push({
          key: `follow-${p.id}`, emoji: "👣", label: p.name,
          summoned: !!p.follow, pinKey: `follow-${p.id}`, dragKey: `follow-${p.id}`, stayOpen: true,
          act: () => { void toggleFollow(p.id, !p.follow); },
        });
      }
      return out;
    }
    if (wheelTab === "awoken") {
      // THE SUMMON BRANCH (Nigel, 2026-10-22 — the summoning
      // fix): the branch lists the PARTY the server can call
      // (summonCompanyFor's reckoning, served with the field)
      // — name, the summon price in ✦, the summoner's power
      // when it stands above nothing, and the curse's −3 while
      // the Tender stands in it, every cast's shape shown
      // before the tap, as the Table's branch shows it. The
      // pick IS the cast: no target, no ground tap — the
      // Awokin stands at the Tender's side, or the call
      // falters and the price is spent. (This branch READ the
      // company until tonight; the reading is the Zodiac's
      // party tab's office now.)
      if (!summoning.company.length && !(summoning.reinforcements ?? []).length) {
        return [{
          key: "sum-none", sigil: "awo", label: "None callable", locked: true,
          act: () => showHexNotice("No one can be called — everyone in your deck already stands on the field, waits staged at the bastion, or is still re-coalescing from a fall."),
        } as WheelEntry];
      }
      const companyEntries = summoning.company.map(c => ({
        key: `sum-${c.awakenedId}`,
        img: c.imageUrl,
        emoji: "✦",
        label: `${c.name} · ✦${c.cost}${summoning.summonersPower > 0 ? ` · +${summoning.summonersPower} summoner's power` : ""}${summoning.standCursed ? " · −3 the curse presses" : ""}`,
        pinKey: `sum-${c.awakenedId}`,
        dragKey: `sum-${c.awakenedId}`,
        act: () => { void castSummon(c); },
      } as WheelEntry));
      // THE DECK WINDOW (Nigel, 2026-10-23 — Recovery R6,
      // presentation re-ruled 19:45: summoning stays in the
      // wheel, no pop-up, never the full deck visible;
      // the window re-ruled 2026-10-24: FIVE PAGES at most):
      // under the company, the branch shows ONE WINDOW of
      // the rest of the deck — five pages of six at most,
      // walked by the "More" entry below, and refilling as
      // casts slide the window over the deck (deckWindow.ts
      // holds the whole reckoning). THE TAP IS THE SUMMON CAST
      // (Nigel, 2026-10-24): a window entry casts exactly as
      // a company entry does — the server lands the Awoken
      // at the Tender's side as a follower and enrols it in
      // the party in the same act; no join step stands
      // before the cast any more. A deck entry's face is its
      // portrait and its name, nothing more — the outcome
      // words belong to the tap's answer, spoken by
      // castSummon in plain words.
      // THE TAP IS THE CAST, and it is tap-only: no drag
      // key and no pin key are set on it, no drag
      // reclassification and no pin badge
      // can eat it — the drag-to-hotbar for deck entries is
      // gone, by the ruling that the tap wins.
      const deckWin = deckWindow(summoning.reinforcements ?? [], deckPage);
      const reinfEntries = deckWin.entries.map(c => ({
        key: `reinf-${c.awakenedId}`,
        img: c.imageUrl,
        emoji: "🚶",
        label: c.name,
        tapOnly: true,
        act: () => { void castDeckSummon(c); },
      } as WheelEntry));
      // THE MORE STEP: inside the wheel, under the window —
      // it advances the window through the deck (wrapping at
      // the end) and keeps the wheel open.
      const moreEntries: WheelEntry[] = deckWin.hasMore ? [{
        key: "deck-more",
        emoji: "›",
        label: `More · ${deckWin.page + 1}/${deckWin.pageCount}`,
        stayOpen: true,
        act: () => { setDeckPage(p => nextDeckPage(p, deckWin.total)); },
      } as WheelEntry] : [];
      return [...companyEntries, ...reinfEntries, ...moreEntries];
    }
    if (wheelTab === "attune") {
      // ATTUNE IS AN ABILITY (Nigel, 2026-10-21): the five
      // elements stand on the branch, each showing what the
      // pools hold of it (the same reckoning the retired
      // centre card showed). Choosing one readies the
      // attuning and sets any readied working down — taps
      // on the land then lay points, one tap, one point,
      // within his reach (his hex and its ring, plus his
      // skill's bonus — the server measures it).
      const EL_MARK: Record<string, string> = { tide: "🌊", sky: "🌬️", stone: "🪨", root: "🌿", fire: "🔥" };
      return (["root", "tide", "sky", "stone", "fire"] as const).map(el => {
        const held = Math.floor(buildPools?.[el] ?? 0);
        return {
          key: `attune-${el}`, emoji: EL_MARK[el], label: `${el} · ${held}`,
          lit: attuneElement === el,
          act: () => {
            // The spell button again (Nigel, 2026-11-03):
            // choosing the attuning that already stands
            // readied sets it down, like every working.
            if (attuneElement === el) { endMapCastRun(); return; }
            if (held < 1) { showHexNotice(`Your ${el} pool is empty — attuning costs 1 point of the element, laid from the pool.`); return; }
            endMapCastRun();
            setAttuneElement(el);
            showHexNotice(`Attuning with ${el} — tap the ground beside you (your hex and its ring) to lay a point; each tap spends 1 ${el} point. Esc, or readying a working, sets it down.`);
          },
        } as WheelEntry;
      });
    }
    // The spell branches: the book's own pages of the kind.
    const kindSpells = (grim?.spells ?? []).filter(sp => sp.kind === wheelTab && sp.engine !== "none");
    if (!kindSpells.length) {
      return [{
        key: `none-${wheelTab}`, sigil: wheelTab, label: "None yet", locked: true,
        act: () => showHexNotice(wheelTab === "spell"
          ? "No spell-school pages stand in the book yet — the Witch's school wakes with its first page."
          : "The book holds no such pages yet."),
      }];
    }
    // THE WINDOW (Bind Them All, 2026-10-25): a branch
    // shows one window of six pages, walked by the More
    // step — the wheel's own ruled answer to a full branch
    // (the summon window, Recovery R6). The bare slice
    // that stood here before cut a kind's seventh page
    // off the wheel entirely: the Hold Rune and the Black
    // Gate, seated at the book's end, stood as the
    // seventh rune and the seventh ward and could not be
    // readied on this ground at all — the faces bound
    // tonight had no wheel to stand on. The window keeps
    // the branch's six-disc fan and lets every page of
    // the book be reached, as the deck window does.
    const spellPageCount = Math.max(1, Math.ceil(kindSpells.length / 6));
    const spellWnd = Math.min(spellPage, spellPageCount - 1);
    const entries = kindSpells.slice(spellWnd * 6, spellWnd * 6 + 6).map(sp => {
      // THE DOOR (ENTRANCE BUILD 1): the one working chosen at
      // the door stands unlocked from the start — exempt from
      // both locks below, by its own record.
      // SPELL POINTS (Nigel, 2026-11-03): behind the Lv 3
      // waking stands the unlock — a page readies only once
      // a spell point has woken it in the Grimoire; Heal's
      // page locks the same way (it never stood under the
      // Lv 3 law, and it stands under this one). The server
      // judges the same ledger at the cast; this face only
      // keeps the wheel honest.
      const spellPointLocked = sp.key !== grimGate.startingSpellKey && !grimGate.unlockedSpells.includes(sp.key);
      const levelLocked = sp.engine !== "heal" && !grimGate.wardRuneUnlocked && sp.key !== grimGate.startingSpellKey;
      const locked = spellPointLocked || levelLocked;
      return {
        key: `cast-${sp.key}`,
        img: grimGlyphImg(sp.key),
        emoji: "✦",
        label: `${sp.forms[castHueFor(sp)] ?? sp.name} · ✦${sp.cost}`,
        locked,
        lit: castSpellKey === sp.key && castMode,
        pinKey: `cast-${sp.key}`,
        dragKey: `cast-${sp.key}`,
        act: () => {
          // THE SPELL BUTTON AGAIN (Nigel, 2026-11-03): the
          // lit entry chosen again sets the working down —
          // the same toggle the hotbar slot has always run,
          // so the touch hand cancels from the wheel too.
          if (castSpellKey === sp.key && castMode) { endMapCastRun(); return; }
          setCastMode(true); setCastSpellKey(sp.key); setAttuneElement(null);
          showHexNotice(locked
            ? (spellPointLocked
              ? `${sp.name} is locked — spend a spell point in the Grimoire to wake its page.`
              : `${sp.name} wakes at Tender Lv 3 — the book will refuse it until then.`)
            : `${sp.name} readied — tap the land to cast it.`);
        },
      } as WheelEntry;
    });
    if (spellPageCount > 1) {
      entries.push({
        key: `spells-more-${wheelTab}`,
        emoji: "›",
        label: `More · ${spellWnd + 1}/${spellPageCount}`,
        stayOpen: true,
        act: () => { setSpellPage(p => (Math.min(p, spellPageCount - 1) + 1) % spellPageCount); },
      } as WheelEntry);
    }
    return entries;
  };
  // ── THE ORDERS WHEELS' ENTRIES (Nigel, 2026-10-22 — the
  // marching-orders spec): one Awokin's wheel carries its
  // whole office — March (or Halt, while it marches), its
  // stances on the standing stance verbs, its taught works
  // while it stands in Binding (the arming door the star
  // chart's constellation carried, kept whole), Follow as
  // an ORDER (the pick sets it following; it never toggles
  // off from here), its patrol road, and its party door.
  // The company's wheel carries March · Attack · Defend ·
  // Follow for the whole selection. Picking March arms the
  // order; the next tap on the land — or a dragged
  // line under the button law — obeys at once.
  // BEGIN AN ABILITY'S CAST, from its row in the ability
  // tab. Each ability's hook lives here, answering to the
  // registry's key — a new ability adds its entry to the
  // registry (client/src/abilities.ts) and its hook here,
  // and no wheel surgery. BUILDING's hook is the Stone
  // Cast's standing flow, kept whole: this Awoken leads,
  // the pieces menu seats in build mode, and every cast
  // begun names the lead — the server judges the cast at
  // its own door, by the registry's twin table.
  const beginAbility = (key: string, leadId: number) => {
    const lead = placements.find(p => p.awakenedId === leadId);
    if (!lead) return;
    if (key === "cut") {
      // CUT (Nigel, 2026-12-05, Amendment 2; the shaping flow
      // of Amendment 15): the order arms like the Shrub's —
      // the next tap on the land names the raised stack to
      // sever, and the cut HAPPENS at the tap: no confirmation
      // anywhere. The server judges the power-and-aspect gate
      // and the reach at its own door, in plain words.
      setAbilityLeadId(null);
      setCutFor(leadId);
      setSelectedAwoken(leadId);
      showHexNotice(`Cut — tap the raised stack ${lead.name} should sever: the stack it stands on, or the one beside it. Its peak lifts and is held aloft on your energy.`);
      return;
    }
    if (key === "the-shrub") {
      // THE SHRUB (Nigel, 2026-11-10): the order arms like
      // the island's — the next tap on the land is the
      // ground the Shrub should rise on, and the server
      // judges the gate and the two-tile reach at its door.
      setAbilityLeadId(null);
      setShrubFor(leadId);
      setSelectedAwoken(leadId);
      showHexNotice(`The Shrub — tap the ground ${lead.name} should raise it on, within two tiles of where it stands.`);
      return;
    }
    if (key === "grass") {
      // THE GRASS PASSIVE (Nigel, 2026-11-10): there is no
      // cast to begin — the grass grows by standing, reckoned
      // on the server for exactly the spans stood. The row's
      // tap only speaks that standing truth in plain words,
      // so the door is never a dead button.
      showHexNotice(`Grass — ${lead.name} tends the ground it stands on: grass springs up there as it stands, and every ten sprigs lend that ground +1 health. The tufts stand until damage breaks them all at once.`);
      return;
    }
    if (key === "island-march") {
      // MARCHING ISLANDS (Nigel, 2026-11-09): begun, the
      // order arms like a march — the next tap on the land
      // is the island's destination, quoted in the march bar
      // (road, pace, price) before it is given.
      setAbilityLeadId(null);
      setIslandQuote(null);
      setMoonShroomFor(null);
      setRuneFor(null);
      setShrubFor(null);
      setIslandMarchFor(leadId);
      setSelectedAwoken(leadId);
      showHexNotice(`Island March — tap the land ${lead.name} should drift to. Its road will be traced, and its pace and price spoken, before you confirm.`);
      return;
    }
    if (key === "moon-shroom") {
      // THE MOON SHROOM (Nigel, 2026-11-10): begun, the
      // order arms like the island's — the next tap on the
      // land names the ground the shroom sprouts on, and the
      // channel begins at once (no quote, no confirm: the
      // channel is the cast, and ending it is the wheel's
      // own "End channel").
      setAbilityLeadId(null);
      setIslandQuote(null);
      setIslandMarchFor(null);
      setMoonShroomFor(leadId);
      setSelectedAwoken(leadId);
      showHexNotice(`Moon Shroom — tap the ground where ${lead.name} should raise one. The channel runs at ✦3 a second while you are here; the growth stands, and adds up, channel after channel.`);
      return;
    }
    if (key === "the-rune") {
      // THE RUNE (Nigel, 2026-11-10): begun, the order arms
      // like the island's — the next tap on the land names
      // the Rune's ground, and the channel begins at once
      // (no quote, no confirm: the channel is the cast, and
      // ending it is the wheel's own "End channel"). The
      // price is spoken here, before the tap: a raising
      // costs 400 Shadow Matter, paid as it begins.
      setAbilityLeadId(null);
      setIslandQuote(null);
      setIslandMarchFor(null);
      setRuneFor(leadId);
      setSelectedAwoken(leadId);
      showHexNotice(`The Rune — tap the ground where ${lead.name} should raise one. A raising costs 400 Shadow Matter, paid as it begins; then the channel runs at ✦3 a second while you are here — four hours of channel in all — and the rising stands, and adds up, channel after channel. Tap a Rune already rising to join its channel instead; joining costs nothing more.`);
      return;
    }
    if (key === "building") {
      setAbilityActiveKey("building");
      setStrikeStrikerId(leadId);
      setStrikeArmed(false);
      setBuildGhost(null);
      setBuildMode(true);
      setBuildNote(`Building — ${lead.name} leads the cast, and every fielded Awoken with 2 Rock or more builds beside them. Choose a piece, then tap the land: the piece RISES from the ground — it does not appear. Walls and doors rise on a floor's edge.`);
    }
    if (key === "brick") {
      // BRICK (Nigel, 2026-10-27 / 2026-11-10 / 2026-11-13):
      // begun, the raise starts at the server's door — the
      // bricks then rise one by one above the Awoken on the
      // settle's clock, and the ability's bar below speaks
      // the stand as it fills. The loose is not armed here:
      // a tap on an enemy looses raised bricks whenever any
      // stand in range holds them, ability begun or not —
      // the bricks are the Awoken's default answer, in the
      // hand and in the battle alike.
      setAbilityActiveKey("brick");
      setAbilityLeadId(leadId);
      void (async () => {
        try {
          const r = await api.raiseBricks({ awakenedId: leadId });
          setBrickStands(prev => [...prev.filter(s => s.awakenedId !== leadId), r.brick]);
        } catch (err) {
          showHexNotice(err instanceof Error ? err.message : "The bricks would not rise.");
        }
      })();
    }
  };

  /** MARCHING ISLANDS at the wheel (Nigel, 2026-11-09): the
   *  registry's Island March counts toward the Abilities
   *  door only for an Awokin the gate itself names — level
   *  above 3, any Air in its parts, standing on floating
   *  land. The server judges the same gate at its own door;
   *  this only keeps the door from opening on an order the
   *  land would refuse, as the abilities-door law asks. */
  const islandGateOpen = (p: FieldPlacement): boolean => {
    const t = tiles.find(x => x.id === p.tileId);
    return (p.level ?? 1) > 3 && !!t && tileFloats(t) && !t.cursed && (elementSumsOfPlacement(p).sky ?? 0) >= 1;
  };
  /** CUT at the wheel (Nigel, 2026-12-06): the registry's Cut
   *  asks no element sum — its gate is the Awokin's POWER and
   *  its ASPECT's level, served on the placement. The door is
   *  offered only to an Awokin standing at the gate, exactly
   *  as Island March's door is; the figures here mirror the
   *  server's CUT_MIN_POWER / CUT_MIN_ASPECT, and the server
   *  judges again at its own door regardless, in plain words.
   *  (Keeper-set figures, awaiting Nigel's ruling — the
   *  server's constants are the ones that judge.) */
  const CUT_MIN_POWER_AT_WHEEL = 10;
  const CUT_MIN_ASPECT_AT_WHEEL = 3;
  const cutGateOpen = (p: FieldPlacement): boolean =>
    (p.power ?? 0) >= CUT_MIN_POWER_AT_WHEEL && (p.aspectLevel ?? 0) >= CUT_MIN_ASPECT_AT_WHEEL;
  const qualifiedForWheel = (p: FieldPlacement) =>
    qualifiedAbilities(elementSumsOfPlacement(p)).filter(def =>
      (def.key !== "island-march" || islandGateOpen(p)) && (def.key !== "cut" || cutGateOpen(p)));

  const buildOrdersEntries = (ids: number[]): WheelEntry[] => {
    if (ids.length > 1) {
      return [
        { key: "ord-march", sigil: "manifest", label: "March", act: () => { setPendingMarch({ ids: [...ids] }); showHexNotice("March — tap the ground the company should muster on, or drag a line for them to stand along."); } },
        { key: "ord-defend", sigil: "swordshield", label: "Defend", act: () => { void (async () => { for (const id of ids) await handleSetStance(id, "defense"); showHexNotice("The company takes the Defend stance."); })(); } },
        { key: "ord-follow", sigil: "awo", label: "Follow", act: () => { void (async () => { for (const id of ids) { const p = placements.find(x => x.awakenedId === id); if (p) await toggleFollow(p.id, true); } showHexNotice("The company follows you."); })(); } },
      ] as WheelEntry[];
    }
    const id = ids[0];
    const p = placements.find(x => x.awakenedId === id);
    if (!p) return [];
    const entries: WheelEntry[] = [];
    const myIsland = islandMarches.find(m => m.awakenedId === id);
    if (myIsland) {
      // MARCHING ISLANDS: the ordering Awokin's one live
      // order is the island's — its halt stands where the
      // march's Halt stands, as the march law's mirror.
      entries.push({ key: "ord-island-recall", emoji: "✋", label: "Halt island", act: () => { void (async () => { try { await api.recallIslandMarch({ awakenedId: id }); await refreshMarching(); showHexNotice(`${p.name}'s island turns for home.`); } catch (err) { showHexNotice(err instanceof Error ? err.message : "The halt was refused."); } })(); } } as WheelEntry);
    } else if (p.marchPath) {
      entries.push({ key: "ord-recall", emoji: "✋", label: "Halt march", act: () => { void (async () => { try { await api.recallMarch({ awakenedId: id }); await refreshMarching(); showHexNotice(`${p.name} halts where it stands.`); } catch (err) { showHexNotice(err instanceof Error ? err.message : "The halt was refused."); } })(); } } as WheelEntry);
    } else {
      entries.push({ key: "ord-march", sigil: "manifest", label: "March", act: () => { setPendingMarch({ ids: [id] }); setSelectedAwoken(id); showHexNotice(`March — tap the ground ${p.name} should march to, or drag a line for it to stand on.`); } } as WheelEntry);
    }
    // THE MOON SHROOM: an Awoken holding a channel carries
    // its ending where the march's Halt stands — the growth
    // the channel bought stays with the shroom either way.
    const myChannel = moonShrooms.find(s => s.channelers.includes(id));
    if (myChannel) {
      entries.push({ key: "ord-end-channel", emoji: "✋", label: "End channel", act: () => { void (async () => { try { await api.stopMoonShroomChannel({ awakenedId: id }); await refreshMarching(); showHexNotice(`${p.name}'s channel ends — the Moon Shroom keeps the growth it bought.`); } catch (err) { showHexNotice(err instanceof Error ? err.message : "The ending was refused."); } })(); } } as WheelEntry);
    }
    // THE RUNE: an Awoken holding a channel carries its
    // ending where the march's Halt stands — the rising the
    // channel bought stays with the Rune either way.
    const myRuneChannel = runes.find(r => r.channelers.includes(id));
    if (myRuneChannel) {
      entries.push({ key: "ord-end-rune-channel", emoji: "✋", label: "End channel", act: () => { void (async () => { try { await api.stopRuneChannel({ awakenedId: id }); await refreshMarching(); showHexNotice(`${p.name}'s channel ends — the Rune keeps the rising it bought.`); } catch (err) { showHexNotice(err instanceof Error ? err.message : "The ending was refused."); } })(); } } as WheelEntry);
    }
    // THE SHRUB: an Awoken with a live channel carries its
    // ending here, where the march's Halt stands.
    if (shrubs.some(s => s.channelers.includes(id))) {
      entries.push({ key: "ord-shrub-end", emoji: "🌿", label: "End channel", act: () => { void (async () => { try { await api.stopShrubChannel({ awakenedId: id }); await refreshTerritory(); showHexNotice(`${p.name} ends its channel. The Shrub keeps every inch it has grown.`); } catch (err) { showHexNotice(err instanceof Error ? err.message : "The ending was refused."); } })(); } } as WheelEntry);
    }
    // CUT AND LEVITATE (Nigel, 2026-12-06): an Awoken holding
    // a peak aloft carries its throw here, where the march's
    // Halt stands — the order arms like the others, and the
    // next tap on the land names the landing point. The throw
    // HAPPENS at the tap (Amendment 15 — no confirmation);
    // range is its only gate, judged at the server's door.
    const myPeak = levitations.find(l => l.awakenedId === id);
    if (myPeak) {
      entries.push({ key: "ord-throw-peak", emoji: "⛏️", label: "Throw the peak", lit: peakThrowFor === id, act: () => { setPeakThrowFor(id); setSelectedAwoken(id); showHexNotice(`Throw the peak — tap the ground ${p.name} should drop ${myPeak.hexWorths} hex-worths of severed peak on.`); } } as WheelEntry);
    }
    // PURIFY (Nigel, 2026-11-15): an ORDER, not a stance —
    // Purify replaced Attack whole, and there is no attack
    // order left to give. The entry arms the targeting;
    // the tap on a cursed tile gives the order
    // (api.attackTile), never a blow. The entry stands lit
    // while the targeting is armed for this Awoken or its
    // purify order stands on the land.
    entries.push({ key: "ord-purify", sigil: "sword", label: "Purify", lit: (purifyTargeting && selectedAwoken === id) || purifies.some(pf => pf.purifiers.includes(id)), act: () => { setSelectedAwoken(id); setPurifyTargeting(true); showHexNotice(`Purify — tap the cursed tile ${p.name} should take back.`); } } as WheelEntry);
    entries.push({ key: "ord-defend", sigil: "swordshield", label: "Defend", lit: p.stance === "defense", act: () => { void handleSetStance(id, "defense"); } } as WheelEntry);
    entries.push({ key: "ord-binding", sigil: "binding", label: "Binding", lit: p.stance === "binding", act: () => { void handleSetStance(id, "binding"); } } as WheelEntry);
    entries.push({ key: "ord-follow", sigil: "awo", label: "Follow", summoned: !!p.follow, act: () => { void toggleFollow(p.id, true); } } as WheelEntry);
    entries.push({ key: "ord-patrol", sigil: "arrow", label: p.patrolPath ? "Re-lay patrol" : "Patrol", lit: !!p.patrolPath, act: () => { setPatrolDraft(patrolRoadOf(p)); setPatrolSettingFor(id); } } as WheelEntry);
    // THE ABILITIES SECTION (Nigel, 2026-10-29): the wheel's
    // Abilities door, catching the abilities of the registry
    // (client/src/abilities.ts). The door PULLS what this
    // Awoken qualifies for: its element sums are judged
    // against every registry entry — a single element's
    // amount, or a mix met in full — and the door stands
    // only when at least one ability qualifies (Nigel's
    // ruling: "Only appears when an ability qualifies").
    // An Awoken qualifying for nothing shows no door, and
    // no locked display stands in its place. Opening the
    // door seats this Awoken's ability tab on the list;
    // tapping a listed ability begins its cast (beginAbility).
    // The registry's first ability is BUILDING, the Stone
    // Cast — 2 Rock, as Nigel ruled in 2026-10-27 ("an
    // awoken with build ability 2 rock energy must be
    // available to raise stone form the ground").
    if (qualifiedForWheel(p).length) {
      entries.push({ key: "ord-abilities", sigil: "ability", label: "Abilities", act: () => {
        setSelectedAwoken(id);
        setAbilityLeadId(id);
        setAbilityActiveKey(null);
      } } as WheelEntry);
    }
    const inParty = !!partyQ.data?.members.some(m => m.awakenedId === id);
    if (!inParty) entries.push({ key: "ord-join", sigil: "ability", label: "Join party", act: () => { void (async () => { try { await api.addFieldToParty({ awakenedId: id }); await partyQ.refetch(); showHexNotice(`${p.name} comes off the field into your party.`); } catch (err) { showHexNotice(err instanceof Error ? err.message : "The party would not take them."); } })(); } } as WheelEntry);
    return entries;
  };

  const wheelCaption = (): string => {
    const drag = " · drag an entry onto the hotbar to key it";
    switch (wheelTab) {
      case "weapon": return "Ability — Weapon — wield the runic weapon";
      case "attune": return "Ability — Attune — tap an element, then tap the ground beside you to lay a point on it — one tap, one point of that element from your pools";
      case "ability": return placements.length
        ? `Ability — the tender's own deeds, beyond spellcraft${drag}`
        : "Ability — the tender's own deeds, beyond spellcraft · no Awokin stands on your land yet";
      case "awoken": return summoning.company.length || (summoning.reinforcements ?? []).length
        ? `Awoken — your party, called by the cast: pick one and it stands at your side — no target; a falter spends the price. Below them, one window of your deck — five pages at most: tap a deck Awokin to call it in — on the homeland a call joins it to your party at once — tap More to walk the window's pages, and as you cast, the window refills from the deck beyond${drag}`
        : "Awoken — no one can be called: your party stands fielded, staged, or re-coalescing, and no deck Awoken waits to be called in";
      default: {
        const label = wheelTab === "spell" ? "Spell" : wheelTab === "ward" ? "Ward" : wheelTab === "rune" ? "Rune" : "Binding";
        const sub = wheelTab === "spell" ? "castings from the hand and the sky"
          : wheelTab === "ward" ? "the Written Light, raised on your land's edges"
          : wheelTab === "rune" ? "writings in the ground — they wait, and spring"
          : "threads that mend and hold — the Springleaf's grove among them";
        const has = (grim?.spells ?? []).some(sp => sp.kind === wheelTab && sp.engine !== "none");
        if (!has) return wheelTab === "spell"
          ? "Spell — no spell-school pages stand in the book yet · the Witch's school wakes with its first page"
          : `${label} — the book holds no such pages yet`;
        return `${label} — ${sub} · tap to ready, then tap the land — the roll is the Table's own${drag}`;
      }
    }
  };
  // The Attune branch reads the pools' standing — refresh
  // the reckoning whenever the branch is opened, so the
  // counts on the element discs are the pools' own.
  useEffect(() => {
    if (wheelTab === "attune") void fetchBuildPools();
  }, [wheelTab]);

  /** The wheel's bloom point in screen pixels: the radial
   *  state keeps the map's own coordinates; the Ground's
   *  wheel is a screen-fixed overlay, projected out here. */
  const wheelClientPoint = (): { x: number; y: number } | null => {
    if (!tenderRadial) return null;
    // AWOKIN v0.8 3D: in the seat the radial's point is a
    // client point in its own right — the canvas names where
    // the Tender was touched, in the client's own measure.
    if (face3d) return { x: tenderRadial.x, y: tenderRadial.y };
    if (!svgRef.current) return null;
    const ctm = svgRef.current.getScreenCTM();
    if (!ctm) return null;
    const p = new DOMPoint(tenderRadial.x, tenderRadial.y).matrixTransform(ctm);
    return { x: p.x, y: p.y };
  };
  // A drag from the wheel keys its entry to the belt — the
  // pin's own road, walked by hand.
  const dropToHotbar = (key: string) => { if (!hotbarKeys.includes(key)) toggleHotbar(key); };

  /** A belt slot's act, by its key — the one door the slot's
   *  tap and its number key both walk through. */
  const actTerritorySlot = (key: string) => {
    if (key.startsWith("wp-") && WEAPONS[key.slice(3) as WeaponKey]) { void wieldOnHomeland(key.slice(3) as WeaponKey); return; }
    if (key === "findme") { findMyTender(); return; }
    if (key.startsWith("follow-")) {
      const pid = Number(key.slice(7));
      const p = placements.find(x => x.id === pid) ?? null;
      if (p) void toggleFollow(p.id, !p.follow); else toggleHotbar(key);
      return;
    }
    if (key.startsWith("sum-")) {
      const c = summoning.company.find(x => x.awakenedId === Number(key.slice(4))) ?? null;
      if (!c) { toggleHotbar(key); return; }
      void castSummon(c);
      return;
    }
    if (key.startsWith("reinf-")) {
      const c = (summoning.reinforcements ?? []).find(x => x.awakenedId === Number(key.slice(6))) ?? null;
      if (!c) { toggleHotbar(key); return; }
      void castDeckSummon(c);
      return;
    }
    if (key.startsWith("cast-")) {
      const sp = grim?.spells.find(x => x.key === key.slice(5)) ?? null;
      if (!sp) { toggleHotbar(key); return; }
      if (castSpellKey === sp.key && castMode) { setCastSpellKey(null); setCastMode(false); return; }
      setCastMode(true); setCastSpellKey(sp.key); setAttuneElement(null);
      showHexNotice(`${sp.name} readied — tap the land to cast it.`);
      return;
    }
    toggleHotbar(key);
  };
  hotbarActRef.current = (i: number) => { const k = hotbarKeys[i]; if (k) actTerritorySlot(k); };

  // The stride: a 50 ms clock while the body walks — keys held, or
  // a tapped hex still ahead of it — at ~57 px/s (PACE LAW,
  // Nigel 2026-10-20: the homeland stride is HALF the preview's
  // old ~115 px/s, and cursed ground halves it again while he
  // stands on it). Facing follows the stride; the last facing is
  // kept at rest. Anchors are reported as hexes are crossed
  // (~150 ms) and once more when the body comes to rest.
  // THE LADDER ON THE STRIDE (Nigel, 2026-10-22; Recovery R14):
  // the 57.5 above is the Warden rung's pace — the stride runs
  // at ladderSpeedAt(57.5, the Tender's class), and while the
  // Witch hovers her stride drifts at QUARTER of it, the
  // Ground's own factor, so her jump distance stays under the
  // Sage's. Nothing else about the stride changes: the cursed
  // halving rides on top, exactly as it always has.
  useEffect(() => {
    const SPEED = 57.5;
    // The Ground's figure stands ~117 demo px tall; the map's
    // stands 62 — the arc scales to the body it raises.
    const JUMP_SCALE = 62 / 117;
    // The Witch's hover charge, asked by the engine's clock:
    // the mirror answers for 1 energy and the hoverSpend door
    // settles it against the server's purse for real; a late
    // refusal ends the hover where she hangs (jumpEndHover),
    // as an empty purse does in the engine itself.
    const tryHoverSpend = (): boolean => {
      if (energyRef.current <= 0) return false;
      energyRef.current -= 1;
      setEnergy(energyRef.current);
      void api.hoverSpend().then(r => {
        energyRef.current = r.energy;
        setEnergy(r.energy);
        if (!r.spent) jumpEndHover(tenderJumpRef.current, Date.now());
      }).catch(() => {
        void api.getEnergy().then(g => { energyRef.current = g.energy; setEnergy(g.energy); }).catch(() => {});
      });
      return true;
    };
    const iv = setInterval(() => {
      const pos = tenderPosRef.current;
      if (!pos || !tenderStandRef.current) return;
      const now = Date.now();
      jumpHoverTick(tenderJumpRef.current, now, spaceHeldRef.current, tryHoverSpend);
      const jpose = jumpPoseInfo(tenderJumpRef.current, now);
      const jh = jpose.h * JUMP_SCALE * tenderZoomRef.current;
      let vx = 0, vy = 0;
      const keys = tenderKeysRef.current;
      const strideVec = tenderStrideVecRef.current;
      if (strideVec && (strideVec.x || strideVec.y)) {
        const len = Math.hypot(strideVec.x, strideVec.y);
        vx = strideVec.x / len; vy = strideVec.y / len;
      } else if (keys.size > 0) {
        if (keys.has("a") || keys.has("arrowleft")) vx -= 1;
        if (keys.has("d") || keys.has("arrowright")) vx += 1;
        if (keys.has("w") || keys.has("arrowup")) vy -= 1;
        if (keys.has("s") || keys.has("arrowdown")) vy += 1;
        const len = Math.hypot(vx, vy);
        if (len > 0) { vx /= len; vy /= len; }
      } else if (tenderTargetRef.current) {
        const dx = tenderTargetRef.current.x - pos.x;
        const dy = tenderTargetRef.current.y - pos.y;
        const d = Math.hypot(dx, dy);
        if (d <= 4) tenderTargetRef.current = null;
        else { vx = dx / d; vy = dy / d; }
      }
      if (vx === 0 && vy === 0) {
        if (tenderWasMovingRef.current) {
          tenderWasMovingRef.current = false;
          reportTenderAnchor();
        }
        // A leap in place still rides the clock: the figure
        // rises, hangs, and lands where it stands.
        const fig = tenderFigPoint(pos, now);
        publishTenderBody(false, jpose.h);
        if (jpose.active) {
          setTenderFig(f => (f ? { ...f, x: fig.x, y: fig.y, walking: false, jh, flipU: jpose.flipU } : f));
        } else {
          setTenderFig(f => (f && (f.walking || f.jh || f.x !== fig.x || f.y !== fig.y) ? { ...f, x: fig.x, y: fig.y, walking: false, jh: 0, flipU: null } : f));
        }
        return;
      }
      const here = tileUnderPoint(pos.x, pos.y, now);
      const stridePx = ladderSpeedAt(SPEED, tenderStandRef.current.classKey)
        * (jumpHovering(tenderJumpRef.current, now) ? 0.25 : 1);
      const stepLen = stridePx * 0.05 * (here?.cursed ? 0.5 : 1);
      let nx = pos.x + vx * stepLen;
      let ny = pos.y + vy * stepLen;
      // THE PILLARS on the stride (2026-10-26): a beacon's or
      // a tower's base is a post on the land — the step is set
      // to its rim before any other law reads it, and the
      // body slides around the post as it keeps walking. A
      // leap clears the post, as a leap clears a wall below.
      if (!jumpAirborne(tenderJumpRef.current, now)) {
        [nx, ny] = pillarAdjustedStep(pos.x, pos.y, nx, ny);
      }
      // THE TRAVERSAL LAW on the stride: a closed crossing
      // refuses the step — the body stops at the wall, the
      // ward, the tall rise, the isle's empty air — and a
      // tap-road dies at the barrier it cannot cross.
      let there = tileUnderPoint(nx, ny, now);
      // Slide along a closed crossing (2026-12-15): a diagonal
      // stride into a tall/cursed neighbour keeps its free
      // axis instead of dying whole — WASD never reads dead
      // against a mountain's foot.
      if (here && there && there.id !== here.id && crossingBlocked(here, there, now) && vx && vy) {
        for (const [sx, sy] of [[pos.x + vx * stepLen, pos.y], [pos.x, pos.y + vy * stepLen]] as const) {
          const st = tileUnderPoint(sx, sy, now);
          if (!st || st.id === here.id || !crossingBlocked(here, st, now)) { nx = sx; ny = sy; there = st; break; }
        }
      }
      if (here && there && there.id !== here.id && crossingBlocked(here, there, now)) {
        if (now - strideRefusalAtRef.current > 4000) {
          strideRefusalAtRef.current = now;
          if ((there as any).buildStage === 1) showHexNotice("The stone has not finished gathering — that ground cannot hold you yet.", true);
          else if (tileFloats(there)) showHexNotice("No road climbs to the floating isle — leap, and land at its height.", true);
          else showHexNotice("That rise stands two trays tall — no walking climbs it. Leap.", true);
        }
        tenderTargetRef.current = null;
        const fig = tenderFigPoint(pos, now);
        publishTenderBody(false, jpose.h);
        setTenderFig(f => (f ? { ...f, x: fig.x, y: fig.y, walking: false, jh, flipU: jpose.flipU } : f));
        return;
      }
      // THE CONSTRUCTION'S WALLS on the stride (the Hex Building
      // System, slice 1): a build wall is a line WITHIN the hex —
      // the traversal law, which judges hex crossings, cannot
      // see it. The stride's own step is a segment, the wall is
      // a segment: where they cross, the step slides along the
      // wall or stops at it, as at any wall. A leap clears it,
      // as a leap clears a hex wall in the law above; a door's
      // open middle is no segment, so the body walks through.
      if (!jumpAirborne(tenderJumpRef.current, now)) {
        const from: Pt = [pos.x, pos.y];
        // No "standing on it" exemption is needed — or safe.
        // The proper-crossing test already lets a body that
        // stands ON a wall step off it freely (a step that
        // starts on the line never properly crosses it), while
        // an exemption by distance proved a hole: the stride's
        // step is longer than any hair's breadth, so the step
        // that would cross a wall very often STARTS within a
        // hair of it, and exempting near walls let exactly
        // those steps through.
        const live = buildWallScreenSegs();
        const hit = live.find(s => segmentsCrossProper(from, [nx, ny], s[0], s[1]));
        if (hit) {
          const dx = hit[1][0] - hit[0][0], dy = hit[1][1] - hit[0][1];
          const dl = Math.hypot(dx, dy) || 1;
          const along = (vx * dx + vy * dy) / dl;
          const sx = (dx / dl) * along, sy = (dy / dl) * along;
          const mx = pos.x + sx * stepLen, my = pos.y + sy * stepLen;
          if (Math.hypot(sx, sy) > 0.05 && !live.some(s => segmentsCrossProper(from, [mx, my], s[0], s[1]))) {
            nx = mx; ny = my;
          } else {
            tenderTargetRef.current = null;
            const fig = tenderFigPoint(pos, now);
        setTenderFig(f => (f ? { ...f, x: fig.x, y: fig.y, walking: false, jh, flipU: jpose.flipU } : f));
            return;
          }
        }
      }
      // The wall's slide above may have carried the step back
      // into a pillar's base: the rim reckoning runs once more
      // on the step as it will actually be taken.
      if (!jumpAirborne(tenderJumpRef.current, now)) {
        [nx, ny] = pillarAdjustedStep(pos.x, pos.y, nx, ny);
      }
      tenderWasMovingRef.current = true;
      pos.x = nx;
      pos.y = ny;
      tenderFacingRef.current = tenderDirOf(vx, vy);
      publishTenderBody(true, jpose.h);
      const fig = tenderFigPoint(pos, now);
      setTenderFig({
        x: fig.x, y: fig.y, dir: tenderFacingRef.current, walking: true,
        // The walk cycle steps on the real clock, exactly as
        // the Table's does (⌊now/150⌋ into tenderPose, which
        // reckons the step against the direction's own frame
        // count) — every direction's full cycle plays
        // (2026-12-03). The old step, travel distance mod 2,
        // could only ever show frames 0–1 of cycles that run
        // to eight.
        step: Math.floor(now / 150),
        jh, flipU: jpose.flipU,
      });
      if (Date.now() - tenderReportRef.current >= 150) reportTenderAnchor();
    }, 50);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Proofs ride the same hooks the Ground keeps (window.__jump
  // there; __tenderJump here): the leap measured on the real
  // map's real body, never a stand-in.
  useEffect(() => {
    (window as any).__tenderJump = {
      press: () => pressTenderJump(),
      height: () => tenderJumpRef.current.h,
      airborne: () => jumpAirborne(tenderJumpRef.current, Date.now()),
      apex: () => jumpApex(tenderJumpRef.current, Date.now()),
      flipped: () => jumpFlipped(tenderJumpRef.current, Date.now()),
      runed: () => jumpRuned(tenderJumpRef.current, Date.now()),
      hovering: () => jumpHovering(tenderJumpRef.current, Date.now()),
      curseExempt: () => jumpCurseExempt(tenderJumpRef.current, Date.now()),
      ladder: () => ladderTable(),
      classKey: () => tenderStandRef.current?.classKey ?? null,
      anchor: () => tenderAnchorRef.current,
      pos: () => tenderPosRef.current ? { ...tenderPosRef.current } : null,
    };
    return () => { delete (window as any).__tenderJump; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshWorkings = async () => {
    await refreshTerritory();
    onUpdate();
  };

  // Marching orders change the placements themselves — and this
  // screen keeps its OWN copy of them, so every marching handler
  // must refresh it, or the order lands on the server while the map
  // never learns of it (the first marching build's silence, found
  // by the Ancient One's thumb 2026-10-16: orders relayed, nothing
  // happened — the refresh was the missing half of the loop).
  const refreshMarching = async () => {
    await refreshTerritory();
    onUpdate();
  };

  // ── THE HEX BUILDING SYSTEM (Nigel, 2026-10-25) ─────────────────
  // Build mode's own click scaffolding: while it stands, the map's
  // presses belong to the construction (the capture layer in the
  // SVG) — a drag still pans the land, a tap lays or takes away.
  // The picking works in the PLATE plane: the click's axial point
  // read back through the slant. FREE PLACEMENT (Nigel,
  // 2026-10-26): no tiling addresses a floor. In SNAP mode the
  // tap within the catch of a standing floor's FREE edge seats
  // the piece flush on that edge — the join made of the
  // neighbour's own vertices. Everywhere else (and everywhere
  // in FREE PLACE mode) the piece centres exactly on the tap, a
  // new island allowed. A seat lying across a standing piece is
  // refused — the ghost shows it barred, the server proves it.
  // What the tap lays, the server re-derives and proves.
  const SNAP_CATCH = 0.75; // plate units: the hand's reach toward a neighbour's edge
  const pickBuildTarget = (platePt: Pt): BuildGhost => {
    const tool = buildToolRef.current;
    const pieces = buildPiecesRef.current;
    if (tool === "triangle" || tool === "square") {
      const floors = pieces.filter(p => p.kind === "triangle" || p.kind === "square");
      const overlaps = (verts: Pt[]) => floors.some(p => polygonsOverlap(verts, p.verts));
      if (buildPlaceModeRef.current === "snap") {
        // The free edges: edges exactly one floor carries — an
        // edge two floors share is a join already made.
        const edgeCount = new Map<string, number>();
        for (const p of floors) {
          for (const e of edgesOf(p.verts)) {
            const ek = edgeKeyOf(e[0], e[1]);
            edgeCount.set(ek, (edgeCount.get(ek) ?? 0) + 1);
          }
        }
        let bestSnap: { verts: Pt[]; d: number } | null = null;
        for (const p of floors) {
          const heart: Pt = [
            p.verts.reduce((s, v) => s + v[0], 0) / p.verts.length,
            p.verts.reduce((s, v) => s + v[1], 0) / p.verts.length,
          ];
          for (const e of edgesOf(p.verts)) {
            if ((edgeCount.get(edgeKeyOf(e[0], e[1])) ?? 0) !== 1) continue;
            const d = pointSegmentDistance(platePt, e[0], e[1]);
            if (d > SNAP_CATCH) continue;
            let verts = pieceOnEdge(tool, e[0], e[1], heart);
            // A snapped seat that IS a tiling piece takes the
            // tiling's own vertex order — the faces were cut
            // for those seats, and the record stays canonical.
            const canon = matchCandidate(tool, verts);
            if (canon) verts = canon.verts;
            if (overlaps(verts)) continue;
            if (floors.some(p2 => p2.pieceKey === pieceKeyOf(tool, verts))) continue;
            if (!bestSnap || d < bestSnap.d) bestSnap = { verts, d };
          }
        }
        if (bestSnap) return { type: "floor", kind: tool, verts: bestSnap.verts, snapped: true };
      }
      const freeVerts = freePieceAt(tool, platePt);
      if (overlaps(freeVerts)) return { type: "blocked", verts: freeVerts };
      return { type: "floor", kind: tool, verts: freeVerts, snapped: false };
    }
    if (isWallKind(tool)) {
      const walled = new Set(
        pieces.filter(p => isWallKind(p.kind))
          .map(p => edgeKeyOf(p.verts[0], p.verts[1])),
      );
      let best: [Pt, Pt] | null = null; let bestD = Infinity;
      for (const p of pieces) {
        if (p.kind !== "triangle" && p.kind !== "square") continue;
        for (const e of edgesOf(p.verts)) {
          if (walled.has(edgeKeyOf(e[0], e[1]))) continue;
          const d = pointSegmentDistance(platePt, e[0], e[1]);
          if (d < bestD) { bestD = d; best = e; }
        }
      }
      if (!best || bestD > 0.32) return null;
      return { type: "wall", kind: tool, edge: best };
    }
    // Take away: a wall under the hand first (it is the thinner
    // target), then the topmost floor the point falls in.
    for (const p of pieces) {
      if (!isWallKind(p.kind)) continue;
      if (pointSegmentDistance(platePt, p.verts[0], p.verts[1]) <= 0.2) return { type: "remove", piece: p };
    }
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      if (p.kind !== "triangle" && p.kind !== "square") continue;
      if (pointInPolygon(platePt, p.verts)) return { type: "remove", piece: p };
    }
    return null;
  };

  /** The piece under a plate-plane point, for the strike: a
   *  wall by its line first (the thinner target), then the
   *  topmost floor the point falls in — take-away's own aim. */
  const pieceAtPlatePt = (platePt: Pt): BuildPiece | null => {
    const pieces = buildPiecesRef.current;
    for (const p of pieces) {
      if (!isWallKind(p.kind)) continue;
      if (pointSegmentDistance(platePt, p.verts[0], p.verts[1]) <= 0.2) return p;
    }
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      if (p.kind !== "triangle" && p.kind !== "square") continue;
      if (pointInPolygon(platePt, p.verts)) return p;
    }
    return null;
  };

  const buildTap = async (screenPt: { x: number; y: number }) => {
    const axial = screenToAxial(screenPt.x, screenPt.y, pan, zoom);
    const platePt = axialToPlate(axial.q, axial.r);
    // THE GATE AT THE HAND (the Stone Cast): build mode is the
    // ability tab's ground — without a lead builder standing
    // open, no tap lays, takes, or strikes anything.
    const leadId = abilityLeadIdRef.current;
    if (leadId == null) {
      setBuildNote("The construction is raised from a Stone Awoken's ability tab — open the wheel of a fielded Awoken holding at least 2 Rock.");
      return;
    }
    // STRIKE THE WORK, armed from the tab: the tap strikes the
    // piece under it with the chosen Awoken's hand.
    if (strikeArmedRef.current) {
      const piece = pieceAtPlatePt(platePt);
      if (!piece) { setBuildNote("No piece of the work stands there to strike."); return; }
      const strikerId = strikeStrikerIdRef.current ?? leadId;
      const striker = placements.find(p => p.awakenedId === strikerId);
      try {
        const r = await api.strikeBuildPiece({ awakenedId: strikerId, pieceId: piece.id });
        if (r.fell) {
          setBuildPieces(prev => prev.filter(p => !r.removed.includes(p.id)));
          setBuildNote(`${striker?.name ?? "The blow"} fells the ${piece.kind} — and what stood on its foundation alone came down with it.`);
        } else {
          setBuildPieces(prev => prev.map(p => p.id === piece.id ? { ...p, hp: r.hp } : p));
          setBuildNote(r.repaired
            ? `${striker?.name ?? "The Stone hand"} mends the ${piece.kind} — ${Math.round(r.hp)}/100. Stone repairs the work it strikes.`
            : `${striker?.name ?? "The blow"} strikes the ${piece.kind} — ${Math.round(r.hp)}/100. At 0 it falls.`);
        }
        setBuildGhost(null);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "The strike was refused.";
        setBuildNote(msg);
        showHexNotice(msg);
      }
      return;
    }
    const target = pickBuildTarget(platePt);
    if (!target) {
      setBuildNote(isWallKind(buildToolRef.current)
        ? "No free edge of your floors stands there — walls rise on a floor's edge."
        : buildToolRef.current === "remove"
          ? "Nothing of the construction stands there to take away."
          : "No piece of the construction fits there.");
      return;
    }
    if (target.type === "blocked") {
      setBuildNote("That piece would lie across one already standing — pieces may not overlap.");
      return;
    }
    // The crew raising this cast, for the spoken line: every
    // fielded Awoken at 2 Rock or more, and the anchor's pace
    // their Stone buys (minutes ≈ 36 / the crew's Stone power).
    const buildingDef = abilityByKey("building");
    const crew = buildingDef ? placements.filter(p => abilityQualifies(buildingDef.requires, elementSumsOfPlacement(p))) : [];
    const crewPower = crew.reduce((s, p) => s + elementSumsOfPlacement(p).stone, 0);
    const riseLine = crewPower > 0
      ? `begins to rise — the crew of ${crew.length} raises it in about ${Math.max(1, Math.round(36 / crewPower))} minutes`
      : "begins to rise";
    try {
      if (target.type === "floor") {
        const r = await api.placeBuildPiece({ kind: target.kind, verts: target.verts, leadId });
        setBuildPieces(prev => [...prev, r.piece]);
        const joined = target.snapped ? ", joined edge to edge with the work beside it" : "";
        setBuildNote(r.piece.protected
          ? `The ${target.kind} ${riseLine}${joined} — protected: purified ground lies beneath all of it.`
          : `The ${target.kind} ${riseLine}${joined} — UNPROTECTED: cursed ground or the void lies beneath part of it.`);
      } else if (target.type === "wall") {
        const r = await api.placeBuildPiece({ kind: target.kind, verts: target.edge, leadId });
        setBuildPieces(prev => [...prev, r.piece]);
        setBuildNote(target.kind === "door"
          ? `The door ${riseLine} — its middle stands open, and the field passes through the gap.`
          : target.kind === "halfwall"
            ? `The half wall ${riseLine} — waist high: the field collides against its line, and a leap crosses it.`
            : target.kind === "narrow"
              ? `The narrow wall ${riseLine} — the field collides against its line.`
              : `The wall ${riseLine} — the field collides against its line.`);
      } else {
        const r = await api.removeBuildPiece({ id: target.piece.id });
        setBuildPieces(prev => prev.filter(p => !r.removed.includes(p.id)));
        setBuildNote(r.removed.length > 1
          ? "Taken away — and what stood on its foundation alone came down with it."
          : (r.settling && r.settling.length > 0)
            ? "Taken away — a piece still rising on it has nothing left to rise onto, and settles back into the ground."
            : "Taken away.");
      }
      setBuildGhost(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "The work would not stand.";
      setBuildNote(msg);
      showHexNotice(msg);
    }
  };

  /** A free axial point's screen place (the stride's camera — the
   *  same reckoning tileCenterScreen keeps for a tile's centre). */
  const axialToScreenPt = (q: number, r: number): Pt => {
    const size = HEX_BASE_SIZE * tenderZoomRef.current;
    const { px, py } = isoOffset(q, r, size);
    return [250 + px + tenderPanRef.current.x, 170 + py + tenderPanRef.current.y];
  };

  /** The build walls' collision segments in screen space, for the
   *  stride: doors arrive as their two standing parts — the gap
   *  is simply not a segment, so the body walks through it. */
  const buildWallScreenSegs = (): [Pt, Pt][] => {
    const out: [Pt, Pt][] = [];
    for (const p of buildPiecesRef.current) {
      if (!isWallKind(p.kind)) continue;
      for (const [a, b] of collisionSegments(p.kind, p.footprint)) {
        out.push([axialToScreenPt(a[0], a[1]), axialToScreenPt(b[0], b[1])]);
      }
    }
    return out;
  };

  /** THE PILLARS on the stride (2026-10-26): a step that would
   *  end inside a pillar's base is set to the base's rim — the
   *  body arrives BESIDE the post, and keeping the stride's
   *  direction walks it around the post's curve, stride by
   *  stride, the way a body rounds any post. The reckoning is
   *  done in axial space (the pillars' own registry measure),
   *  through the same screen↔axial doors the stride's other
   *  laws use. A body already standing inside a pillar (a
   *  tower raised where it stood) is set out to the rim by
   *  the same step. */
  const pillarAdjustedStep = (fx: number, fy: number, tx: number, ty: number): [number, number] => {
    const pillars = pillarsRef.current;
    if (!pillars.length) return [tx, ty];
    const pan = tenderPanRef.current, zoom = tenderZoomRef.current;
    const from = screenToAxial(fx, fy, pan, zoom);
    const a = screenToAxial(tx, ty, pan, zoom);
    // COLLISION LAW (2026-12-24): the whole stride resolved
    // in the world metric at the Tender's own body radius —
    // stopped at a bastion's face and slid along it, never
    // through the slab between two clear endpoints, and a
    // body already inside is set out to the rim.
    const resolved = resolveSegmentOutside(from, a,
      pillars.map((p) => ({ ...p, kind: "pillar" })), BODY_RADIUS_TENDER);
    if (resolved.q === a.q && resolved.r === a.r) return [tx, ty];
    const s = axialToScreenPt(resolved.q, resolved.r);
    return [s[0], s[1]];
  };

  // The First Seed's company (Nigel via Wake, 2026-10-17): sending
  // Awoken onto the seed's hex rides the server's own deploy law
  // for the hold — no instant break; the risings decide.
  // Casting never closes, so this answers before and during a run.
  const handleDeployFirstSeed = async () => {
    if (seedBusy || seedTeam.length === 0) return;
    setSeedBusy(true);
    setSeedError(null);
    try {
      await api.deployFirstSeed({ awakenedIds: seedTeam });
      setSeedTeam([]);
      await refreshTerritory();
      await firstSeedQ.refetch();
      await refreshEnergy();
      onUpdate();
    } catch (e) {
      setSeedError(e instanceof Error ? e.message : "The company would not go.");
    } finally {
      setSeedBusy(false);
    }
  };

  const handleStartFirstSeedHold = async () => {
    if (seedBusy) return;
    setSeedBusy(true);
    setSeedError(null);
    try {
      await api.startFirstSeedHold();
      await firstSeedQ.refetch();
    } catch (e) {
      setSeedError(e instanceof Error ? e.message : "The hold would not begin.");
    } finally {
      setSeedBusy(false);
    }
  };

  const handleEndFirstSeedRun = async () => {
    if (seedBusy) return;
    setSeedBusy(true);
    setSeedError(null);
    try {
      await api.endFirstSeedRun();
      await firstSeedQ.refetch();
      await refreshTerritory();
    } catch (e) {
      setSeedError(e instanceof Error ? e.message : "The run would not end.");
    } finally {
      setSeedBusy(false);
    }
  };

  // The seed's third rising once freed a newborn here, gathered
  // through Wake One (Nigel, 2026-10-18) — STRUCK (Nigel,
  // 2026-10-19): the event grants no birth. Its reward now is a
  // single attunement point, gathered from the shining pop on
  // the Tender's home face (claimFirstSeedReward).

  const handleSetStance = async (awakenedId: number, stance: "defense" | "binding", opts?: { keepOpen?: boolean }) => {
    void opts;
    try {
      await api.setStance({ awakenedId, stance, maxEnergy });
      await refreshEnergy();
      await refreshTerritory();
      // A stance order supersedes a purify (the server ends
      // it at the same door) — the targeting disarms with it.
      setPurifyTargeting(false);
    } catch (e) {
      console.error("Stance change failed", e);
    }
  };

  const handlePurifyOrder = async (tileId: number) => {
    if (selectedAwoken === null) return;
    // (No client energy gate — the server's cashier decides.)
    try {
      const result = await api.attackTile({ awakenedId: selectedAwoken, tileId }) as any;
      await refreshEnergy();
      // Thorns land server-side now: the attacker's HP stands
      // on her own placement row, and the refreshed placements
      // below show it. (The mirror's local HP map that once
      // mirrored it here is retired — the Token Strip,
      // 2026-10-23.) At 0 HP the server has already dissipated
      // the attacker back to hand.
      await refreshTerritory();
      // PURIFY (Nigel, 2026-11-15): the tap on a cursed tile
      // is the purify ORDER, never a blow — the server deals
      // no instant damage, and the curse's thickness falls
      // only to the purify itself, over time, while the
      // Tender is present. The old battle system this tap
      // once risked opening — the 15% wave-pull into the
      // Battleground — is removed ENTIRELY, mode and all;
      // the Battleground stands for its other door (the
      // Defend order's wave battle) alone.
      const attackerName = tenderItems.find(a => a.id === selectedAwoken)?.name ?? "Your warden";
      if (result.purifying && result.marching) {
        showHexNotice(`✦ ${attackerName} marches to the cursed tile — the purify begins when it arrives.`);
      } else if (result.purifying) {
        showHexNotice(`✦ ${attackerName} begins purifying the curse — thickness ${result.hp} of ${result.maxHp}, wearing down while you are here.`);
      }
      setSelectedAwoken(null);
      setPurifyTargeting(false);
      setTargetHexId(null);
      onUpdate();
    } catch (e) {
      console.error("Purify order failed", e);
      showHexNotice(refusalText(e, "That purify was refused."));
      setPurifyTargeting(false);
      setTargetHexId(null);
    }
  };

  // Move cost: 1 energy for small Awoken, up to 4 for fully powered.
  const moveCost = (power: number) => 1 + Math.floor((power - 1) / 3);

  const handleMove = async (tileId: number) => {
    if (selectedAwoken === null) return;
    const awoken = tenderItems.find(a => a.id === selectedAwoken);
    if (!awoken) return;
    // (No client energy gate — the server's cashier decides.)
    try {
      await api.moveAwoken({ awakenedId: selectedAwoken, tileId });
      await refreshEnergy();
      await refreshTerritory();
      setSelectedAwoken(null);
      setMoveTargeting(false);
      setTargetHexId(null);
      onUpdate();
    } catch (e) {
      console.error("Move failed", e);
      showHexNotice(refusalText(e, "That move was refused."));
      setMoveTargeting(false);
      setTargetHexId(null);
    }
  };

  // The hex-tap law (round four): ONE chain decides what a tap on a hex
  // means, and every layer that can cover a hex — the tile polygon, a
  // building standing on it, an Awoken standing on it — routes its taps
  // here while a flow is armed. Before this, covered hexes were simply
  // unreachable: their taps died in the covering element's own handler.
  // ── Casting from the book (the Grimoire, Nigel 2026-10-17) ──
  const castSpell = grim?.spells.find((sp) => sp.key === castSpellKey) ?? null;
  const grimGlyphImg = (spellKey: string): string | null => {
    const sp = grim?.spells.find((x) => x.key === spellKey);
    const g = sp ? grim?.glyphs.find((x) => x.id === sp.glyphId) : null;
    return g?.imageUrl ?? (g?.assetKey ? GRIM_BUNDLED[g.assetKey] ?? null : null) ?? GRIM_BUNDLED[spellKey] ?? null;
  };
  // A cast run's end (Nigel, 2026-10-20; the run's ends
  // re-ruled 2026-10-23 23:39, corrected 23:40): the readied
  // working leaves the hand — the mode unloads whole. Casts
  // themselves NEVER end it (the mode is sticky): not a
  // standing cast, not a fizzle ("if the roll fails you can
  // still re cast"), and not the purse's refusal (an empty
  // purse refuses that one cast; the working stays readied).
  // Only the player's own unload — Esc, a right-click's
  // cancel, tapping the readied working again, readying
  // another working, or readying the Attune ability — ends
  // the run: changing workings is its one true end.
  const endMapCastRun = () => { setCastMode(false); setCastSpellKey(null); setAttuneElement(null); setTenderTerraformArmed(false); };
  // The mount-once Escape handler reaches the run's end
  // through this ref, kept current every render.
  const endMapCastRunRef = useRef<() => void>(() => {});
  endMapCastRunRef.current = endMapCastRun;
  // RUNE SHATTER'S HELD CAST (Nigel, 2026-10-22): the tap's
  // own measure — the press began on the map (the container's
  // pointerdown below) and ends at the cast tap; the held
  // stream the server stands is bought by that measure.
  const castPressAtRef = useRef<number>(0);
  const doCastMap = async (args: { tileId?: number; dir?: number; awakenedId?: number; heldMs?: number; facing?: string; pointQ?: number; pointR?: number }) => {
    if (!castSpell) return;
    // THE CAST GESTURE FOR WORKINGS (Nigel, 2026-10-23 —
    // "I want casting animation on homeland too"): a working
    // cast raises the Tender's cast pose exactly as a summon
    // cast does — the Table's beginCast law: the gesture
    // begins with the order itself, at the firing, whatever
    // the reckoning (a fizzle was still cast; a refusal was
    // still ordered). He faces the working's ground where
    // the cast names it — the tapped hex, or the hex the
    // mended one stands on — and keeps his standing facing
    // where it names none. Every homeland door ends here:
    // the wheel's Spell/Ward/Rune/Binding branches and the
    // hotbar's pinned workings only READY the working; the
    // land's tap and the ward's edge fire through this one
    // mouth, so this one raising covers them all. The pours
    // and attunings (pourBuild, attuneTile) are not casts
    // and never come through here — no gesture for them,
    // as at the Table.
    const targetTileId = args.tileId ?? (args.awakenedId != null ? placements.find((p) => p.awakenedId === args.awakenedId)?.tileId : undefined);
    // The cast's facing reads the target hex's centre from the
    // land itself. (It read the battle mirror's position
    // cache until the mirror retired — a cache only the
    // mirror ever filled, so the facing silently fell back
    // outside its battles; the Token Strip, 2026-10-23.)
    const targetTile = targetTileId != null ? tiles.find((t) => t.id === targetTileId) : undefined;
    const targetC = targetTile ? tileCenterScreen(targetTile, tenderPanRef.current, tenderZoomRef.current) : undefined;
    tenderCastDirRef.current = targetC && tenderFig
      ? tenderDirOf(targetC.cx - tenderFig.x, targetC.cy - tenderFig.y)
      : tenderFig?.dir ?? "S";
    setTenderCastAt(Date.now());
    try {
      const res = await api.castMapWorking({ spellKey: castSpell.key, ...args });
      const formName = castSpell.forms[castHueFor(castSpell)] ?? castSpell.name;
      // The fizzle (Homeland Casting): the purse was charged
      // and the roll fell short — the client only speaks what
      // the server's roll said, never invents the outcome.
      // THE READIED SPELL STAYS READIED (Nigel, 2026-10-23
      // 23:39, corrected 23:40): a fizzle is still a cast —
      // the working STAYS in the hand and the next tap casts
      // it again, exactly as after a standing cast. Only the
      // cast's own transient (a ward's chosen anchor) is
      // spent, as a standing cast spends it; the Witch's
      // mercy refund rides unchanged.
      // THE MISSCAST'S FACE (Nigel, 2026-11-03): the failure
      // is no longer READ — no text box spells out the roll,
      // the spent price or the staying-readied law. The word
      // MISSCAST in glowing red pops beside the target click
      // (the tapped hex's centre, or the cast's own free
      // point where the cast named one — the Blade flight's
      // reckoning), flashes twice, and is gone. A cast that
      // named no ground answers beside the caster himself.
      if (res.fizzled) {
        let mx = targetC?.cx;
        let my = targetC?.cy;
        if (args.pointQ != null && args.pointR != null && targetTile && targetC) {
          const size = HEX_BASE_SIZE * tenderZoomRef.current;
          const dp = isoOffset(args.pointQ, args.pointR, size);
          const dc = isoOffset(targetTile.q, targetTile.r, size);
          mx = targetC.cx + (dp.px - dc.px);
          my = targetC.cy + (dp.py - dc.py);
        }
        if (mx == null || my == null) { mx = tenderFig?.x; my = tenderFig?.y; }
        if (mx != null && my != null) pushMiscast(mx, my);
        await refreshWorkings();
        void refreshEnergy();
        return;
      }
      // THE CAST'S VOICE (Nigel, 2026-10-26: "add these
      // sounds for he elemental attacks"): a standing cast
      // sounds its hue's cast clip — the same hue the cast
      // itself wears (castHueFor, the book's judging). A
      // fizzle loosed nothing and sounds nothing (it
      // returned above). Most workings land where they are
      // written and have no impact moment; the two that
      // strike home at a distance answer below — the
      // Blade's flight where it was aimed at a dark thing,
      // and the Shatter, whose pieces strike as it speaks.
      const castEl = castHueFor(castSpell);
      playElementSound(castEl, "cast");
      if (castSpell.engine === "shatter" && (res.hits ?? 0) > 0) playElementSound(castEl, "hit");
      // THE SINGLE BLADE'S DELIVERY (Nigel, 2026-10-24):
      // "instead of having the blade spawn where it was
      // clicked have it fly from the caster. to the click
      // target. if its the ground it sticks waiting for an
      // enemy to be clicked if its an enemy it flies right
      // into that enemy." The writing stands exactly as the
      // server wrote it — only its arrival is drawn: the
      // blade leaves the caster's standing point for the
      // cast target, and where a dark thing stands at the
      // aim, the flight's end is the dark thing itself.
      if (castSpell.engine === "blade" && res.id != null && tenderFig && targetTile && targetC) {
        const size = HEX_BASE_SIZE * tenderZoomRef.current;
        let tx = targetC.cx;
        let ty = targetC.cy;
        if (args.pointQ != null && args.pointR != null) {
          const dp = isoOffset(args.pointQ, args.pointR, size);
          const dc = isoOffset(targetTile.q, targetTile.r, size);
          tx = targetC.cx + (dp.px - dc.px);
          ty = targetC.cy + (dp.py - dc.py);
        }
        const aimQ = args.pointQ ?? targetTile.q;
        const aimR = args.pointR ?? targetTile.r;
        let mark: (typeof wanderers)[number] | null = null;
        let markDist = Infinity;
        for (const w of wanderers) {
          const d = (Math.abs(w.posQ - aimQ) + Math.abs(w.posQ + w.posR - aimQ - aimR) + Math.abs(w.posR - aimR)) / 2;
          if (d < markDist) { markDist = d; mark = w; }
        }
        if (mark && markDist <= 0.6) {
          const wt = tiles.find((t) => t.id === mark!.tileId);
          if (wt) {
            const base = tileCenterScreen(wt, tenderPanRef.current, tenderZoomRef.current);
            const dp = isoOffset(mark.posQ, mark.posR, size);
            const dc = isoOffset(wt.q, wt.r, size);
            tx = base.cx + (dp.px - dc.px);
            ty = base.cy + (dp.py - dc.py);
          }
        }
        pushBladeCastFlight(res.id, tenderFig.x, tenderFig.y, tx, ty);
        // Aimed at a dark thing, the Blade's flight ends
        // IN that thing: its element's hit sounds as the
        // flight arrives. Written into bare ground, the
        // cast alone sounds — the writing waits armed.
        if (mark && markDist <= 0.6) setTimeout(() => playElementSound(castHueFor(castSpell), "hit"), BLADE_CAST_MS);
      }
      showHexNotice(castSpell.engine === "heal"
        ? `${formName} mends ${res.healed ?? 0} HP — the binding light, at your word.`
        : castSpell.engine === "bats"
          ? `${formName} rises — the swarm hunts the strongest dark standing, and its bites find flesh past all armour.`
          : castSpell.engine === "holdrune"
            ? `${formName} forms above its quarry — when the crash falls, the hold begins.`
            : castSpell.engine === "shatter"
              ? `${formName} shatters over the dark — ${res.hits ?? 0} of its pieces strike home${res.felled ? ", and it falls" : ""}.`
        : castSpell.engine === "blade"
          ? `${formName} is written into the ground — it waits ARMED. Click a dark thing within two hexes of its ground and its blades will rise and spear down into it from above.`
          : castSpell.engine === "springleaf"
          ? `${formName} takes root — a grove of ${res.radiusHexes ?? 1} hexes' glow; its burst mends ${res.burst ?? 0} HP, and ${res.saplings ?? 0} saplings follow.`
          : castSpell.engine === "blackgate"
            ? (res.gateNodes != null
              ? `${formName} rises across your aim — a black wall in a T from where you stand, ${res.gateNodes} node${res.gateNodes === 1 ? "" : "s"} of ${res.wallHp ?? 0} HP. The dark cannot cross its ground while it stands; only when it falls does the road open.`
              : `${formName} rises before you, facing ${res.facing ?? "the way you face"} — an impassable black wall of ${res.wallHp ?? 0} HP. The dark cannot cross its ground while it stands; only when it falls does the road open.`)
          : castSpell.engine === "bulwark"
            ? `${formName} rises — ${res.shields ?? 0} shield${(res.shields ?? 0) === 1 ? "" : "s"} stand in a line across your aim, each with ${res.shieldHp ?? 0} HP. What strikes them is shoved back a tile.`
            : castSpell.kind === "ward"
            ? `${formName} rises across your aim — the Written Light stands in a line on your land, and the line is guarded.`
            : castSpell.engine === "shardrain"
            // SHARD RAIN'S OWN WORDS (Nigel's play report,
            // 2026-11-03): the cast speaks only what truly
            // stood under the rain. A fall means the dark
            // stood there — the old shared line ("the dark
            // and the curse take its harm") spoke of the
            // dark even when the rain had sprung on cursed
            // ground alone with no enemy under it; the rain
            // no longer springs there at all, and an empty
            // cast is spoken as what it is: a writing that
            // waits.
            ? res.sprung
              ? res.felled
                ? `${formName} FALLS as it is written — the sky opens, and the dark standing under it falls.`
                : res.purified
                  ? `${formName} FALLS as it is written — the dark under it takes the rain's harm, and the curse on that ground BREAKS.`
                  : `${formName} FALLS as it is written — the sky opens over the dark standing under it${(res.ground ?? 0) > 0 ? ", and the rain grinds the curse on its ground" : ""}.`
              : `${formName} is written into the ground — the rain waits for the dark to stand under it.`
            : res.purified
              ? `${formName} springs — and the curse on that ground BREAKS. The hex is yours.`
              : res.felled
                ? `${formName} springs — the dark standing on it falls.`
                : res.sprung
                  ? `${formName} springs as it is written — the dark and the curse take its harm.`
                  : `${formName} is written into the ground — it waits for the dark to stand on it.`);
      await refreshWorkings();
      void refreshEnergy();
    } catch (e) {
      // The refusal shows — and EVERY refusal keeps the
      // readied working, the purse's included (Nigel,
      // 2026-10-23 23:39, corrected 23:40): an empty purse
      // cannot pay that cast, so the cast is refused, but
      // poverty is not an un-readying — the working stays
      // readied in the hand, and a later tap casts it again
      // once the purse can pay. Other refusals (reach, the
      // gate) keep the mode too, as they always have.
      const msg = e instanceof Error ? e.message : "The casting would not take.";
      showHexNotice(msg);
    }
  };
  const handleCastTap = (tile: { id: number; cursed: number | boolean }, pt?: { q: number; r: number } | null) => {
    if (!castSpell) { showHexNotice("No working is readied — right-click and pick one from the wheel."); return; }
    // NO HEX-LOCK (Nigel, 2026-10-23 23:04; built
    // 2026-10-24): the tap's own POINT rides the cast —
    // the working lands where the player pointed, and the
    // distance from where they stand is the only gate.
    const pointArgs = pt ? { pointQ: pt.q, pointR: pt.r } : {};
    // BLACK GATE (Nigel, 2026-10-23 — Recovery R13; cast
    // in a T, 2026-10-24): the Gate is a ward, and wards
    // cast in a T — the tap's point is the crossbar's
    // centre, the server lays the wall across the
    // caster→point axis there. A tap carrying no point
    // (a figure's tap) names its hex, whose heart stands
    // as the point. The facing road stands only for casts
    // that carry a facing and no ground at all.
    if (castSpell.engine === "blackgate") { void doCastMap(pt ? { tileId: tile.id, ...pointArgs } : { tileId: tile.id }); return; }
    // The Springleaf is a binding by the book's filing, but
    // she is planted on GROUND, not cast on a body — the tap
    // casts her on her hex (Homeland Casting).
    if (castSpell.engine === "springleaf") { void doCastMap({ tileId: tile.id, ...pointArgs }); return; }
    if (castSpell.engine === "heal" || castSpell.kind === "binding") {
      const wounded = placements.filter((p) => p.tileId === tile.id).map((p) => {
        const a = tenderItems.find((x) => x.id === p.awakenedId);
        // The figure's wounds stand on her own row now (the
        // Token Strip, 2026-10-23): the mirror's local HP map
        // was this list's only writer, and it is retired — the
        // living battle writes field_placements.hp, and that
        // is the wound track every surface reads.
        return { id: p.awakenedId, name: p.name, hp: p.hp ?? a?.toughness ?? 0, max: a?.toughness ?? 0 };
      }).filter((x) => x.max > 0 && x.hp < x.max).sort((x, y) => (x.hp / x.max) - (y.hp / y.max));
      if (!wounded.length) { showHexNotice("No wounded Awokin stands on that hex."); return; }
      void doCastMap({ awakenedId: wounded[0].id });
      return;
    }
    if (castSpell.kind === "ward") {
      // WARDS CAST IN A T (Nigel, 2026-10-24 22:35): ONE
      // tap aims a ward completely — the tap's point sets
      // the ward's distance from the caster and the ward
      // stands centred there, its line running across the
      // caster→tap axis, its length set by the warding
      // level (the server lays the T). The two-tap anchor
      // and edge dance the wards once took is superseded
      // whole; a tap carrying no point (a figure's tap)
      // names its hex and the server reads its heart as
      // the point.
      void doCastMap({ tileId: tile.id, ...pointArgs });
      return;
    }
    if (castSpell.engine === "shatter") {
      const heldMs = castPressAtRef.current ? Math.max(0, Date.now() - castPressAtRef.current) : 0;
      void doCastMap({ tileId: tile.id, heldMs, ...pointArgs });
      return;
    }
    if (castSpell.engine === "blade") {
      // THE BLADE'S FACING RIDES THE CAST (Nigel, 2026-11-03;
      // the Black Gate's road): the Blade lies pointing away
      // from the caster — a direction the server reads off
      // the caster's stand and the tapped point. Written at
      // his own feet there is no such direction, and then
      // the figure's own facing answers: it rides the cast
      // so the server can swear to it in that one case.
      void doCastMap({ tileId: tile.id, ...pointArgs, ...(tenderFig?.dir ? { facing: tenderFig.dir } : {}) });
      return;
    }
    void doCastMap({ tileId: tile.id, ...pointArgs });
  };

  // ── MARCH ORDERS OBEYED (Nigel, 2026-10-22 — the
  // marching-orders spec): the wheel arms the order; the tap
  // on the land — or the dragged line — IS the order.
  // No quote, no confirm: the server's march verb is fired
  // at once and speaks any refusal itself. The company
  // muster keeps the quote era's assignment arithmetic
  // (nearest first, open ground preferred, each by its
  // own road) but fires it instead of showing it.
  const fireMarchOne = async (awakenedId: number, tileId: number, point?: { q: number; r: number }): Promise<boolean> => {
    // PREDICTION AT THE TAP (fix 3): the figure starts
    // walking toward the tapped ground at once; the
    // streamed place reconciles it, a refusal rolls it
    // back (orderPrediction.ts). The server's march road
    // remains the only authority over where it truly goes.
    const placement = placements.find((p) => p.awakenedId === awakenedId);
    const dest = tiles.find((t) => t.id === tileId);
    const fromTile = placement ? tiles.find((t) => t.id === placement.tileId) : undefined;
    // Prediction sets out from where the figure is DRAWN
    // now (the stream's current place) — a re-order
    // mid-road never predicts from the original standing
    // point and snaps the figure back (2026-12-25).
    const streamed = movementRef.current.at(`aw:${awakenedId}`, Date.now());
    const from = streamed ? { q: streamed.q, r: streamed.r }
      : placement && (placement as any).posQ != null && (placement as any).posR != null
      ? { q: (placement as any).posQ as number, r: (placement as any).posR as number }
      : fromTile ? { q: fromTile.q, r: fromTile.r } : null;
    const to = point ?? (dest ? { q: dest.q, r: dest.r } : null);
    if (from && to) orderPrediction.predictFigure(`aw:${awakenedId}`, from, to);
    try {
      await api.setMarch({ awakenedId, tileId, ...(point ? { posQ: point.q, posR: point.r } : {}) });
      return true;
    } catch (err) {
      orderPrediction.rollbackFigure(`aw:${awakenedId}`);
      showHexNotice(err instanceof Error ? err.message : "The march was refused.");
      return false;
    }
  };

  const musterAssignments = (ids: number[], destTile: TerritoryTile): { awakenedId: number; tileId: number }[] => {
    const openTiles = tiles.filter(t => !t.cursed);
    const candidates = [...openTiles].sort((a, b) =>
      hexDistanceAxial(a.q, a.r, destTile.q, destTile.r) - hexDistanceAxial(b.q, b.r, destTile.q, destTile.r) || a.id - b.id);
    const occupants = new Map<number, number>();
    for (const p of placements) {
      if (!p.marchPath) occupants.set(p.tileId, (occupants.get(p.tileId) ?? 0) + 1);
      else { const r = marchRoadOf(p); if (r.length) occupants.set(r[r.length - 1], (occupants.get(r[r.length - 1]) ?? 0) + 1); }
    }
    const assigned = new Map<number, number>();
    const leaving = new Map<number, number>();
    const out: { awakenedId: number; tileId: number }[] = [];
    for (const id of ids) {
      const p = placements.find(p => p.awakenedId === id);
      if (!p) continue; // a marcher re-orders from the hex it has reached (Nigel, 2026-12-16)
      // Open ground is a PREFERENCE, never a gate (THE
      // CROWDING GATE, Nigel 2026-10-18): the company still
      // spreads over the nearest open hexes while open
      // hexes last — and when every hex around the muster
      // point stands crowded, the nearest roaded hex takes
      // the figure all the same. Numbers tax the pace on
      // the server's reckoning; they refuse no one a place.
      const crowdOf = (tileId: number) => (occupants.get(tileId) ?? 0) - (leaving.get(tileId) ?? 0) + (assigned.get(tileId) ?? 0);
      let fallback: number | null = null;
      let settled = false;
      for (const cand of candidates) {
        if (cand.id !== p.tileId && !findRoadClient(p.tileId, cand.id)) continue;
        if (crowdOf(cand.id) >= 4) { if (fallback === null) fallback = cand.id; continue; }
        if (cand.id === p.tileId) { leaving.set(cand.id, (leaving.get(cand.id) ?? 0) + 1); }
        else {
          assigned.set(cand.id, (assigned.get(cand.id) ?? 0) + 1);
          leaving.set(p.tileId, (leaving.get(p.tileId) ?? 0) + 1);
          out.push({ awakenedId: id, tileId: cand.id });
        }
        settled = true;
        break;
      }
      if (!settled && fallback !== null) {
        if (fallback === p.tileId) { leaving.set(fallback, (leaving.get(fallback) ?? 0) + 1); }
        else {
          assigned.set(fallback, (assigned.get(fallback) ?? 0) + 1);
          leaving.set(p.tileId, (leaving.get(p.tileId) ?? 0) + 1);
          out.push({ awakenedId: id, tileId: fallback });
        }
      }
    }
    return out;
  };

  const fireGroupMarch = async (ids: number[], destTile: TerritoryTile) => {
    const orders = musterAssignments(ids, destTile);
    if (!orders.length) { showHexNotice("None of the company can march there — no road runs to it."); return; }
    // ORDERS FIRE TOGETHER (Nigel, 2026-12-19: "they are
    // not obeying immediately"): the company once marched
    // one POST at a time, each order waiting the last
    // one's whole round trip — under load a company of
    // twelve took twelve server waits to obey one tap.
    // The line spread already fired in parallel; the
    // muster now does the same, and the tap is answered
    // in the same breath it is given.
    showHexNotice("The company takes the order…");
    const results = await Promise.all(orders.map((o) => fireMarchOne(o.awakenedId, o.tileId)));
    const marched = results.filter(Boolean).length;
    await refreshMarching();
    if (marched) showHexNotice(`The company marches — ${marched} on the road, each at their own pace.`);
  };

  // The line spread (Nigel, 2026-10-23): the selection
  // stands EVENLY along the dragged line — figure i takes
  // the i-th even point of the segment AS ITS OWN STANDING
  // POINT, sent whole to the march verb. The road is found
  // to the hex the point falls in; the point itself is
  // never rounded to that hex's centre — when the road
  // ends, the figure stands where the blip stood. No
  // count refuses a place on the line (the Crowding Gate
  // taxes a crowd with pace, not with refusal).
  const fireFreehandMarch = async (ids: number[], path: { x: number; y: number }[]) => {
    const members = ids
      .map(id => placements.find(p => p.awakenedId === id))
      .filter((p): p is FieldPlacement => !!p);
    if (!members.length || !path.length) { showHexNotice("None of the company can take the line."); return; }
    const n = members.length;
    // Blips evenly along the drawn path's true length —
    // a curve spreads the company along the curve.
    const segLens: number[] = [];
    let total = 0;
    for (let k = 1; k < path.length; k++) {
      const d = Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y);
      segLens.push(d); total += d;
    }
    const atFrac = (f: number) => {
      if (!total) return path[path.length - 1];
      let want = f * total;
      for (let k = 0; k < segLens.length; k++) {
        if (want <= segLens[k] || k === segLens.length - 1) {
          const u = segLens[k] > 0 ? Math.min(1, want / segLens[k]) : 1;
          return { x: path[k].x + (path[k + 1].x - path[k].x) * u, y: path[k].y + (path[k + 1].y - path[k].y) * u };
        }
        want -= segLens[k];
      }
      return path[path.length - 1];
    };
    const pts = members.map((_, i) => n === 1 ? path[path.length - 1] : atFrac(i / (n - 1)));
    const results = await Promise.all(members.map(async (p, i) => {
      const pt = pts[i];
      const point = screenToAxial(pt.x, pt.y, pan, zoom);
      const dest = tiles
        .map(t => { const c = tileCenterScreen(t, pan, zoom); return { t, d: Math.hypot(c.cx - pt.x, c.cy - pt.y) }; })
        .sort((x, y) => x.d - y.d)[0]?.t;
      if (!dest || dest.id === p.tileId) return false;
      return fireMarchOne(p.awakenedId, dest.id, point);
    }));
    await refreshMarching();
    const marched = results.filter(Boolean).length;
    if (marched) showHexNotice(`The line is taken — ${marched} on the road, spread along the drawn line.`);
  };
  const fireLineMarch = async (ids: number[], a: { x: number; y: number }, b: { x: number; y: number }) =>
    fireFreehandMarch(ids, [a, b]);

  // ── MARCH IS THE DEFAULT (Nigel, 2026-11-15): with an
  // Awoken chosen, the right hand's release on the land IS
  // its march order — it sets off at once for the clicked
  // ground. No wheel, no orders bar, no confirm: the
  // ordering hand is new, the march verb beneath it is the
  // standing one, unchanged. The clicked point is the
  // intent: where that ground cannot be stood on — cursed,
  // full, or no road runs to it — the order lands on the
  // closest own ground the roads DO reach; where no road
  // runs toward it at all, the order is refused in plain
  // words. Returns false only when no chosen one stands on
  // the field, so the click keeps its older meaning (the
  // wheel) in that case alone.
  // THE WHOLE SELECTION (Nigel, 2026-11-15 22:43: "if
  // multiple awokin are selected all of those awokin begin
  // moving at the same time"): the order goes to EVERY
  // chosen one from the one release — the clicked ground
  // is the company's order point, each one's destination
  // reckoned against it in turn with the crowd filling as
  // each order lands, so a company larger than a hex
  // holds (four, counting inbound) spreads to the nearest
  // ground around the point. Starts are simultaneous;
  // arrivals differ by each walker's distance and pace,
  // as the march law already reckons. A chosen one with
  // no road toward the point is refused its part of the
  // order in plain words; the rest still march.
  const orderRightClickMarch = (ids: number[], pt: { x: number; y: number }): boolean => {
    const chosen = ids
      .map(id => placements.find(x => x.awakenedId === id))
      .filter((pl): pl is NonNullable<typeof pl> => !!pl);
    if (chosen.length === 0) return false;
    // The clicked tile: the nearest tile heart to the
    // released point — the line march's own reckoning for
    // free points.
    const clicked = tiles
      .map(t => { const c = tileCenterScreen(t, pan, zoom); return { t, d: Math.hypot(c.cx - pt.x, c.cy - pt.y) }; })
      .sort((a, b) => a.d - b.d)[0]?.t;
    if (!clicked) return true; // no ground under the hand at all: the click is spent
    // The crowd on a hex, in the muster's own reckoning:
    // standing figures count where they stand; marchers
    // count where their road ends. Each order laid in
    // this release counts its destination at once, so
    // the company spreads by the standing capacity as
    // the reckoning fills it.
    const occupants = new Map<number, number>();
    for (const pl of placements) {
      if (!pl.marchPath) occupants.set(pl.tileId, (occupants.get(pl.tileId) ?? 0) + 1);
      else { const r = marchRoadOf(pl); if (r.length) occupants.set(r[r.length - 1], (occupants.get(r[r.length - 1]) ?? 0) + 1); }
    }
    const crowdOf = (tileId: number) => occupants.get(tileId) ?? 0;
    // One chosen one's destination against the clicked
    // point: the point itself when it is open ground with
    // room and a road; else the closest own ground the
    // roads reach — open hexes by distance from the
    // clicked ground, a road the first law, room the
    // preference — and a crowded roaded hex still answers
    // when nothing emptier can, exactly as the muster
    // reckons it (the Crowding Gate taxes the pace; it
    // refuses no one a place). Null where no road runs
    // toward the point at all.
    const destOf = (p: (typeof chosen)[number]): number | null => {
      if (clicked.id === p.tileId) return p.tileId;
      if (!clicked.cursed && crowdOf(clicked.id) < 4 && findRoadClient(p.tileId, clicked.id)) {
        occupants.set(clicked.id, crowdOf(clicked.id) + 1);
        return clicked.id;
      }
      const candidates = tiles
        .filter(t => !t.cursed)
        .sort((a, b) => hexDistanceAxial(a.q, a.r, clicked.q, clicked.r) - hexDistanceAxial(b.q, b.r, clicked.q, clicked.r) || a.id - b.id);
      let fallback: number | null = null;
      for (const cand of candidates) {
        if (!findRoadClient(p.tileId, cand.id)) continue;
        if (crowdOf(cand.id) >= 4) { if (fallback === null) fallback = cand.id; continue; }
        if (fallback === null || crowdOf(fallback) >= 4) fallback = cand.id;
        break;
      }
      const destId = fallback;
      if (destId !== null && destId !== p.tileId) occupants.set(destId, crowdOf(destId) + 1);
      return destId;
    };
    const plans = chosen.map(p => ({ p, destId: destOf(p) }));
    const refused = plans.filter(pl => pl.destId === null).map(pl => pl.p.name);
    const movers = plans.filter(pl => pl.destId !== null && pl.destId !== pl.p.tileId);
    if (movers.length === 0) {
      if (refused.length > 0) { showHexNotice("No road runs there — the ground itself bars the way."); return true; }
      // No one moves and no one is refused: every chosen
      // one already stands at the closest ground there is.
      if (chosen.length === 1) {
        showHexNotice(clicked.id === chosen[0].tileId
          ? `${chosen[0].name} already stands there.`
          : `${chosen[0].name} already stands as close as the roads run.`);
      } else {
        showHexNotice("The company already stands as close as the roads run.");
      }
      return true;
    }
    // ALL the orders issue from this one release, in the
    // same breath — the company steps off together; the
    // roads sort out who arrives when.
    void (async () => {
      const results = await Promise.all(movers.map(pl => fireMarchOne(pl.p.awakenedId, pl.destId!)));
      await refreshMarching();
      if (results.some(Boolean)) {
        showHexNotice(refused.length > 0
          ? `On the road — each figure at its own pace. No road runs for ${refused.join(", ")}.`
          : "On the road — each figure at its own pace.");
      }
    })();
    return true;
  };

  const readyColumnAt = (tile: any, tap?: { colI?: number; colJ?: number } | null) =>
    tap?.colI != null && tap?.colJ != null
      ? (tile.columns ?? []).find((c: any) => c.i === tap.colI && c.j === tap.colJ && c.ready)
      : undefined;

  const handleHexTap = async (tile: { id: number; cursed: number | boolean }, pt?: { q: number; r: number; colI?: number; colJ?: number } | null) => {
    if (bandJustClosed()) return; // a drag just ended here — it was a choosing, not a tap
    // Every hex tap names its tile over the energy orb (Nigel,
    // 2026-11-12): the tile card stands there with the hex's
    // attunement — and, for cursed ground, its curse health and
    // thorns. The armed flows below keep their taps exactly as
    // they stood; the card is information added, never a step.
    // SUMMON COMPANY WAITS FOR ITS TARGET (Nigel,
    // 2026-12-27): this ground tap is the muster point.
    // Ground that cannot hold a summoning refuses briefly
    // and the waiting stands; lawful ground calls the
    // whole company there through the server's one road.
    if (summonCompanyFor) {
      const armed = summonCompanyFor;
      // The muster point is the ground under the pointer —
      // the same axial the ghost ring verdicts — not the
      // column pick, which can name a neighbouring tile
      // whose crown overhangs the point.
      const groundTile = pt ? (() => {
        let q = Math.round(pt.q), r = Math.round(pt.r);
        const s2 = Math.round(-pt.q - pt.r);
        const dq = Math.abs(q - pt.q), dr = Math.abs(r - pt.r), ds = Math.abs(s2 + pt.q + pt.r);
        if (dq > dr && dq > ds) q = -r - s2; else if (dr > ds) r = -q - s2;
        return tiles.find(t => t.q === q && t.r === r);
      })() : undefined;
      const gt = (groundTile ?? tiles.find(t => t.id === tile.id)) as any;
      if (!gt || (gt.z ?? 0) !== 0 || (gt.buildStage ?? 0) === 1) {
        showHexNotice("That ground cannot hold a summoning — name standing land. Esc or right-click cancels.", true);
        return;
      }
      cancelSummonCompany(false);
      void (async () => {
        try {
          const r = await api.summonCompany({ companyId: armed.id, tileId: gt.id, q: pt?.q, r: pt?.r });
          await refreshTerritory();
          await refreshEnergy();
          const landed = r.results.filter(x => x.summoned).map(x => x.name);
          const faltered = r.results.filter(x => x.faltered).map(x => x.name);
          const already = r.results.filter(x => x.already).map(x => x.name);
          const words: string[] = [];
          if (landed.length) words.push(`${armed.name} answers — ${landed.join(", ")} stand at the muster point.`);
          if (already.length) words.push(`${already.join(", ")} already stand on the field.`);
          if (faltered.length) words.push(`The call falters for ${faltered.join(", ")} — the price is spent, and nothing stands.`);
          if (r.stopped) words.push(r.stopped);
          showHexNotice(words.join(" ") || `${armed.name} is called.`, true);
          // Selection is the company after (Nigel's law for
          // orders): its fielded members stand chosen.
          const fieldedIds = r.results.filter(x => x.summoned || x.already).map(x => x.awakenedId);
          setSelectedCompany({ id: armed.id, name: armed.name, memberIds: armed.memberIds });
          setSelectedAwoken(null);
          setSelectedGroup(fieldedIds);
          (window as unknown as Record<string, unknown>).__summonCompanyLast = r;
        } catch (err) {
          showHexNotice(err instanceof Error ? err.message : "The company would not answer.", true);
        }
      })();
      return;
    }
    setOrbInfo({ kind: "tile", tileId: tile.id, colI: pt?.colI, colJ: pt?.colJ });
    // The 3D seat's tap point may name the tiny column under
    // the tap — the attune pour then lands at column grain
    // (Amendment 24); the flat face's taps name none.
    if (attuneElement) { void handleAttuneTap(tile, undefined, pt); return; }
    if (castMode && castSpellKey) {
      // THE SHADE UNDER THE TAP (target profiles, Nigel
      // 2026-10-24): a ground tap whose point names a dark
      // thing — one within half a hex of the tapped point,
      // the measure the foe-naming casts read by, or one
      // filed under the tapped hex — names an ENEMY in the
      // tap's own intent: while a written Blade stands
      // armed it springs on that dark FIRST, no matter what
      // is readied, and only a spring that could not answer
      // (beyond its two-hexes reach — its refusal held
      // silent on this road) lets the cast proceed on the
      // same ground: casting AT a dark's ground, the Blade
      // written beneath its feet or the Hold Rune naming
      // it, is the standing road this preserves.
      const shade = shadeUnderTap(tiles.find((t) => t.id === tile.id) ?? tile, pt);
      if (shade && bladeStandsArmed()) {
        const r = await attemptLooseBlade(shade);
        if (r.loosed) return;
      }
      handleCastTap(tile, pt); return;
    }
    // MARCHING ISLANDS (Nigel, 2026-11-09): the armed island
    // order takes this tap as its destination — the server
    // quotes it whole (the gate, the road, the pace the
    // three factors reckon, the price) and the quote stands
    // in the march bar until the Tender confirms. A refusal
    // speaks in plain words and the order stays armed.
    if (islandMarchFor !== null) {
      const awId = islandMarchFor;
      void (async () => {
        try {
          const q = await api.quoteIslandMarch({ awakenedId: awId, tileId: tile.id });
          setIslandQuote(q);
        } catch (err) {
          showHexNotice(err instanceof Error ? err.message : "The island march was refused.");
        }
      })();
      return;
    }
    // THE MOON SHROOM (Nigel, 2026-11-10): the armed channel
    // order takes this tap as the shroom's ground — the
    // channel begins at once, and the shroom sprouts there
    // if none stands. A refusal speaks in plain words and
    // the order stays armed, as the island's does.
    if (moonShroomFor !== null) {
      const awId = moonShroomFor;
      void (async () => {
        try {
          await api.startMoonShroomChannel({ awakenedId: awId, tileId: tile.id });
          setMoonShroomFor(null);
          await refreshMarching();
          const lead = placements.find(p => p.awakenedId === awId);
          showHexNotice(`${lead?.name ?? "The Awoken"} channels — a Moon Shroom rises on that ground while the channel runs.`);
        } catch (err) {
          showHexNotice(err instanceof Error ? err.message : "The channel was refused.");
        }
      })();
      return;
    }
    // THE RUNE (Nigel, 2026-11-10): the armed channel order
    // takes this tap as the Rune's ground — a raising begins
    // there if none stands (its 400 Shadow Matter paid as it
    // begins), and the channel joins it either way. A
    // refusal speaks in plain words and the order stays
    // armed, as the island's does.
    if (runeFor !== null) {
      const awId = runeFor;
      void (async () => {
        try {
          const r = await api.startRuneChannel({ awakenedId: awId, tileId: tile.id });
          setRuneFor(null);
          await refreshMarching();
          const lead = placements.find(p => p.awakenedId === awId);
          showHexNotice(r.beganRaising
            ? `The raising begins — 400 Shadow Matter leaves the hoard, and ${lead?.name ?? "the Awoken"} channels the Rune upward.`
            : `${lead?.name ?? "The Awoken"} joins the Rune's channel — its rising quickens.`);
        } catch (err) {
          showHexNotice(err instanceof Error ? err.message : "The channel was refused.");
        }
      })();
      return;
    }
    // CUT (Nigel, 2026-12-06): the armed Cut order takes this
    // tap as the stack to sever — one call, and the peak is
    // cut and held aloft (Amendment 15: the act happens at
    // the tap, no confirmation). A refusal speaks in plain
    // words and the order stays armed.
    if (cutFor !== null) {
      const awId = cutFor;
      void (async () => {
        try {
          const r = await api.cutPeak({ awakenedId: awId, tileId: tile.id });
          setCutFor(null);
          await refreshTerritory();
          showHexNotice(`The peak is severed — ${r.severed} hex-worths of rock hang above its holder, held on your energy. Throw it from the holder's orders.`);
        } catch (err) {
          showHexNotice(err instanceof Error ? err.message : "The cut was refused.");
        }
      })();
      return;
    }
    // THROW THE PEAK (Nigel, 2026-12-06): the armed Throw
    // order takes this tap as the landing point — one call,
    // and the peak flies, shatters and settles where it lands
    // (Amendment 19). A refusal speaks in plain words and the
    // order stays armed.
    if (peakThrowFor !== null) {
      const awId = peakThrowFor;
      void (async () => {
        try {
          const r = await api.throwPeak({ awakenedId: awId, tileId: tile.id });
          setPeakThrowFor(null);
          await refreshTerritory();
          const words: string[] = [`The peak lands — ${r.harm} harm across the ground it struck.`];
          if (r.felled.length) words.push(`${r.felled.length} of the dark ${r.felled.length === 1 ? "is" : "are"} crushed.`);
          if (r.buried.length) words.push(`${r.buried.length} ${r.buried.length === 1 ? "survivor lies" : "survivors lie"} buried in the rubble.`);
          if (r.ownHurt.some(o => o.felled)) words.push("One of your own was caught under it and dispersed.");
          words.push("The rubble stands as a hill.");
          showHexNotice(words.join(" "));
        } catch (err) {
          showHexNotice(err instanceof Error ? err.message : "The throw was refused.");
        }
      })();
      return;
    }
    // THE SHRUB (Nigel, 2026-11-10): the armed Shrub order
    // takes this tap as the shrub's ground — one call opens
    // the channel, and the shrub begins its emergence under
    // the channeler's hands. A refusal speaks in plain
    // words and the order stays armed.
    if (shrubFor !== null) {
      const awId = shrubFor;
      void (async () => {
        try {
          await api.startShrubChannel({ awakenedId: awId, tileId: tile.id });
          setShrubFor(null);
          await refreshTerritory();
          showHexNotice("The channel opens — the Shrub begins to rise. Three minutes of channeling grows it full.");
        } catch (err) {
          showHexNotice(err instanceof Error ? err.message : "The channel was refused.");
        }
      })();
      return;
    }
    // THE POURED DRAUGHT (Dark Builds, Build 2 — Alchemy):
    // a draught armed in the bag takes this tap as its mark
    // — the tile itself, or (for the Mending) the Awoken
    // standing on it, whom the server names from the tile.
    // A refusal speaks in plain words and the draught stays
    // armed, as the channels' orders do.
    if (potionFor !== null) {
      const draught = potionFor;
      void (async () => {
        try {
          const r = await api.usePotion({ itemKey: draught.itemKey, tileId: tile.id });
          setPack(r.pack);
          setPotionFor(null);
          await refreshTerritory();
          showHexNotice(`The ${draught.name} is poured.`);
        } catch (err) {
          showHexNotice(err instanceof Error ? err.message : "The draught would not pour.");
        }
      })();
      return;
    }
    if (pendingMarch) {
      // THE ORDER OBEYS (Nigel, 2026-10-22): the wheel armed
      // the march; this tap IS the order — fired at once, no
      // quote, no confirm. A refusal speaks and the order
      // stays armed for another tap.
      const ids = pendingMarch.ids;
      const destTile = tiles.find(t => t.id === tile.id);
      if (!destTile) { showHexNotice("That ground is not on the field."); return; }
      if (ids.length === 1) {
        const p = placements.find(x => x.awakenedId === ids[0]);
        if (p && p.tileId === tile.id) { showHexNotice(`${p.name} already stands there.`); setPendingMarch(null); return; }
        if (!p || !findRoadClient(p.tileId, tile.id)) { showHexNotice("No road runs there — the ground itself bars the way."); return; }
        void (async () => {
          if (await fireMarchOne(ids[0], tile.id)) {
            setPendingMarch(null);
            await refreshMarching();
            showHexNotice("On the road — each figure at its own pace.");
          }
        })();
        return;
      }
      void (async () => { await fireGroupMarch(ids, destTile); setPendingMarch(null); })();
      return;
    }
    // LEFT-CLICK MAP DESELECTS (Nigel, 2026-12-26): a
    // plain tap on the ground with a company (or any
    // choosing) standing and nothing armed deselects it
    // whole — orders ride the right hand now. The tile's
    // own card above still stands; armed flows above and
    // below keep their taps exactly as they stood.
    {
      const chosenIds = selectedAwoken !== null ? [selectedAwoken] : selectedGroup;
      const armed = attuneElement || castMode || purifyTargeting || moveTargeting ||
        patrolSettingFor !== null || islandMarchFor !== null || moonShroomFor !== null ||
        runeFor !== null || shrubFor !== null || cutFor !== null || peakThrowFor !== null ||
        potionFor !== null || terraformMode || tenderTerraformArmed || selectedBuilding;
      if ((chosenIds.length || selectedCompany) && !armed) {
        setSelectedAwoken(null);
        setSelectedGroup([]);
        setSelectedCompany(null);
        setOrdersWheel(null);
      }
    }
    // THE BUILDING SYSTEM: a tap on a work under construction
    // opens its card — the pours are given there, never by the
    // road. (Armed modes above have already claimed their taps.)
    {
      const bt = tiles.find(t => t.id === tile.id);
      const bs = (bt as any)?.buildStage ?? 0;
      if (bt && bs >= 1 && bs <= 4 && !selectedBuilding && !purifyTargeting && !moveTargeting) {
        openBuildTile(bt.id);
        return;
      }
    }
    if (patrolSettingFor !== null) {
      // Laying a patrol road: taps name waypoints, nothing else.
      const homeId = placements.find(p => p.awakenedId === patrolSettingFor)?.tileId;
      if (tile.id === homeId) { showHexNotice("That is the patrol's home — the road begins and ends there on its own."); return; }
      if (patrolDraft.includes(tile.id)) { showHexNotice("That hex is already on the road."); return; }
      if (patrolDraft.length >= 8) { showHexNotice("A patrol road holds at most eight waypoints."); return; }
      setPatrolDraft(d => [...d, tile.id]);
      return;
    }
    if (selectedBuilding && !tile.cursed) {
      setPendingTile(tile.id);
      setSelectedBuilders([]);
      setTargetHexId(null);
      clearHexConfirm();
    } else if (purifyTargeting && selectedAwoken !== null) {
      if (touchMode) raiseHexConfirm("purify", tile.id);
      else { setTargetHexId(tile.id); handlePurifyOrder(tile.id); }
    } else if (moveTargeting && selectedAwoken !== null) {
      if (touchMode) raiseHexConfirm("move", tile.id);
      else { setTargetHexId(tile.id); handleMove(tile.id); }
    }
    // THE TAP IS NOT A ROAD (Nigel, 2026-11-03): a plain tap on
    // open ground used to leave a tap-road here — the fall-through
    // set tenderTargetRef to the tapped hex's centre, the stride
    // glided his body to it, and reportTenderAnchor wrote the new
    // stand to the server (setTenderTile) as he crossed. Struck:
    // clicking the map never moves the Tender. His body answers
    // the keys, the controller's pad and the leap alone, and
    // every armed flow above keeps its own tap exactly as it
    // stood — a tap that reaches this line unclaimed does nothing.
  };

  const handleDefend = async () => {
    // Always ensure wave data — create a default if fetch fails
    let w = wave;
    if (!w) {
      try {
        w = await api.getWave();
        setWave(w);
      } catch (e) {
        console.error("Failed to get wave, using default", e);
        // Default wave: wave 1, 7 Fray
        w = { waveNumber: 1, wavesDefeated: 0, frayCount: 7, unravelers: 0, totalPower: 7 };
        setWave(w);
      }
    }
    // The target is read from the land itself (the Columns pass,
    // 2026-10-17): getWaveTarget is retired — the Unraveling strikes
    // a standing edge of the light, picked here the way the
    // Battleground's own fallback always could.
    const nonBastion = tiles.filter(t => !(t.q === 0 && t.r === 0) && !t.cursed);
    const pick = nonBastion.length
      ? nonBastion[Math.floor(Math.random() * nonBastion.length)]
      : tiles.find(t => t.q === 0 && t.r === 0);
    if (pick) {
      setWaveTarget({
        tile: { id: pick.id, q: pick.q, r: pick.r },
        defenderIds: placements.filter(p => p.tileId === pick.id).map(p => p.awakenedId),
      });
      setShowTargetMap(true);
    } else {
      setWaveTarget(null);
      setShowBattleground(true);
    }
  };

  const handleTargetConfirmed = () => {
    // Phase 2: Open the battleground with the target's defenders
    setShowTargetMap(false);
    setShowBattleground(true);
  };

  /** Hex distance for range calculations. */
  const hexDist = (a: { q: number; r: number }, b: { q: number; r: number }) => {
    return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
  };

  /** Refresh map + wave state from the server after a resolution. */
  const refreshAfterResolution = async () => {
    try {
      await refreshTerritory();
    } catch (e) { console.error("Territory refresh after resolution failed", e); }
    try {
      const w = await api.getWave();
      setWave(w);
    } catch (e) { console.error("Wave refresh after resolution failed", e); }
    await refreshEnergy();
    onUpdate();
  };

  // Called when victory is detected — before the victory screen opens.
  // The guard marks the battle resolved at detection, so handleBattleEnd,
  // which runs when the screen's buttons are pressed, does not resolve
  // the same victory twice. (A boss fight once resolved HERE, through
  // resolveBossBattle — the boss battle mode is abolished, Nigel
  // 2026-10-24, and its resolution path is gone with it.)
  const handleVictoryDetected = async (survivors: number[] = [], grim?: { grimState: { id: number; hp?: number; stops?: number; charges?: number; spent?: boolean }[]; grimEnergy: number }) => {
    if (battleResolvedRef.current) return;
    battleResolvedRef.current = true;
  };

  const handleBattleEnd = async (result: { victory: boolean; survivors: number[]; continueWave?: boolean; bonusTileId?: number; grimState?: { id: number; hp?: number; stops?: number; charges?: number; spent?: boolean }[]; grimEnergy?: number }) => {
    setShowBattleground(false);
    battleResolvedRef.current = false; // reset for next battle
    // (The wave-pull battle that once resolved separately
    // here is struck whole with its mode — Nigel,
    // 2026-11-15: the 15% battle mode is removed entirely.
    // Every battle that ends on this face now resolves
    // through the one road below.)
    // Column battles on this face are retired (the Token
    // Strip, 2026-10-23): a landed column's force stands on
    // the land as wanderers and is fought there; a column
    // beaten at the Table resolves through the Table's own
    // reckoning (defeatIncursion / failIncursion in table.ts).
    if (!wave) return;
    try {
      // Always resolve with the real survivor list so XP and deeds are granted
      const battleRes = await api.resolveBattle({
        victory: result.victory,
        waveNumber: wave.waveNumber,
        survivorIds: result.survivors,
        continueWave: result.continueWave,
        targetTileId: waveTarget?.tile?.id,
        grimState: result.grimState,
        grimEnergy: result.grimEnergy,
      });
      if (battleRes.bonusEligible && battleRes.bonusEligible.length > 0) {
        setBonusTiles(battleRes.bonusEligible);
      }
      // Claim the picked bonus tile if one was chosen
      if (result.bonusTileId) {
        try {
          await api.claimBonusTile({ tileId: result.bonusTileId });
        } catch (e) { console.error("Bonus tile claim failed", e); }
        setBonusTiles([]);
      }
      await refreshTerritory();
      const w = await api.getWave();
      setWave(w);
      await refreshEnergy();
      onUpdate();
    } catch (e) {
      console.error("Battle resolve failed", e);
    }
  };

  const courtMarks = useCourtMarks();
  const isCourt = (a: Awakened) => courtMarks.championId === a.id || courtMarks.housedIds.has(a.id);

  // Helper: get dominant element from Awoken layers (simplified)
  const getDominantElement = (awoken: Awakened): string => {
    // TODO: detect from piece names; default to neutral for now
    return "neutral";
  };

  // The old 13-minute attunement countdown is retired (Nigel,
  // 2026-10-15): it counted toward a ghost — the legacy server block
  // that flipped neutral tiles by name-guessing, now removed. The
  // land's attunement is read where the real engine speaks: the
  // tile's own seal badge (bank ETA) and its stack bar (trays).
    // The empty state is the first seed's step above — the
    // Tutorial overlay teaches; it never claimed ground.
    // Simple grid layout for now; parallax via row scaling
  // Project a point from the tilted map plane to screen coordinates.
  // The map container has: perspective(900px) rotateX(32deg), origin at center 60%.
  const projectTilted = (cx: number, cy: number, viewW: number, viewH: number) => {
    const theta = 40 * Math.PI / 180;
    const ox = viewW / 2, oy = viewH * 0.6;
    const dy = cy - oy;
    const y1 = dy * Math.cos(theta);
    const z = dy * Math.sin(theta);
    const scale = 900 / (900 - z);
    return {
      x: ox + (cx - ox) * scale,
      y: oy + y1 * scale,
      scale,
    };
  };
  const tiltPoint = (x: number, y: number) => projectTilted(x, y, 500, 340);

  // ── Orders anchors (Nigel, 2026-10-18): the stance picker and the
  // march / company / patrol bars hang BELOW the figure they command
  // — under its feet, on the map — instead of above the Awoken or in
  // the fixed strip behind the deck hand. The anchor re-derives the
  // field render's own geometry (tilePos lives inside renderGrid, so
  // the iso math is walked again here, step for step): the figure's
  // standing point on its hex, the ground line its feet stand on (growth
  // rises UP from that line, so the feet do not move with level),
  // the tray lift, and the field layer's cursed/purified lift. A
  // warden out on a road is anchored at its post, as the picker has
  // always anchored there.
  const ORDER_GAP = 8; // viewBox units of air between feet and orders
  const ordersAnchorBelow = (p: FieldPlacement): { x: number; y: number } | null => {
    const tile = tiles.find(t => t.id === p.tileId);
    if (!tile) return null;
    const size = HEX_BASE_SIZE * zoom;
    const TRAY_LIFT = Math.round(size * 0.2);
    const { px, py } = isoOffset(tile.q, tile.r, size);
    const cx = 250 + px + pan.x;
    const cy = 170 + py + pan.y - (Math.max(1, tile.height || 1) - 1) * TRAY_LIFT;
    // The figure's own standing point (Nigel, 2026-10-23):
    // the bar hangs below the feet the figure actually
    // stands on — its stored free point, read through the
    // same iso delta as the render reads it.
    const dp = p.posQ != null && p.posR != null ? isoOffset(p.posQ, p.posR, size) : null;
    const dc = isoOffset(tile.q, tile.r, size);
    const fx = dp ? cx + (dp.px - dc.px) : cx;
    const fy = dp ? cy + (dp.py - dc.py) : cy;
    const awScale = 0.8 + zoom * 0.5;
    const feetY = fy + (20 * awScale) / 2 + (tile.cursed ? 0 : -5);
    return { x: fx, y: feetY + ORDER_GAP };
  };
  const anchorPct = (pt: { x: number; y: number } | null) =>
    pt ? { xPct: (pt.x / 500) * 100, yPct: (pt.y / 340) * 100 } : null;
  const placementOf = (id: number | null) =>
    id !== null ? placements.find(p => p.awakenedId === id) ?? null : null;

  const patrolPlacementForAnchor = placementOf(patrolSettingFor);
  const patrolAnchor = useClampedAnchor(
    patrolPlacementForAnchor ? anchorPct(ordersAnchorBelow(patrolPlacementForAnchor)) : null,
  );

  // The globe feeds the chosen warden (Nigel, 2026-10-18): feeding
  // left the individual Awoken screens; the energy globe houses it,
  // 10✦ at a time, through the same feedEnergy law — and refusals
  // speak through the hex notice, as the picker's messages read.
  const feedTarget = selectedAwoken !== null && placements.some(p => p.awakenedId === selectedAwoken)
    ? tenderItems.find(a => a.id === selectedAwoken) ?? null
    : null;
  const handleGlobeFeed = async () => {
    if (!feedTarget || selectedAwoken === null) return;
    const amt = 10;
    if (energy < amt) {
      showHexNotice(`Feeding ${feedTarget.name} takes ${amt}✦ — the globe holds ${energy}✦.`);
      return;
    }
    try {
      const r = await api.feedEnergy({ awakenedId: selectedAwoken, energy: amt });
      setEnergy(e => Math.max(0, e - amt));
      setOrbBump(b => b + 1);
      onUpdate();
      showHexNotice(r.leveledUp
        ? `${feedTarget.name} fed ${amt}✦ → +${r.xpGain} XP. Level ${r.newLevel}!${r.statPointsGained ? ` +${r.statPointsGained} stat point${r.statPointsGained > 1 ? "s" : ""}.` : ""}`
        : `${feedTarget.name} fed ${amt}✦ → +${r.xpGain} XP.`);
    } catch (e) {
      showHexNotice(e instanceof Error ? e.message : "Feeding failed");
    }
  };

  // Render hex grid with mathematical perspective tilt.
  // Hex tiles are tilted (landscape view), Awoken are projected to the tilted
  // positions but drawn upright (not skewed).
  // THE TERRAIN SPLIT's cache and key (the smooth glide,
  // rung 1, 2026-11-11): takeTerrainFaces returns the CACHED
  // element array when the key is unchanged — the identical
  // object, which is what makes React skip the whole tile
  // subtree on a figures-only tick — and stores the fresh
  // array when the key moves. The key names every input the
  // tile faces read: the land's own state by identity (a new
  // snapshot is a new array; an unchanged one is the same
  // object), the camera, the art, and the island marches
  // (marching land moves its faces). The clocks, the
  // wanderers, the Tender's figure and the frame census are
  // deliberately ABSENT: they move figures, not land.
  const terrainCacheRef = useRef<{ key: string; faces: ReactNode } | null>(null);
  const terrainKeySeqRef = useRef(0);
  const takeTerrainFaces = (key: string, faces: ReactNode): ReactNode => {
    const cache = terrainCacheRef.current;
    if (cache && cache.key === key) return cache.faces;
    terrainCacheRef.current = { key, faces };
    return faces;
  };
  // THE CACHE KEY NAMES THE LAND, NOT THE FRAME (Nigel,
  // 2026-12-18: "the 2d images are the biggest culprit for
  // disappearing and reappearing"): frameId stood in this
  // key, and frameId bumps on ANY snapshot slice change —
  // so the whole tile-image subtree rebuilt on every read
  // (2.8 s, 500 ms in battle), defeating the cache it was
  // meant to serve. The faces read tiles, terrain art,
  // warding, the fire-aspect face, zoom (screen-constant
  // marks divide by it) and marching islands' drift — those
  // stand in the key, nothing else. Pan rides the camera
  // transform outside the faces and needs no rebuild.
  const terrainCacheKey = [
    tiles, terrainArt, warding, fireAspectImg ?? "", zoom,
    islandMarches.length ? marchNow : 0, islandMarches,
  ].map(v => (typeof v === "object" && v !== null ? `#${(v as any).__glideId ?? ((v as any).__glideId = ++terrainKeySeqRef.current)}` : String(v))).join("|");
  const renderGrid = () => {
    // THE CAMERA (the flicker fix, Nigel 2026-10-23: "get the map
    // to stop flickering when its being moved"). The land is drawn
    // ONCE in stable land coordinates — hex size at the base 54,
    // no pan inside any tile's geometry — and the whole picture
    // rides on ONE transform carried by the two camera groups in
    // the return below (tile art behind the hit layer, everything
    // else in front of it). A pan or zoom therefore MOVES the
    // finished picture instead of repainting every tile at a new
    // place each frame: between state redraws the browser only
    // re-composites the moved layer, and the seams never re-paint.
    // Screen-constant marks inside the land (strokes, labels,
    // badges) divide by zoom so the camera's scale restores them
    // to exactly their old screen size; everything proportional
    // to the hex size converts by itself. The transparent hit
    // polygons stay OUTSIDE the camera, in screen coordinates
    // computed exactly as before (tileCenterScreen), so every
    // pointer conversion and every drive that solves the lattice
    // from their points reads the same numbers it always did.
    const size = HEX_BASE_SIZE;
    // XYZ grid (Nigel, 2026-10-15): one TRAY_LIFT of rise per tray
    // in a hex's stack. tilePos anchors the TOP tray; trays beneath
    // step down by TRAY_LIFT each, and everything standing on the
    // hex (Awoken, buildings) rides the same anchor to the top face.
    const TRAY_LIFT = Math.round(size * 0.2);
    // Center the (0,0) tile in the viewBox
    const originX = 250, originY = 170;
    const camTransform = `translate(${originX + pan.x} ${originY + pan.y}) scale(${zoom}) translate(${-originX} ${-originY})`;
    // Screen point -> land point (the camera's exact inverse);
    // the order line and the band box are born in screen pixels
    // and are painted in the land, so their ends convert here.
    const landX = (sx: number) => originX + (sx - originX - pan.x) / zoom;
    const landY = (sy: number) => originY + (sy - originY - pan.y) / zoom;
    // Isometric tiling vectors come from the ONE shared hex geometry
    // (ISO_E / ISO_SE / isoOffset at the top of this file) — the same
    // basis the overlay cells are solved from, so map, selection, and
    // hit-testing can never drift apart.
    // MARCHING ISLANDS (Nigel, 2026-11-09): each marching
    // group's fractional drift at this frame — the road point
    // at the elapsed fraction of its hour, in hexes, so a
    // member tile's place is its settled place plus the
    // drift. Faces, the group's black body, its shadow and
    // every figure standing on it all read tilePos, so the
    // whole landmass drifts as one and its riders ride. The
    // cursed ground rows are never members: they stay where
    // they were birthed, leftover under the road.
    const islandDriftByTileId = new Map<number, { dq: number; dr: number }>();
    for (const m of islandMarches) {
      const steps = Math.max(0, m.road.length - 1);
      if (!steps) continue;
      const frac = Math.min(1, Math.max(0, (marchNow - m.since) / Math.max(1, m.ends - m.since)));
      const pos = frac * steps;
      const i = Math.min(steps - 1, Math.floor(pos));
      const k = pos - i;
      const a = m.road[i], b = m.road[i + 1];
      const dq = a.q + (b.q - a.q) * k - m.originQ;
      const dr = a.r + (b.r - a.r) * k - m.originR;
      for (const memberId of m.tileIds) islandDriftByTileId.set(memberId, { dq, dr });
    }
    const tilePos = (t: any) => {
      const drift = islandDriftByTileId.get(t.id);
      const { px, py } = isoOffset(t.q + (drift?.dq ?? 0), t.r + (drift?.dr ?? 0), size);
      const cx = originX + px;
      // A floating isle hovers above its own ground (the Building
      // System): the risen tile draws at its lift, its shadow
      // stays on the newborn beneath (drawn in the tile's face).
      const cy = originY + py - (Math.max(1, t.height || 1) - 1) * TRAY_LIFT - floatRise(size, t.z);
      return { cx, cy };
    };
    // The marching layer's derivation (lives here, beside tilePos —
    // the walker's place is read off the same geometry as everything
    // else on this map): a MARCH runs its road once, by the fraction
    // of its hour gone; a PATROL runs out along its road and back the
    // same way, forever. Both from road + clock, on every screen.
    const patrolPositionOf = (p: FieldPlacement): { x: number; y: number } | null => {
      const mRoad = marchRoadOf(p).map(id => tiles.find(t => t.id === id)).filter(Boolean) as TerritoryTile[];
      if (mRoad.length >= 2 && p.marchSince && p.marchEnds && p.marchEnds > p.marchSince) {
        const centers = mRoad.map(t => tilePos(t));
        // The march sets out from where the figure truly
        // stood at the order (posQ/posR) — a re-order
        // mid-road turns from its current place, never
        // snapping back to the origin hex (2026-12-25).
        if (p.posQ != null && p.posR != null) {
          const dp0 = isoOffset(p.posQ, p.posR, size);
          const dc0 = isoOffset(mRoad[0].q, mRoad[0].r, size);
          centers[0] = { cx: centers[0].cx + (dp0.px - dc0.px), cy: centers[0].cy + (dp0.py - dc0.py) };
        }
        // THE FINAL APPROACH (Nigel, 2026-10-23): a march
        // carrying a free point ends AT the point — the
        // last segment is re-aimed from the destination's
        // centre to the standing point the figure will
        // hold when the road ends, so the walk and the
        // rest it arrives at are one unbroken motion.
        if (p.marchPosQ != null && p.marchPosR != null) {
          const destT = mRoad[mRoad.length - 1];
          const dp = isoOffset(p.marchPosQ, p.marchPosR, size);
          const dc = isoOffset(destT.q, destT.r, size);
          const lastC = centers[centers.length - 1];
          centers[centers.length - 1] = { cx: lastC.cx + (dp.px - dc.px), cy: lastC.cy + (dp.py - dc.py) };
        }
        // CURSED GROUND SLOWS THE MARCH (Nigel, 2026-10-20):
        // a segment whose destination tile is cursed takes
        // twice its share of the march's hour — the same
        // weighting the server lays on marchEnds.
        const segs: { a: { cx: number; cy: number }; b: { cx: number; cy: number }; len: number; w: number }[] = [];
        let totalW = 0;
        for (let i = 0; i < centers.length - 1; i++) {
          const len = Math.hypot(centers[i + 1].cx - centers[i].cx, centers[i + 1].cy - centers[i].cy);
          const w = mRoad[i + 1].cursed ? 2 : 1;
          segs.push({ a: centers[i], b: centers[i + 1], len, w }); totalW += len * w;
        }
        if (totalW <= 0) return null;
        const frac = Math.min(1, Math.max(0, (marchNow - p.marchSince) / (p.marchEnds - p.marchSince)));
        let d = frac * totalW;
        for (const s of segs) {
          const wl = s.len * s.w;
          if (d <= wl) { const k = wl ? d / wl : 0; return { x: s.a.cx + (s.b.cx - s.a.cx) * k, y: s.a.cy + (s.b.cy - s.a.cy) * k }; }
          d -= wl;
        }
        const last = centers[centers.length - 1];
        return { x: last.cx, y: last.cy };
      }
      const roadTiles = patrolRoadOf(p).map(id => tiles.find(t => t.id === id)).filter(Boolean) as TerritoryTile[];
      const home = tiles.find(t => t.id === p.tileId);
      if (!home || !roadTiles.length || !p.patrolSince) return null;
      const centers = [home, ...roadTiles].map(t => tilePos(t));
      // THE PATROL'S REST POINTS ARE ITS OWN (Nigel,
      // 2026-10-23): the road's home end stands on the
      // figure's own standing point, and its far end on
      // the patrol's stored destination point — the
      // interpolation may run tile to tile between the
      // waypoints, but at each end the figure rests on a
      // point of its record, never on a centre borrowed
      // from the tile or a fixed offset of the hex.
      if (p.posQ != null && p.posR != null) {
        const dp = isoOffset(p.posQ, p.posR, size);
        const dc = isoOffset(home.q, home.r, size);
        centers[0] = { cx: centers[0].cx + (dp.px - dc.px), cy: centers[0].cy + (dp.py - dc.py) };
      }
      if (p.patrolPosQ != null && p.patrolPosR != null) {
        const destT = roadTiles[roadTiles.length - 1];
        const dp = isoOffset(p.patrolPosQ, p.patrolPosR, size);
        const dc = isoOffset(destT.q, destT.r, size);
        const lastC = centers[centers.length - 1];
        centers[centers.length - 1] = { cx: lastC.cx + (dp.px - dc.px), cy: lastC.cy + (dp.py - dc.py) };
      }
      const route = [...centers, ...centers.slice(1, -1).reverse()];
      const routeTiles = [...[home, ...roadTiles], ...[home, ...roadTiles].slice(1, -1).reverse()];
      // CURSED GROUND SLOWS THE WALKER (Nigel, 2026-10-20):
      // a segment walked INTO cursed ground takes twice the
      // time — its weighted length doubles, here as in the
      // march law the server keeps.
      const segs: { a: { cx: number; cy: number }; b: { cx: number; cy: number }; len: number; w: number }[] = [];
      let total = 0;
      for (let i = 0; i < route.length; i++) {
        const a = route[i], b = route[(i + 1) % route.length];
        const len = Math.hypot(b.cx - a.cx, b.cy - a.cy);
        const w = routeTiles[(i + 1) % routeTiles.length]?.cursed ? 2 : 1;
        segs.push({ a, b, len, w }); total += len * w;
      }
      if (total <= 0) return null;
      // The walker's own pace (MARCH SPEED LAW): its element's gait
      // over one hex-step of this map, weighted by its level's size.
      const walker = tenderItems.find(x => x.id === p.awakenedId);
      const stepVec = isoOffset(1, 0, size);
      const stepPx = Math.hypot(stepVec.px, stepVec.py);
      const pxPerSec = walker && stepPx > 0 ? stepPx / marchSecondsPerHex(walker) : PATROL_SPEED;
      let d = ((marchNow - p.patrolSince) / 1000 * pxPerSec) % total;
      if (d < 0) d += total;
      for (const s of segs) {
        const wl = s.len * s.w;
        if (d <= wl) { const k = wl ? d / wl : 0; return { x: s.a.cx + (s.b.cx - s.a.cx) * k, y: s.a.cy + (s.b.cy - s.a.cy) * k }; }
        d -= wl;
      }
      return { x: route[0].cx, y: route[0].cy };
    };
    // Depth-sort by TILTED screen Y: further (higher on screen) drawn first.
    // This ensures front tiles always overlap back tiles, regardless of lift.
    // The old "passive aura" — a gold glow and a brightening
    // laid on cursed tiles beside a standing Awoken — is
    // STRUCK (the Lighting System, 2026-10-26): ground
    // brightness is the light layer's office now, reckoned
    // by the server from the closed list of sources made
    // of light. An Awoken gives no light at all — not on
    // her own hex, and nothing beside her glows for her
    // standing there.
    // THE PAINTER'S KEY (defect fix, 2026-11-09 — Nigel, from the
    // floating-tiles proof shots: "I can see the corrupted hex
    // showing above the hexes that should be above it"): a tile
    // paints by the screen-y of its GROUND, never by its drawn
    // centre. The risen rows share one hex's ground between them
    // — the cursed newborn at z 0, its z-1 sibling, the floater
    // at z ≥ 2 — but tilePos lifts each row's centre by its own
    // rise, so keying the sort on tilePos seated the under-rows
    // one float-step NORTH of their true ground: their tall
    // cursed art (painted to the canvas's foot, drips and all)
    // then painted OVER the southern neighbours that the
    // painter's law says must cover them. The key below is the
    // ground itself: the lattice point with only the tray steps
    // counted (a grounded stack's top face truly stands higher
    // on its own ground; the float rise is air, not ground, and
    // never moves the key). The floater still draws within its
    // own hex's turn — above its ground rows, by the z tiebreak —
    // exactly where the old isle drew; only the under-rows come
    // home to their ground.
    const groundKeyY = (t: any): number => {
      const { py } = isoOffset(t.q, t.r, size);
      return originY + py - (Math.max(1, t.height || 1) - 1) * TRAY_LIFT;
    };
    const sortedTiles = [...tiles].sort((a, b) => {
      const d = groundKeyY(a) - groundKeyY(b);
      if (d !== 0) return d;
      // One hex, several rows: the lower plane paints first, the
      // floater last — a stack's own order on its own ground.
      return (a.z ?? 0) - (b.z ?? 0);
    });
    // Entity layer: Awoken + buildings render ABOVE all terrain (Option A)
    // XYZ: entities sit on the tile top face, lifted by terrain height
    // ── THE DEPTH PASS (Nigel, 2026-10-26 — "in matters of
    // perspective": a character walks BEHIND a building whose
    // base line stands above his feet, and IN FRONT of it once
    // his feet pass its base) ────────────────────────────────
    // Everything STANDING on the land is drawn in the order of
    // its BASE: the screen-y of its ground anchor — a figure's
    // feet, a building's seat, a pillar's front point. The
    // layers below no longer paint in fixed strata; each hands
    // its standing things to this one pass as {base anchor,
    // drawing}, the pass sorts back-to-front, and the Tender —
    // who rides in screen space, outside the camera groups —
    // is seated at his own base line between the two halves:
    // standings behind his line paint before him, standings
    // before it paint after. A thing JOINS the pass by
    // declaring exactly that pair (its base anchor and its
    // drawing): the building pieces still to come — roofs,
    // half walls, terrace steps — join by the same declaration
    // when their slices land, and nothing in the pass changes.
    type StandingItem = { key: string; baseY: number; node: ReactNode };
    const standingItems: StandingItem[] = [];

    const buildingElements = sortedTiles.map((t) => {
      const { cx, cy } = tilePos(t);
      const s = size;
      // Two building slots per hex: offset left/right on the tile top face
      const slotOffset = s * 0.45;
      const tilePlacements = placements.filter(p => p.tileId === t.id);
      const awokens = tilePlacements.map(p => tenderItems.find(a => a.id === p.awakenedId)).filter(Boolean) as Awakened[];
      const awoken = awokens[0] ?? null;
      const lift = t.cursed ? 0 : -5;
      const tileBuildings = buildings.filter(b => b.tileId === t.id);
      // The hex's two populations (Nigel, 2026-10-18): the building
      // SEATS (max two, the old law) and the Dream Shroom WEDGES
      // (max six, the crop's own layer beside the seats).
      const seatBuildings = tileBuildings.filter(b => b.buildingType !== "dream-wheat");
      const shroomsByAge = tileBuildings.filter(b => b.buildingType === "dream-wheat").sort((a, b) => a.id - b.id);
      // The mirror's tile-HP bar stood here (♥ hp/10, written
      // only by the mirror's own damage sync) — retired with
      // the mirror (the Token Strip, 2026-10-23); a tile's
      // curse is read from the tile itself, as the land serves
      // it.
      return (
        <g key={`entity-${t.id}`} transform={`translate(0,${lift / zoom})`}>
          {/* Buildings on this tile's seats (max 2) */}
          {seatBuildings.map((b, bi) => {
            const place = BUILDING_PLACE[b.buildingType];
            const bs = s * (BUILDING_BASE_SIZE / HEX_BASE_SIZE);
            // The seat is RECALCULATED for the bigger map (Nigel,
            // 2026-10-15): a building grounds on its hex's FLOOR, and
            // the floor dropped when the hexes grew — by 0.7174 (the
            // face's bottom-vertex depth) times the growth. Anchoring
            // at the old centre would leave every building floating
            // high in its hex; dropping the anchor by the floor's own
            // drop restores the exact seat each building held when
            // hex and building shared a measure.
            const seatDrop = 0.7174 * (s - bs);
            // A building ALONE on its tile anchors on the hex's own
            // heart (Nigel, 2026-10-15); the side offsets exist only
            // for a pair sharing one hex.
            const bpx = seatBuildings.length === 1 ? { x: cx, y: cy + seatDrop } : { x: cx + (bi === 0 ? -s * 0.45 : s * 0.45), y: cy - s * 0.35 + seatDrop };
            const pH = place ? (bs * place.displayH) / place.hFrac : 0;
            const pW = pH * (place?.aspect ?? 1);
            const isBuilding = b.status === "building";
            const isDormant = b.status === "dormant";
            const readyMs = b.readyAt ? new Date(b.readyAt).getTime() - Date.now() : 0;
            const readyMin = Math.max(0, Math.ceil(readyMs / 60000));
            // THE DEPTH PASS (2026-10-26): a seat building is
            // a STANDING thing — it leaves its tile's dressing
            // group and joins the pass at its seat (wrapped in
            // the tile group's own lift, so it draws exactly
            // where it always drew), returning nothing here.
            const seatNode = (
              <g key={`b-${b.id}`} className={isBuilding ? "building-constructing" : ""}
                onClick={async (e) => {
                  e.stopPropagation();
                  // A building stands ON a hex: while a flow is armed,
                  // a tap here is a tap on that hex (round four).
                  if (purifyTargeting || moveTargeting) { handleHexTap(t); return; }
                  if (pendingTile !== null || moveTargeting) return; // Non-clickable in build/move mode
                  if (demoMode) {
                    if (confirm(`Demolish this ${b.buildingType}?`)) {
                      try {
                        await api.demolishBuilding({ buildingId: b.id });
                        const rb = await api.getBuildings();
                        setBuildings(rb.buildings);
                        onUpdate();
                      } catch (err) { console.error("Demolish failed", err); }
                    }
                    return;
                  }
                  if (b.buildingType === "attunement-shrine" && b.status === "active") {
                    // The shrine turns (Nigel, 2026-10-14): blessing
                    // (doubling nearby binders) or the LAND (pouring
                    // its congregation's element into the ring).
                    try {
                      const turning = (b as any).mode !== "attune";
                      await api.call("setShrineMode", { buildingId: b.id, mode: turning ? "attune" : "blessing" });
                      showHexNotice(turning
                        ? "The shrine turns to the land — its blessing sleeps while it pours its congregation's dominant element into its hex and the six around it, one hex about every five hours."
                        : "The shrine returns to its blessing — the doubling of nearby binders wakes again.");
                      const rb = await api.getBuildings();
                      setBuildings(rb.buildings);
                      onUpdate();
                    } catch (e) { showHexNotice(refusalText(e, "The shrine would not turn.")); }
                    return;
                  }
                  if (b.buildingType === "hall-of-champions") {
                    if (b.status !== "active") {
                      showHexNotice("The Hall of Champions is still rising — its doors open when the building stands complete.");
                      return;
                    }
                    setShowChampionTab(true);
                    window.setTimeout(() => document.getElementById("hall-panel-anchor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
                    return;
                  }
                  const HARVESTABLE_TYPES = ["dream-wheat", "dream-weed", "sky-bloom"];
                  if (!HARVESTABLE_TYPES.includes(b.buildingType) || b.status !== "active") return;
                  const readyAt = b.readyAt ? new Date(b.readyAt).getTime() : Date.now();
                  const lastHarvest = b.lastHarvestAt ? new Date(b.lastHarvestAt).getTime() : readyAt;
                  const growHours = b.growHours ?? 4;
                  const isReady = Date.now() - lastHarvest >= growHours * 60 * 60 * 1000;
                  if (isReady) {
                    try {
                      const r: any = await api.call("harvestWheat", { buildingId: b.id });
                      const rb = await api.getBuildings();
                      setBuildings(rb.buildings);
                      onUpdate();
                    } catch (err) { console.error("Harvest failed", err); }
                  }
                }}
                style={{ cursor: demoMode ? "pointer" : (pendingTile !== null || moveTargeting) ? "default" : ["dream-wheat", "dream-weed", "sky-bloom", "hall-of-champions"].includes(b.buildingType) ? "pointer" : "default" }}>
                {b.buildingType === "hall-of-champions" ? (
                  <g transform={`translate(${bpx.x},${bpx.y + s * 0.42})`} opacity={isBuilding ? 0.85 : 1}>
                    {/* GN hall mesh, base = 90% of territory face width (2.17s) */}
                    <ChampionsHallSvg seed={b.id * 31 + 7} size={2.17 * s * CHAMPIONS_HALL_BASE_FRACTION} buildFrac={isBuilding ? 0.45 : 1} />
                  </g>
                ) : (
                <image
                  href={b.buildingType === "dream-weed" ? dreamWeedStageImage(b) : buildingImage(b.buildingType)}
                  x={place ? bpx.x - place.cx * pW : bpx.x - bs * (b.buildingType === "dream-tree" ? 1 : 0.5)}
                  y={place ? bpx.y - place.cy * pH : bpx.y - bs * (b.buildingType === "dream-tree" ? 1 : 0.5)}
                  width={place ? pW : bs * (b.buildingType === "dream-tree" ? 2 : 1)}
                  height={place ? pH : bs * (b.buildingType === "dream-tree" ? 2 : 1)}
                  preserveAspectRatio="xMidYMid meet"
                  opacity={isBuilding ? 0.7 : isDormant ? 0.4 : 1}
                  style={isBuilding ? { filter: `drop-shadow(0 0 ${12 / zoom}px #ffcc88)` } : undefined}
                />
                )}
                {isBuilding && (
                  <text x={bpx.x} y={bpx.y + bs * 0.4} textAnchor="middle" fontSize={8 / zoom} fill="#ffcc88">
                    ⏱ {readyMin >= 60 ? `${Math.floor(readyMin/60)}h${readyMin%60}m` : `${readyMin}m`}
                  </text>
                )}
              </g>
            );
            standingItems.push({
              key: `standing-b-${b.id}`,
              baseY: bpx.y + lift / zoom,
              node: <g key={`standing-b-${b.id}`} transform={`translate(0,${lift / zoom})`}>{seatNode}</g>,
            });
            return null;
          })}
          {/* Dream Shrooms on their wedges: up to six to a hex,
              seated evenly at the six wedge points, each growing
              and harvested on its own clock — the seat buildings'
              tap law (harvest when ripe) rides along. */}
          {shroomsByAge.map((b) => {
            const wedge = shroomWedgeOf(b, shroomsByAge);
            const wp = hexWedgePoint(cx, cy, s, wedge);
            const bs = s * (BUILDING_BASE_SIZE / HEX_BASE_SIZE);
            const seatDrop = 0.7174 * (s - bs);
            const bpx = { x: wp.x, y: wp.y + seatDrop * 0.35 };
            const wSize = s * 0.55;
            const isBuilding = b.status === "building";
            const readyMs = b.readyAt ? new Date(b.readyAt).getTime() - Date.now() : 0;
            const readyMin = Math.max(0, Math.ceil(readyMs / 60000));
            return (
              <g key={`shroom-${b.id}`} className={isBuilding ? "building-constructing" : ""}
                onClick={async (e) => {
                  e.stopPropagation();
                  // A shroom stands ON a hex: while a flow is armed,
                  // a tap here is a tap on that hex (round four).
                  if (purifyTargeting || moveTargeting) { handleHexTap(t); return; }
                  if (pendingTile !== null || moveTargeting) return; // Non-clickable in build/move mode
                  if (demoMode) {
                    if (confirm(`Demolish this Dream Shroom?`)) {
                      try {
                        await api.demolishBuilding({ buildingId: b.id });
                        const rb = await api.getBuildings();
                        setBuildings(rb.buildings);
                        onUpdate();
                      } catch (err) { console.error("Demolish failed", err); }
                    }
                    return;
                  }
                  if (b.status !== "active") return;
                  const readyAt = b.readyAt ? new Date(b.readyAt).getTime() : Date.now();
                  const lastHarvest = b.lastHarvestAt ? new Date(b.lastHarvestAt).getTime() : readyAt;
                  const growHours = b.growHours ?? 4;
                  const isReady = Date.now() - lastHarvest >= growHours * 60 * 60 * 1000;
                  if (isReady) {
                    try {
                      await api.call("harvestWheat", { buildingId: b.id });
                      const rb = await api.getBuildings();
                      setBuildings(rb.buildings);
                      onUpdate();
                    } catch (err) { console.error("Harvest failed", err); }
                  }
                }}
                style={{ cursor: demoMode ? "pointer" : (pendingTile !== null || moveTargeting) ? "default" : "pointer" }}>
                <g transform={`translate(${bpx.x},${bpx.y + wSize * 0.32})`} opacity={isBuilding ? 0.7 : 1}>
                  <DreamshroomArraySvg seed={b.id} growth={dreamshroomGrowth(b)} size={wSize} />
                </g>
                {isBuilding && (
                  <text x={bpx.x} y={bpx.y + wSize * 0.4} textAnchor="middle" fontSize={8 / zoom} fill="#ffcc88">
                    ⏱ {readyMin >= 60 ? `${Math.floor(readyMin/60)}h${readyMin%60}m` : `${readyMin}m`}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      );
    });

    // Awoken layer: renders ABOVE all buildings.
    // FREE STANDING (Nigel, 2026-10-23 — the standing-point
    // system is out): every figure is drawn at its OWN stored
    // standing point — never gathered under its tile, never
    // slotted into one of the hex's fixed offsets, and never
    // hidden for numbers: a tile may hold a whole company
    // and every one of them renders, the Crowding Gate
    // taxing the crowd with slowness, never invisibility.
    // A figure on a road is drawn at its derived place on
    // the road; a figure at rest stands on its point, read
    // through the same iso geometry as its tile so height
    // and lift agree with the ground beneath it. The
    // figures are ordered by the depth of the ground under
    // their feet, as a painter orders them.
    const standingPointOf = (p: FieldPlacement, t: TerritoryTile): { x: number; y: number } => {
      const c = tilePos(t);
      if (p.posQ == null || p.posR == null) return { x: c.cx, y: c.cy };
      const dp = isoOffset(p.posQ, p.posR, size);
      const dc = isoOffset(t.q, t.r, size);
      return { x: c.cx + (dp.px - dc.px), y: c.cy + (dp.py - dc.py) };
    };
    const figureRows = placements
      .map((placement) => {
        const a = tenderItems.find(x => x.id === placement.awakenedId);
        const t = tiles.find(x => x.id === placement.tileId);
        if (!a || !t) return null;
        const pPos = patrolPositionOf(placement);
        const sp = pPos ?? standingPointOf(placement, t);
        return { placement, a, t, pPos, fx: sp.x, fy: sp.y };
      })
      .filter(Boolean) as { placement: FieldPlacement; a: Awakened; t: TerritoryTile; pPos: { x: number; y: number } | null; fx: number; fy: number }[];
    figureRows.sort((x, y) => x.fy - y.fy || x.a.id - y.a.id);
    const awokenElements = figureRows.map(({ placement, a, t, pPos, fx, fy }) => {
      const s = size;
      const lift = t.cursed ? 0 : -5;
      const ws = 15, hs = 20;
      const kx = fx;
      const ky = pPos ? fy + 0.28 * s : fy;
      const awScale = 0.8 + zoom * 0.5; // Grows with zoom for visibility
      // LEVEL PRESENCE (Nigel, 2026-10-16): a field Awoken's
      // map size compounds for every level above 1 — ×1.25 a
      // level until 2026-10-24, when Nigel, watching his own
      // maxed veterans flood the field, kept the growth and
      // cut the mark by a quarter (×1.1875, Lv10 ≈ 4.70×). The
      // same day he raised the Awoken level cap to 20 and
      // spread the SAME total gain over the longer road: the
      // step is now ×1.0848077 — the old nine-step total taken
      // as nineteen steps — so Lv5 stands ~1.38× a Lv1, Lv10
      // ~2.08×, and the old maximum itself (~4.70×) is reached
      // only at Lv20, the cap. Veterans still tower over the
      // field, exactly as ruled — at the journey's end, not
      // its middle. The level is the card's own number (the
      // experience fallback mirrors the card's math). Growth
      // is grounded: the feet stay on today's ground line
      // (baseAhs) and the size rises.
      const awLevel = Math.max(1, (a as any).level ?? Math.floor(Math.sqrt(((a as any).experience ?? 0) / 100)) ?? 1);
      const lvlScale = Math.pow(1.0848077, awLevel - 1);
      // The figure's screen size is awScale's law (fieldFigure-
      // HeightClient reckons it the same way) — in land space the
      // dims divide by zoom and the camera restores them exactly.
      const baseAhs = hs * awScale / zoom;
      const aws = ws * awScale * lvlScale / zoom, ahs = hs * awScale * lvlScale / zoom;
      const isWhispering = whisper?.awakenedId === a.id;
      // Each Awoken drifts on its own rhythm — subtle, never leaves its ground.
      const driftDur = (6 + (a.id % 5)).toFixed(1);
      const driftDelay = (-(a.id % 7)).toFixed(1);
      const isSelected = selectedAwoken === a.id;
      return (
        <g key={`awoken-${a.id}`} transform={`translate(0,${lift / zoom})`}><g>
                  <g key={a.id} className={(pPos ? "field-patroller" : "field-drifter") + (selectedGroup.includes(a.id) ? " field-chosen" : "")}
                    style={{
                      ...(pPos
                        // The bob keeps time with the walker's own feet:
                        // two strides a hex, by the MARCH SPEED LAW.
                        ? { animationDuration: `${Math.min(2.2, Math.max(0.3, marchSecondsPerHex(a) / 2)).toFixed(2)}s` }
                        : { "--drift-dur": `${driftDur}s`, "--drift-delay": `${driftDelay}s` }),
                      cursor: selectedBuilding ? "pointer" : "pointer",
                      pointerEvents: selectedBuilding ? "none" : "auto",
                    } as React.CSSProperties}
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (bandJustClosed()) return; // the band's release is not a tap
                      // THE ALLY TAP (target profiles, Nigel
                      // 2026-10-24): while a casting flow is
                      // armed, a tap on one of your own is an
                      // ALLY click, routed by the readied
                      // working's declared profiles — an
                      // ALLY working (Heal) names HER here;
                      // a SELF or NO TARGET working only
                      // fires; a mismatch answers naming the
                      // readied working. The Attune ability
                      // takes the tap as her hex's, as the
                      // round-four law reads a figure's tap.
                      if (attuneElement) { handleHexTap(t); return; }
                      if (castMode && castSpellKey) {
                        if (castSpell) {
                          const profiles = targetProfilesFor(castSpell);
                          if (profileAccepts(profiles, "ally")) {
                            if (profiles.includes("ally")) void doCastMap({ awakenedId: a.id });
                            else void doCastMap({ tileId: t.id });
                          } else showHexNotice(profileRefusal(castSpell));
                        }
                        return;
                      }
                      // An Awoken stands ON a hex: while a flow is armed,
                      // a tap here is a tap on that hex (round four).
                      if (purifyTargeting || moveTargeting || patrolSettingFor !== null || pendingMarch || islandMarchFor !== null || moonShroomFor !== null || runeFor !== null || shrubFor !== null || cutFor !== null || peakThrowFor !== null || potionFor !== null) { handleHexTap(t); return; }
                      if (selectedBuilding) return; // Let tile handle it in build mode
                      if (applyingAspect) {
                        try {
                          const awoken = tenderItems.find(x => x.id === a.id);
                          const oldP = awoken?.power ?? 0, oldT = awoken?.toughness ?? 0;
                          const result: any = await api.call("applyAspect", { awakenedId: a.id, inventoryAspectId: applyingAspect.id });
                          refreshAspects();
                          setApplyingAspect(null);
                          await onUpdate();
                          // Fetch updated Awoken for celebration
                          const updated = tenderItems.find(x => x.id === a.id);
                          setCelebration({
                            awoken: updated || awoken,
                            aspect: result.upgraded ? { name: result.targetName, imageUrl: result.imageUrl } : applyingAspect,
                            element: result.element,
                            newLevel: result.newLevel,
                            oldPower: oldP, oldToughness: oldT,
                            newPower: (updated?.power ?? oldP), newToughness: (updated?.toughness ?? oldT),
                          });
                        } catch (err) {
                          alert(err instanceof Error ? err.message : "Failed to apply");
                        }
                        return;
                      }
                      // THE ORDERS WHEEL (Nigel, 2026-10-22):
                      // a click on a fielded Awokin opens ITS
                      // wheel — March, its stances, Follow, its
                      // taught works and doors — where the
                      // orders bar and the under-figure picker
                      // used to stand.
                      // LEFT CHOOSES (Nigel, 2026-12-26): a
                      // member of the selected company
                      // reselects the company whole; another
                      // Awokin is chosen alone.
                      if (selectedCompany && selectedCompany.memberIds.includes(a.id)) {
                        const fielded = selectedCompany.memberIds.filter(id => placements.some(pl => pl.awakenedId === id));
                        setSelectedAwoken(null);
                        setSelectedGroup(fielded);
                        setOrbInfo({ kind: "awoken", awakenedId: a.id });
                        setOrdersWheel({ ids: fielded.length ? fielded : [a.id], x: e.clientX, y: e.clientY });
                        return;
                      }
                      setSelectedAwoken(a.id);
                      setOrbInfo({ kind: "awoken", awakenedId: a.id }); // its card stands over the energy orb (Nigel, 2026-11-12)
                      setSelectedGroup([]); // a single choosing ends the company's
                      setSelectedCompany(null);
                      setPurifyTargeting(false);
                      setMoveTargeting(false);
                      setOrdersWheel({ ids: [a.id], x: e.clientX, y: e.clientY });
                    }}>
                    {/* THE GLOW IS AN OUTLINE NOW (Nigel, 2026-10-24,
                        from his first play: "the glow from large
                        awoken is way too much, please make it only
                        outline them"). The blurred pools of light
                        that stood behind every figure — two warm
                        ellipses, a wider one for the whispering —
                        are gone whole: on a grown veteran they
                        flooded whole hexes. What remains is cast
                        by the figure itself, in the drop-shadow
                        filter on its own group below: offset-free
                        light shadows follow the alpha silhouette,
                        so the glow hugs the creature's own edge
                        and scales with the figure and nothing
                        more — no pool of light on the ground. The
                        whispering Awoken's outline simply burns
                        a pass stronger. */}
                    {isSelected && (
                      <circle cx={kx} cy={ky} r={14 * awScale * lvlScale / zoom} fill="none" stroke="#ffd700" strokeWidth={1.5 / zoom} opacity="0.9" />
                    )}
                    <g data-summon-fig={a.id} style={{ filter: `drop-shadow(0 ${2 / zoom}px ${4 / zoom}px rgba(0,0,0,0.7)) drop-shadow(0 0 ${3 / zoom}px rgba(255,240,200,0.6)) drop-shadow(0 0 ${3 / zoom}px rgba(255,240,200,0.6))${isWhispering ? ` drop-shadow(0 0 ${5 / zoom}px rgba(255,235,180,0.75))` : ""}` }}>
                    <FieldAwoken awoken={a} assets={assets}
                      x={kx - aws / 2} y={ky + baseAhs / 2 - ahs}
                      width={aws} height={ahs} />
                    </g>
                    {/* The posture mark over a figure's head:
                        the ⚔ that named an attack order is
                        struck with the order itself (Nigel,
                        2026-11-15 — strikes are automatic, and
                        no mark is needed for what every Awoken
                        does). The one ordered posture still
                        marked is Binding, in its ✦; Defend was
                        never marked and stays unmarked. */}
                    {placement && placement.stance === "binding" && (
                      <text x={kx} y={ky + baseAhs / 2 - ahs - 4 / zoom} textAnchor="middle" fontSize={7 / zoom}
                        fill="#66aaff">
                        {"✦"}
                      </text>
                    )}
                    {/* The under-feet readout that stood here —
                        `Shield N · HP x/max · Lv L` in gold beneath
                        a chosen Awoken (the 2026-10-24 stopgap) — is
                        STRUCK (Nigel, 2026-11-12: "i do not want the
                        big gold text under them stating hp and
                        such"). Those facts live on the Awoken's
                        card over the energy orb now, raised by the
                        same click that chooses it; the figure, its
                        aura and its selection ring stand as they
                        were. */}
                    {/* THE RAISED BRICKS, HOVERING (Brick, Nigel
                        2026-10-27 / 2026-11-10): the bricks an
                        Awoken has raised hang above its head —
                        Nigel's paintings, worn in turn by their
                        index, five to a row, each row above the
                        last — drawn from the served stand, so
                        every screen counts the same bricks. A
                        brick still rising stands lower and
                        fainter, on its way up. */}
                    {(() => {
                      const stand = brickStands.find(s => s.awakenedId === a.id);
                      if (!stand || (stand.hovering <= 0 && !stand.raising)) return null;
                      const topY = ky + baseAhs / 2 - ahs;
                      const bw = 14 * lvlScale / zoom;
                      const out: React.ReactNode[] = [];
                      const perRow = 5;
                      for (let i = 0; i < stand.hovering; i++) {
                        const bf = brickFrame(i);
                        const bh = bw * (bf.h / bf.w);
                        const row = Math.floor(i / perRow);
                        const col = i - row * perRow;
                        const inRow = Math.min(perRow, stand.hovering - row * perRow);
                        const fx = kx + (col - (inRow - 1) / 2) * bw * 0.95;
                        const fy = topY - 8 / zoom - row * bh * 0.92 - bh / 2;
                        out.push(<image key={i} data-hover-brick={a.id} href={bf.src} x={fx - bw / 2} y={fy - bh / 2} width={bw} height={bh} />);
                      }
                      if (stand.raising) {
                        const bf = brickFrame(stand.hovering);
                        const bh = bw * (bf.h / bf.w);
                        out.push(<image key="rising" data-rising-brick={a.id} href={bf.src} x={kx - bw / 2} y={topY - 3 / zoom - bh} width={bw} height={bh} opacity={0.45} />);
                      }
                      return <g pointerEvents="none">{out}</g>;
                    })()}
                    {/* The per-Awoken attunement countdown stood here
                        until 2026-10-15 — retired with the ghost it
                        counted toward (see getAttuneRemaining's note). */}
                    {isWhispering && (() => {
                      const words = whisper.text.split(" ");
                      const lines: string[] = [];
                      let line = "";
                      for (const w of words) {
                        if ((line + " " + w).trim().length > 32) {
                          lines.push(line.trim());
                          line = w;
                        } else {
                          line = (line + " " + w).trim();
                        }
                      }
                      if (line) lines.push(line.trim());
                      return (
                        <g className="whisper-bubble" opacity="0.9">
                          {lines.map((ln, i) => (
                            <text key={i} x={kx} y={ky + baseAhs / 2 - ahs - 12 / zoom - (lines.length - 1 - i) * 9 / zoom}
                              textAnchor="middle" fontSize={7.5 / zoom} fontStyle="italic"
                              fill="#e8d5a8" className="whisper-text">
                              {ln}
                            </text>
                          ))}
                        </g>
                      );
                    })()}
                  </g>
                  {/* The tile attunement pill stood here until 2026-10-15 —
                      retired with the ghost countdown it rendered. */}
            </g>
        </g>
      );
    });

    // ── FLOATING GROUPS (Nigel, 2026-11-09 — the floating-tiles
    // ruling): tiles floating side by side float together as one
    // landmass, and the black translucent body hangs only around
    // the group's OUTER edges — between joined tiles there is no
    // body and no seam. Groups are the connected components of
    // the floating tiles (z ≥ FLOAT_MIN_Z) under the six
    // neighbourhood; each group's body is the union of its
    // members' island silhouettes, drawn once, beneath every
    // member face (in the members' own tile pass below, keyed
    // by the group's first member in draw order). A lone floater
    // is a group of one and wears the same body.
    const floatGroups: { members: any[]; firstId: number; img: { url: string; x: number; y: number; w: number; h: number } | null }[] = [];
    {
      const floaters = tiles.filter((t: any) => !t.cursed && tileFloats(t));
      const byCoordF = new Map<string, any>(floaters.map((t: any) => [`${t.q},${t.r}`, t]));
      const seenF = new Set<number>();
      const DIRS6F = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
      for (const seed of floaters) {
        if (seenF.has(seed.id)) continue;
        const members: any[] = [];
        const queue: any[] = [seed];
        seenF.add(seed.id);
        while (queue.length) {
          const cur = queue.shift()!;
          members.push(cur);
          for (const [dq, dr] of DIRS6F) {
            const n = byCoordF.get(`${cur.q + dq},${cur.r + dr}`);
            if (n && !seenF.has(n.id)) { seenF.add(n.id); queue.push(n); }
          }
        }
        // Each member's face-image box, in the tile pass's own
        // geometry (purified faces share one measure).
        const boxes = members.map((m: any) => {
          const { cx, cy } = tilePos(m);
          const mKey = TERRAIN[m.element] ? m.element : "neutral";
          const mOff = TERRAIN_IMG_OFFSET[mKey] ?? { dx: 0, dy: 0 };
          const w = size * 2.41;
          const h = size * (TERRAIN_IMG_PLACE[mKey]?.h ?? 1.608);
          return { x: cx - size * 1.2106 + mOff.dx * size, y: cy - size * 0.6857 + (mOff.dy + (TERRAIN_IMG_PLACE[mKey]?.dy ?? 0)) * size, w, h };
        });
        const minX = Math.min(...boxes.map((b) => b.x));
        const minY = Math.min(...boxes.map((b) => b.y));
        const body = floatGroupBody(boxes.map((b) => ({ x: (b.x - minX) / b.w, y: (b.y - minY) / b.h })));
        const firstId = sortedTiles.find((st: any) => members.some((m: any) => m.id === st.id))?.id ?? members[0].id;
        floatGroups.push({
          members, firstId,
          img: body ? { url: body.url, x: minX, y: minY, w: body.wUnits * boxes[0].w, h: body.hUnits * boxes[0].h } : null,
        });
      }
    }
    const floatBodyByTileId = new Map<number, { url: string; x: number; y: number; w: number; h: number }>();
    for (const g of floatGroups) if (g.img) floatBodyByTileId.set(g.firstId, g.img);

    // The cursed tiles' face clips, hoisted out of the tile
    // pass: a <clipPath> defined inside a tile's own <g> is not
    // reliably live when the browser paints the tile (Chrome
    // drops the reference), so the defs stand before the pass,
    // one per cursed tile, each its own fitted cell.
    const faceClipDefs = tiles.filter((t: any) => t.cursed).map((t: any) => {
      const { cx, cy } = tilePos(t);
      return (
        <clipPath key={`face-clip-${t.id}`} id={`face-clip-${t.id}`}>
          <polygon points={hexCellPoints(cx, cy, size)} />
        </clipPath>
      );
    });

    const elements = sortedTiles.map((t, i) => {
      // Flat-top XYZ: tilePos handles axial->pixel + height lift
      const { cx, cy } = tilePos(t);
      const s = size;
      // The fitted hex cell from the shared geometry (hexCellPoints) —
      // the same cell the terrain tiles by, so this tint, the click
      // target below, and every selection overlay share full edges
      // with their neighbors: one hexmap, never a lattice of strays.
      const pts = hexCellPoints(cx, cy, s);
      const tileKey = t.cursed ? "cursed" : (TERRAIN[t.element] ? t.element : "neutral");
      const imgOff = TERRAIN_IMG_OFFSET[tileKey] ?? { dx: 0, dy: 0 };

      const placement = placements.find(p => p.tileId === t.id);
      const tilePlacements = placements.filter(p => p.tileId === t.id);
      const awokens = tilePlacements.map(p => tenderItems.find(a => a.id === p.awakenedId)).filter(Boolean) as Awakened[];
      const awoken = awokens[0] ?? null;
      const lift = t.cursed ? 0 : -5; // Purified land hovers above the cursed
      return (
        <g key={t.id} transform={`translate(0,${lift / zoom})`}>
          {/* A FLOATING ISLE's shadow (the Building System,
              2026-10-19): the risen tile's shade lies on the
              ground it left — the newborn beneath wears it. */}
          {tileFloats(t as any) && (
            <ellipse cx={cx} cy={cy + floatRise(s, (t as any).z) + s * 0.12} rx={s * 1.05} ry={s * 0.5}
              fill="rgba(0,0,0,0.32)" pointerEvents="none" />
          )}
          {/* 2D FLOAT INDICATOR (Nigel, 2026-12-22): staged mist
              under floating land, same stages as 3D — z1 motes
              only (trying to float free), z2-3 motes+billows
              (broken free), z4+ billows+motes+layered sheets
              (risen clear, expandable/linkable). A floating
              column never reads as stacked cursed tiles. */}
          {(() => {
            const z = (t as any).z ?? 0;
            if (t.cursed || z < 1) return null;
            const stage = z >= 4 || islandMarches.some((m) => m.tileIds.includes(t.id)) ? 3 : z >= 2 ? 2 : 1;
            const baseY = cy + s * 0.55;
            const seed = (t.id % 97) / 97;
            return (
              <g className={`float-mist float-mist-stage-${stage}`} pointerEvents="none">
                {/* Layered sheets, risen clear (stage 3): wide
                    vapour layers wider than the tile. */}
                {stage >= 3 && [0, 1, 2].map((i) => (
                  <ellipse key={`sheet-${i}`} cx={cx + (i - 1) * s * 0.3} cy={baseY + i * s * 0.22} rx={s * (1.5 - i * 0.2)} ry={s * 0.26}
                    fill={`rgba(223,244,255,${0.16 - i * 0.045})`} />
                ))}
                {/* Billows, broken free (stage 2+): cloud puffs
                    spilling past the tile's edge. */}
                {stage >= 2 && [-0.85, -0.45, 0, 0.45, 0.85].map((dx, i) => (
                  <ellipse key={`billow-${i}`} cx={cx + dx * s} cy={baseY + (i % 2) * s * 0.16} rx={s * 0.52} ry={s * 0.26}
                    fill="rgba(230,247,255,0.20)" />
                ))}
                {/* Swirling motes, every stage: a sparse ring of
                    soft vapour motes under the tile — faint and
                    small, never snow over the land (Nigel's
                    photo, 2026-12-23). */}
                {Array.from({ length: 8 }, (_, i) => {
                  const a = seed * 6.28 + (i / 8) * Math.PI * 2;
                  return <circle key={`mote-${i}`}
                    cx={cx + Math.cos(a) * s * (0.65 + 0.35 * ((i * 37 % 10) / 10))}
                    cy={baseY + Math.sin(a) * s * 0.22 + (i % 3) * s * 0.07}
                    r={s * 0.055} fill="rgba(240,250,255,0.45)" />;
                })}
              </g>
            );
          })()}
          {/* Isometric tile: 1920x1280 PNG; painted face measured 1730×944
              with its center at (964, 546) source px. The x/y place the
              image so the face center lands exactly on the tile's
              lattice point (cx, cy); imgOff seats off-template art. */}
          {t.cursed ? (
            /* THE CURSED FACE KEEPS ITS OWN HEX (defect fix,
               2026-11-09 — Nigel, from the floating-tiles proof
               shots: "I can see the corrupted hex showing above
               the hexes that should be above it"): his cursed
               canvas (1920×1510) carries its corruption BELOW
               the painted face — a dark skirt of drips and
               tendrils running to the canvas's foot (measured:
               strong ink to source y ≈1475, while the face's
               southern edge — the same measure every element
               face ends at, y ≈1235 of its 1280 — sits at
               ≈1264 on this taller canvas). Drawn whole, that
               skirt paints straight onto the southern
               neighbours' faces in a hard straight band, over
               hexes the painter's law says must cover it. The
               face now draws clipped to its own fitted cell —
               the same polygon every overlay on this map shares
               (hexCellPoints above) — so a cursed hex ends at
               its own southern border exactly as an element hex
               does. The art is untouched; the wisps ABOVE the
               face stay (they rise into the hex's own upper
               reach, where the fitted cell still holds them);
               only the southward spill is cut. The halo and the
               glow below wear the same clip, for the same law:
               the halo's rim (ry 0.92·s) overshot the face's
               south by ~0.37·s of dark wash. */
            <g clipPath={`url(#face-clip-${t.id})`}>
              <image href={TERRAIN[tileKey]}
                x={cx - s * 1.2106 + imgOff.dx * s} y={cy - s * 0.6857 + (imgOff.dy + (TERRAIN_IMG_PLACE[tileKey]?.dy ?? 0)) * s} width={s * 2.41} height={s * (TERRAIN_IMG_PLACE[tileKey]?.h ?? 1.608)}
                preserveAspectRatio="xMidYMid meet" />
            </g>
          ) : (
            /* The stack (Nigel, 2026-10-15; reshaped 2026-11-09 —
               "Blend the stack into one face"): a purified hex is
               drawn as ONE top face over ONE continuous side. The
               top face wears the engine's stage (stageForTile), or,
               for a mixed hex, the four textures composited into a
               single blended face (below). Beneath the top, where
               each level once drew the full tile image stepped down
               by TRAY_LIFT — a staircase of hard-edged slabs — the
               stack now hangs a single cliff edge: the island's
               silhouette filled with translucent black (Nigel's
               amendment, 2026-11-09 — what stands underneath
               another tray is black, never purple), one unbroken
               wash shading down the whole drop with no seam at
               any level, easing at its tip into the land below.
               Single-height tiles draw exactly as they always did. */
            (() => {
              const total = Math.max(1, (t as any).height || 1);
              const topStage = stageForTile(t);
              const topSrc = terrainImgFor(tileKey, topStage, terrainArt);
              const imgX = cx - s * 1.2106 + imgOff.dx * s;
              const imgY = cy - s * 0.6857 + (imgOff.dy + (TERRAIN_IMG_PLACE[tileKey]?.dy ?? 0)) * s;
              const imgW = s * 2.41;
              const imgH = s * (TERRAIN_IMG_PLACE[tileKey]?.h ?? 1.608);
              const mix = (t as any).mix as TileMix | null | undefined;
              const drop = (total - 1) * TRAY_LIFT;
              // A FLOATING tile (z ≥ 2) hangs no cliff: its
              // underneath is the floating group's own black
              // body (drawn first in this group, below), around
              // the joined landmass's outer edges only — the
              // stack's side belongs to grounded stacks (the
              // blend build's law, now the grounded tile's).
              const cliff = total > 1 && !tileFloats(t as any) ? cliffSide(topSrc, drop / imgH) : null;
              const floatBody = floatBodyByTileId.get(t.id);
              return (
                <g key={`stack-${t.id}`}>
                  {floatBody && (
                    <image href={floatBody.url}
                      x={floatBody.x} y={floatBody.y}
                      width={floatBody.w} height={floatBody.h}
                      preserveAspectRatio="none" pointerEvents="none" />
                  )}
                  {cliff && (
                    <image href={cliff}
                      x={imgX} y={imgY}
                      width={imgW} height={imgH}
                      preserveAspectRatio="none" pointerEvents="none" />
                  )}
                  {mixStands(mix) ? (
                    // THE BLENDED FACE (Nigel, 2026-11-09): the
                    // layered face of 2026-10-25 — his four
                    // textures stacked in his order
                    // (TERRAIN_LAYER_ORDER, bottom → top), each at
                    // the opacity of its ledger line — drew as four
                    // separate translucent images and read as a
                    // purple stack of ghosts. The textures now
                    // composite ONCE per mixture onto a single
                    // canvas (terrainArt's blendedMixFace:
                    // source-over, paint over paint, cached by the
                    // mix's signature) and the map draws that one
                    // finished face where the four stood. While the
                    // textures are still loading the old four-image
                    // stack stands in, so the map never waits.
                    (() => {
                      const fw = s * 2.41 * (1730 / 1920);
                      const blended = blendedMixFace(mix!);
                      if (blended) {
                        return (
                          <image href={blended}
                            x={cx - imgW / 2} y={cy - imgH / 2}
                            width={imgW} height={imgH}
                            preserveAspectRatio="none" pointerEvents="none" />
                        );
                      }
                      return TERRAIN_LAYER_ORDER.map((el) => {
                        const art = TERRAIN_LAYER_ART[el];
                        const w = fw;
                        const h = w * art.hPerW;
                        return (
                          <image key={el} href={art.src}
                            x={cx - w / 2} y={cy - h / 2 + art.seatDy * h}
                            width={w} height={h}
                            opacity={mixLayerOpacity(mix?.[el])}
                            preserveAspectRatio="xMidYMid meet" />
                        );
                      });
                    })()
                  ) : (
                    <image href={topSrc}
                      x={imgX} y={imgY}
                      width={imgW} height={imgH}
                      preserveAspectRatio="xMidYMid meet" />
                  )}
                </g>
              );
            })()
          )}
          {/* The turning seal stood here until 2026-10-25: a hex
              whose bank was filling toward a switch wore the glyph
              of the element it was about to become. Terrain mixing
              retired it with the bank itself — the land no longer
              turns; it accumulates, and the filling IS the face:
              each element's texture stands at the opacity of its
              own ledger line, in the open. */}
          {/* The per-hex info bar stood here until 2026-11-03:
              Z (its trays), the stack's power (⚔) and the top
              tray's HP (♥) in a dark pill on every purified tile
              — Nigel's ruling of 2026-10-15, extended to every
              purified tile 2026-10-16. Struck by Nigel 2026-11-03:
              "the white number behind the tiles" — the cream text
              read through his terrain as pale fragments. The facts
              themselves stand untouched in the tile data and in
              the panels that read them; the face wears none. */}
          {/* THE BUILDING SYSTEM on the face (Nigel, 2026-10-19):
              a work under construction wears its stage — the
              element it is drinking, and the fill of its pours —
              because the stages ARE the animation: every pour of
              10 visibly fills the bar. A finished work wears its
              fire finish: the gold seal of the bake, or the deep
              mark of the lowering. */}
          {!t.cursed && ((t as any).buildStage ?? 0) >= 1 && ((t as any).buildStage ?? 0) <= 4 && (() => {
            const stage = (t as any).buildStage as number;
            const fill = Math.max(0, Math.min(30, (t as any).buildPoints ?? 0)) / 30;
            const el = stage === 1 ? "stone" : stage === 2 ? "root" : stage === 3 ? ((t as any).buildBranch ?? null) : "fire";
            const col = el === "tide" ? "#7db8e8" : el === "sky" ? "#bfe3ff" : el === "stone" ? "#cbb493" : el === "root" ? "#9dc08b" : el === "fire" ? "#e89a6a" : "#d4af6a";
            const glyph = stage === 1 ? "🪨" : stage === 2 ? "🌿" : stage === 3 ? ((t as any).buildBranch === "sky" ? "☁" : "🌊") : "🔥";
            const word = stage === 1 ? "coalescing" : stage === 2 ? "weaving" : stage === 3 ? ((t as any).buildBranch === "sky" ? "rising" : (t as any).buildBranch === "tide" ? "flooding" : "the branch") : "the fire";
            return (
              <g pointerEvents="none">
                <circle cx={cx} cy={cy - s * 0.18} r={s * 0.34} fill="rgba(8,6,10,0.85)" stroke={col} strokeWidth={1.6 / zoom} />
                <text x={cx} y={cy - s * 0.06} textAnchor="middle" fontSize={s * 0.36}>{glyph}</text>
                <rect x={cx - s * 0.62} y={cy + s * 0.34} width={s * 1.24} height={s * 0.17} rx={s * 0.08} fill="rgba(8,6,10,0.85)" stroke={col} strokeWidth={0.8 / zoom} />
                <rect x={cx - s * 0.62} y={cy + s * 0.34} width={s * 1.24 * fill} height={s * 0.17} rx={s * 0.08} fill={col} />
                <text x={cx} y={cy + s * 0.78} textAnchor="middle" fontSize={s * 0.24} fill="#f0e6cc" stroke="rgba(0,0,0,0.9)" strokeWidth={3 / zoom} paintOrder="stroke">
                  {`${word} · ${Math.floor((t as any).buildPoints ?? 0)}/30`}
                </text>
              </g>
            );
          })()}
          {!t.cursed && ((t as any).buildStage ?? 0) === 5 && ((t as any).baked || (t as any).lowered) && (
            <text pointerEvents="none" x={cx} y={cy + s * 1.34} textAnchor="middle" fontSize={s * 0.24} fill={(t as any).baked ? "#ffd977" : "#7db8e8"} stroke="rgba(0,0,0,0.9)" strokeWidth={3 / zoom} paintOrder="stroke">
              {(t as any).baked ? `🔥 sealed · charge ${Math.round((t as any).buildCharge ?? 0)}` : "▽ lowered deep"}
            </text>
          )}
          {/* Corruption made visible (Nigel, 2026-10-14): cursed hexes
              GLOW crimson-violet from within — the dark bruising the land
              itself, never a red grid laid over it. Always on: the wilds
              smolder at the edge of the light. Layered polygons, no SVG
              filters, so the iPad stays smooth.
              THE GLOW IS THE HEX'S OWN SHAPE (Nigel, 2026-11-15,
              striking the shapes the first build gave it — the halo
              ellipse and the two drifting mist-wisp ovals: "i meant
              for the glow from the hexed tile to be the full shape
              of the hex as if the hex is glowing and it fades
              vertically"). What stands now: the fitted cell itself
              filled with ONE curse colour under a vertical gradient
              (cursedGlowFade in the defs) — strongest at the hex's
              base, fading up to nothing at its top. The gradient is
              read in each hex's own bounding space from the one set
              of stops, so two cursed neighbours carry the same
              strength at the same height along their shared edge
              and the region still reads as one glowing land, each
              hex keeping its own shape. No element colour: the one
              curse colour serves every cursed tile (element colour
              was struck off cursed ground the same night).
              A SLIGHT BLEED PAST THE RIM (Nigel's amendment, same
              night: "slight bleed past the rim for the cursed glow
              is ok. but slightly, and fading"): two rings of the
              same gradient at half and quarter strength carry the
              glow out to the cell's 1.04 and 1.08 scalings — the
              spill reaches 8% of the centre-to-rim distance past
              the rim at its furthest, is weaker than the glow
              inside at every height, and dies with it at the top.
              The group wears no face clip now: the rim is the
              glow's own edge, and the rings are its sanctioned
              spill beyond it. */}
          {t.cursed && (
            <g className="corruption-glow" pointerEvents="none">
              <path d={hexRingPath(cx, cy, s, 1.08, 1.04)} fill="url(#cursedGlowFade)" fillRule="evenodd" opacity={0.25} stroke="none" />
              <path d={hexRingPath(cx, cy, s, 1.04, 1)} fill="url(#cursedGlowFade)" fillRule="evenodd" opacity={0.5} stroke="none" />
              <polygon points={pts} fill="url(#cursedGlowFade)" stroke="none" />
            </g>
          )}
          {/* KEPT GROUND (Dark Builds, Build 2): a cursed tile
              crossed under the warding is KEPT — harmless and
              free to cross, for any tender, while its keeping
              stands. It wears a distinct quiet sheen: a pale,
              even silver laid inside the rim over the curse's
              glow, never the glow's own colour and never a
              word or a number. */}
          {t.cursed && warding.keptTileIds.includes(t.id) && (
            <g className="kept-sheen" pointerEvents="none">
              <polygon points={hexCellPoints(cx, cy, s, 0.94)} fill="rgba(216,230,244,0.20)" stroke="rgba(226,238,250,0.5)" strokeWidth={1 / zoom} strokeLinejoin="round" />
              <polygon points={hexCellPoints(cx, cy, s, 0.7)} fill="rgba(216,230,244,0.10)" stroke="none" />
            </g>
          )}
          {/* The cursed tile's numbers stood here — ♥ its curse
              HP and 🌵 its thorns, read on the face — STRUCK
              (Nigel, 2026-11-12: "take all of those numbers off
              and only give that information on a tile card thats
              placed above the energy orb when a tender clicks
              that hex"). The same reckoning (curseMaxHp ??
              4 + ring × 6; thorns 2^(ring−1)) is read by the tile
              card over the orb now. The corruption glow and the
              element tint above are NOT numbers and stand as
              they were. */}
          {/* Burning tile: Fire III art */}
          {t.spark === 2 && fireAspectImg && (
            <image href={fireAspectImg} x={cx - 40 / zoom} y={cy - 50 / zoom} width={80 / zoom} height={80 / zoom}
              preserveAspectRatio="xMidYMid meet" opacity="0.7" pointerEvents="none" />
          )}
          {/* THE GRASS PASSIVE's FACE (Nigel, 2026-11-10): the
              sprigs the server grows under a Root-strong
              standing show as tufts of his three grass Dreams
              (GrassStand, below the imports — it keeps its OWN
              small clock, as the cast pose keeps its own: the
              map's one clock runs only while something moves,
              and the grass sways on quiet ground too). Grass
              never stands on cursed ground: the count the
              server serves there is 0 by its own law. */}
          {!t.cursed && Math.floor((t as any).sprigs ?? 0) >= 1 && (
            <GrassStand tileId={t.id} sprigs={(t as any).sprigs} cx={cx} cy={cy} s={s} bend={(() => { let b = 0; for (const pl of placements) { const pt = tiles.find((x: any) => x.id === pl.tileId); if (pt) { const bb = bendDeg(t.q - pt.q, t.r - pt.r); b += bb.deg * Math.sign(Math.cos(bb.dir) || 1); } } const tt = tenderStand ? tiles.find((x: any) => x.id === tenderStand.tileId) : null; if (tt) { const bb = bendDeg(t.q - tt.q, t.r - tt.r); b += bb.deg * Math.sign(Math.cos(bb.dir) || 1); } return Math.max(-30, Math.min(30, b)); })()} />
          )}
          {/* The spark claim marker (t.spark === 1) is NOT
              painted here — it stands in the sparkClaimLayer
              overlay at the very top of the map (Nigel,
              2026-11-12: painted inside its own tile it sat
              behind everything painted after it — the tile's
              later dressing, the southern tiles, the hit
              layer, figures, the light — and could not be
              clicked). The burning tile's art above stays:
              it is dressing, and takes no clicks. */}
          {/* The elemental hue of a PURIFIED tile comes from
              Nigel's artwork alone (Nigel, 2026-11-12): the
              code-chosen RGBA tint that stood here for every
              elemented tile is STRUCK for purified ground — the
              terrain art layers beneath already carry his hues,
              and no stand-in colour replaces it. For CURSED
              ground the selfsame tint was kept by his word in
              the same breath ("cursed tiles tint stays as it
              is") — UNTIL tonight (Nigel, 2026-11-15): "these
              tiles shouldn't have any attunement... remove the
              elemental tint." The tint polygon is STRUCK for
              cursed ground too: every cursed tile now reads the
              one colour of the cursed art itself, whatever
              element it was born carrying (the frontier mint,
              the first seed's deal). The born element is DATA
              and stands untouched — only its colour on the
              tile's face is gone. */}
          {/* The hit target is NOT here — it lives in the hit layer
              below, in screen coordinates between the two camera
              groups, so its points attribute keeps the exact numbers
              it always carried (see the camera note at the top of
              renderGrid). Awoken render in the entity layer. */}
        </g>
      );
    });
    // THE HIT LAYER (screen space, between the camera groups — the
    // tile art beneath it, buildings and figures above it, exactly
    // the stacking the hit polygons had inside the tile group):
    // the fitted cell of each hex, invisible itself, carrying the
    // tap. Its points are solved from tileCenterScreen with the
    // screen hex size, byte-for-byte the geometry the pointer
    // handlers and the drives have always read.
    const hitLayer = (
      <g key="tile-hits">
        {sortedTiles.map((t) => {
          const c = tileCenterScreen(t, pan, zoom);
          const hitPts = hexCellPoints(c.cx, c.cy, HEX_BASE_SIZE * zoom);
          const lift = t.cursed ? 0 : -5; // match the terrain layer's lift
          return (
            <g key={t.id} transform={`translate(0,${lift})`}>
              <polygon points={hitPts}
                fill="rgba(0,0,0,0)"
                stroke="transparent"
                style={{
                  cursor: purifyTargeting ? "pointer" : "default",
                  pointerEvents: "all"
                }}
                onMouseEnter={() => setHoverHexId(t.id)}
                onMouseLeave={() => setHoverHexId(h => (h === t.id ? null : h))}
                onClick={(e) => {
                  // A tile tap is not an empty-map tap: stop the click here,
                  // or it bubbles into the map's dismiss handler and erases
                  // the confirm/targeting this very tap just raised.
                  e.stopPropagation();
                  // The tap's own point on the land rides
                  // the tap (2026-10-24): a cast aimed by
                  // this tap lands where the player pointed.
                  const sp = svgPoint(e.clientX, e.clientY);
                  handleHexTap(t, sp ? screenToAxial(sp.x, sp.y, pan, zoom) : null);
                }} />
            </g>
          );
        })}
      </g>
    );
    // THE LIGHTING SYSTEM — ITS FACE (2026-10-27, THE
    // LIGHTING FACE): the light is drawn as the dynamic
    // light of the 3D board's example — CONTINUOUS areas
    // radiating from the things made of light, brightest at
    // the source and fading with distance, soft edges,
    // neighbouring glows merging where they overlap, and
    // soft shadow falling on the ground behind towers,
    // walls and standing figures, away from the light that
    // makes it (Nigel's law, 2026-10-26: light is never
    // locked hex to hex). The per-hex pools this face
    // replaces — a milky hexagon pasted on every lit tile,
    // drawn twice on lifted hexes — were rejected by Nigel
    // in play ("whatever they are i dont like em").
    // The MECHANICS do not move: the server's per-hex
    // reckoning (t.light — 0 dark · 1 faint · 2 fighting;
    // the burn, the spawn and walk bars) stays the truth,
    // and the client computes no light levels of its own.
    // THE AMENDMENT (Nigel, 2026-10-27, on seeing the
    // first face): the beacon's heart grows, the glow
    // reaches wider and burns stronger — and the WALLS
    // BLOCK THE LIGHT ITSELF, the dynamic behaviour of
    // the 3D example: a wall run between a source and the
    // ground beyond throws the ground into shade, because
    // the glow is clipped by the wall's own shadow volume;
    // a doorway in the run blocks only its standing parts
    // (collisionSegments — the middle is no segment at
    // all), so the light threads the open arch and spreads
    // on the far side, as a step does and as the server's
    // own throw reckons (computeTileLight bars a throw at
    // the same segments).
    // What the client derives here is only WHERE the
    // standing sources stand — read from the same served
    // record the server reckons from (grown seeds, the
    // buildings list, the edge works, the written workings)
    // — and draws their glow. The layer lies over the
    // GROUND, seated with the terrain, below every building
    // and figure; figures are never darkened (the
    // readability law). No SVG filters, so the iPad stays
    // smooth: gradients and a bounded count of shapes,
    // rendered from the one-pass snapshot like every layer
    // here — never per frame.
    const lightLayer = (() => {
      type GlowSource = { x: number; y: number; key: string };
      const strong: GlowSource[] = []; // FIGHTING: beacon-class
      const faint: GlowSource[] = [];  // FAINT: shrooms, runes, wards
      const tileById = new Map(tiles.map(t => [t.id, t]));
      // Beacon-class seeds: grown to the Beacon or the
      // Bastion and standing on the land (the server's own
      // reckoning: fallen, held, first — a corrupted seed's
      // light is in the dark's hands and gives nothing).
      for (const sd of mapSeeds) {
        if (sd.stage !== "beacon" && sd.stage !== "bastion") continue;
        if (sd.state !== "fallen" && sd.state !== "held" && sd.state !== "first") continue;
        const t = tileById.get(sd.tileId);
        if (!t) continue;
        const { cx, cy } = tilePos(t);
        strong.push({ x: cx, y: cy + size * 0.12, key: `seed-${sd.id}` });
      }
      // The buildings made of light: the Bastion (fighting)
      // and the glowing Dream Shrooms (faint, on their hex).
      for (const b of buildings) {
        const t = tileById.get(b.tileId);
        if (!t) continue;
        if (b.buildingType !== "bastion" && b.buildingType !== "dream-wheat") continue;
        const { cx, cy } = tilePos(t);
        if (b.buildingType === "bastion") strong.push({ x: cx, y: cy + size * 0.12, key: `bastion-${b.id}` });
        else faint.push({ x: cx, y: cy, key: `shroom-${b.id}` });
      }
      // Runes and wards standing on the field — the edge
      // works and the Written Light workings — faint on
      // their own hex, one glow per hex however many stand.
      const faintHexSeen = new Set<string>();
      const addFaintAt = (q: number, r: number, key: string) => {
        const t = tiles.find(tt => tt.q === q && tt.r === r);
        if (!t) return;
        const hk = `${t.q},${t.r}`;
        if (faintHexSeen.has(hk)) return;
        faintHexSeen.add(hk);
        const { cx, cy } = tilePos(t);
        faint.push({ x: cx, y: cy, key });
      };
      for (const w of workings) {
        if (w.kind !== "rune" && w.kind !== "ward") continue;
        if (w.q != null && w.r != null) addFaintAt(w.q, w.r, `work-${w.id}`);
        else if (w.tileId != null) { const t = tileById.get(w.tileId); if (t) addFaintAt(t.q, t.r, `work-${w.id}`); }
      }
      // THE GLOW'S MEASURE (Nigel's amendment, 2026-10-27:
      // bigger, wider, stronger): the FIGHTING glow's rim
      // stands ~3 hex widths from its heart (it was ~2),
      // the heart itself — the bright core — spans ~1.45
      // (it was ~0.95), and the dusk's answering hole
      // feathers out to ~2.9, so the two rims meet.
      const GLOW_RX = size * 3.05, GLOW_RY = GLOW_RX * 0.55;
      const CORE_RX = size * 1.45, CORE_RY = CORE_RX * 0.58;
      const FAINT_RX = size * 0.95, FAINT_RY = FAINT_RX * 0.55;
      const HOLE_RX = size * 2.9, HOLE_RY = HOLE_RX * 0.55;
      // THE BLOCKING SEGMENTS — the standing geometry the
      // light may not cross, read from the same records
      // the server's throw reads: the construction's
      // walls and doors stand by collisionSegments — a
      // door's two standing parts, its open middle no
      // segment at all. (The book's wards bar the server's
      // per-hex throw at their edge; they cast no shade
      // volume here — their glow is their own. Edge Works'
      // walls and wards stood as segments too, until the
      // system was removed whole, Nigel 2026-10-27.)
      type BlockSeg = { ax: number; ay: number; bx: number; by: number; key: string };
      const blockSegs: BlockSeg[] = [];
      for (const p of buildPieces) {
        if (!isWallKind(p.kind)) continue;
        const fp = (pt: [number, number]) => { const { px, py } = isoOffset(pt[0], pt[1], size); return { x: originX + px, y: originY + py }; };
        collisionSegments(p.kind, p.footprint).forEach(([a, b], i) => {
          const A = fp(a), B = fp(b);
          blockSegs.push({ ax: A.x, ay: A.y, bx: B.x, by: B.y, key: `piece-${p.id}:${i}` });
        });
      }
      // THE DUSK: one continuous wash over the whole land —
      // every tile's face as a subpath of a SINGLE path, so
      // no hex edge can ever show inside it — with the
      // sources' areas lifted out of it through a mask (the
      // glow holes in the defs below): where a beacon
      // stands the dusk is gone entirely, feathering back
      // to full dusk at the glow's rim; a faint source lifts
      // its own ground only part-way.
      const duskSubpaths: string[] = [];
      // THE CURSED LAND'S RELIEF FROM THE DUSK (Nigel,
      // 2026-11-10 — from his play: chunks of the homeland
      // read as empty black tiles): the cursed face is
      // near-black deep-red ink, and the flat dusk crushed
      // it to a void. Over cursed ground the dusk's mask is
      // laid at a grey, so the veil falls from 0.44 to a
      // quarter (0.25) and the ink reads as dark living
      // land. It is a veil only: the light sources' holes
      // are laid over it in the mask below and still rule
      // near a beacon, and the server's light reckoning is
      // untouched.
      // THE RELIEF'S SHAPE — ONE CONTINUOUS WASH (Nigel's
      // rework ruling, 2026-11-10 18:15 EST, refusing the
      // first build's one exact hex per tile: "light is
      // being trapped inside hex's and not continuous" —
      // "Rework it: one continuous wash over the cursed
      // land"): cursed tiles that touch form ONE REGION;
      // each region's cells are melted into a single
      // outline (an edge two cells share is interior and
      // cancels), and the outline is laid in the mask as a
      // full-strength core wearing a half-strength rim
      // band outside itself, so the veil steps down
      // gradually across the frontier and spills a whisper
      // onto the clean side — light pooling, never celled.
      // No hex-shaped relief geometry remains anywhere. A
      // floating cursed tile hovers apart from the ground:
      // it is a region of one at its risen seat, a small
      // soft pool. The region's heart keeps the sanctioned
      // grey below; the rim softens only the frontier.
      // (A Gaussian blur over the outline was tried first
      // and fell on the proof drive's evidence: with the
      // wash live the renderer pegged a core and a
      // screenshot starved past its 600 s window, where
      // the unblurred builds answer at once — the stepped
      // rim carries the same law for the price of one
      // extra path per region.)
      const CURSED_DUSK_MASK = "#919191"; // luminance 145/255: 0.44 × 145/255 ≈ 0.25
      const CURSED_RIM_MASK = "#c8c8c8"; // luminance 200/255: 0.44 × 200/255 ≈ 0.345, the half-strength rim
      // The rim band: half a hex size wide (≈ a quarter
      // of a hex width) outside the region's outline,
      // drawn as a stroke of twice that width centred on
      // the outline — its inner half hides under the core.
      const WASH_RIM = size * 0.5;
      const cursedCells: { q: number; r: number; floats: boolean; verts: [number, number][] }[] = [];
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const t of sortedTiles) {
        const { cx, cy } = tilePos(t);
        const lift = t.cursed ? 0 : -5; // the terrain layer's own seat
        const pts = hexCellPoints(cx, cy + lift / zoom, size).split(" ");
        duskSubpaths.push(`M${pts.join(" L")} Z`);
        if (t.cursed) {
          cursedCells.push({ q: t.q, r: t.r, floats: tileFloats(t), verts: hexCellVertices(cx, cy, size) });
        }
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
      }
      const duskPath = duskSubpaths.join(" ");
      const maskX = minX - size * 3, maskY = minY - size * 3;
      const maskW = (maxX - minX) + size * 6, maskH = (maxY - minY) + size * 6;
      // The regions: grounded cursed tiles join by axial
      // touch (tiles stacked on one hex join too); each
      // floating cursed tile stands alone.
      const RELIEF_DIRS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
      const groundByHex = new Map<string, number[]>();
      cursedCells.forEach((c, i) => {
        if (c.floats) return;
        const k = `${c.q},${c.r}`;
        const arr = groundByHex.get(k) ?? [];
        arr.push(i);
        groundByHex.set(k, arr);
      });
      const regionOf = new Array<number>(cursedCells.length).fill(-1);
      const reliefRegions: number[][] = [];
      cursedCells.forEach((c, i) => {
        if (regionOf[i] >= 0) return;
        const id = reliefRegions.length;
        regionOf[i] = id;
        if (c.floats) { reliefRegions.push([i]); return; }
        const members: number[] = [];
        const stack = [i];
        while (stack.length) {
          const j = stack.pop()!;
          members.push(j);
          const cj = cursedCells[j];
          const keys = [`${cj.q},${cj.r}`, ...RELIEF_DIRS.map(([dq, dr]) => `${cj.q + dq},${cj.r + dr}`)];
          for (const k of keys) for (const n of groundByHex.get(k) ?? []) {
            if (regionOf[n] < 0) { regionOf[n] = id; stack.push(n); }
          }
        }
        reliefRegions.push(members);
      });
      // Melt each region into one outline: count every
      // cell edge; an edge counted twice is interior and
      // cancels; the edges counted once stitch into
      // boundary loops (even-odd fill keeps any hole a
      // region wraps around). Vertices are matched on
      // the same tenth-of-a-unit grid the cells are
      // drawn to, so neighbours share exactly.
      const cursedWash: ReactNode[] = reliefRegions.map((members, ri) => {
        const qk = (x: number, y: number) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
        const edgeCount = new Map<string, number>();
        const edgeEnds = new Map<string, [string, string]>();
        for (const mi of members) {
          const verts = cursedCells[mi].verts;
          for (let e = 0; e < verts.length; e++) {
            const a = qk(verts[e][0], verts[e][1]);
            const b = qk(verts[(e + 1) % verts.length][0], verts[(e + 1) % verts.length][1]);
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1);
            if (!edgeEnds.has(key)) edgeEnds.set(key, [a, b]);
          }
        }
        const adj = new Map<string, { to: string; key: string }[]>();
        for (const [key, n] of edgeCount) {
          if (n !== 1) continue;
          const [a, b] = edgeEnds.get(key)!;
          const la = adj.get(a) ?? []; la.push({ to: b, key }); adj.set(a, la);
          const lb = adj.get(b) ?? []; lb.push({ to: a, key }); adj.set(b, lb);
        }
        const usedEdges = new Set<string>();
        const loops: string[] = [];
        for (const [key, n] of edgeCount) {
          if (n !== 1 || usedEdges.has(key)) continue;
          const [a0, b0] = edgeEnds.get(key)!;
          usedEdges.add(key);
          const walk: string[] = [a0, b0];
          let cur = b0;
          let guard = 0;
          while (cur !== a0 && guard++ < 100000) {
            const nxt = (adj.get(cur) ?? []).find((e) => !usedEdges.has(e.key));
            if (!nxt) break;
            usedEdges.add(nxt.key);
            cur = nxt.to;
            if (cur !== a0) walk.push(cur);
          }
          if (cur === a0 && walk.length >= 3) {
            loops.push(`M${walk.map((p) => p.split(",").map((v) => (Number(v) / 10).toFixed(1)).join(" ")).join(" L")} Z`);
          }
        }
        const d = loops.join(" ");
        return (
          <g key={`wash-${ri}`} data-cursed-region={ri}>
            <path d={d} fill="none" stroke={CURSED_RIM_MASK} strokeWidth={WASH_RIM * 2} strokeLinejoin="round" />
            <path d={d} fill={CURSED_DUSK_MASK} fillRule="evenodd" stroke="none" />
          </g>
        );
      });
      // SHADOWS: what stands in the light throws its shade
      // on the ground behind it, away from the nearest
      // strong source — towers at their drawn seats (the
      // pillar derivation) and the standing figures (the
      // field, the dark, the Tender). WALL RUNS are not
      // casters here any more: their shade is the blocking
      // volume below, thrown from the light itself.
      // h is the caster's height in hex measures; the shade
      // lengthens with the light's closeness.
      type OccPoint = { kind: "point"; x: number; y: number; h: number; w: number; key: string };
      const occ: OccPoint[] = [];
      {
        const seatsByTile = new Map<number, typeof buildings>();
        for (const b of buildings) {
          if (b.buildingType === "dream-wheat") continue;
          const arr = seatsByTile.get(b.tileId) ?? [];
          arr.push(b);
          seatsByTile.set(b.tileId, arr);
        }
        const bs = size * (BUILDING_BASE_SIZE / HEX_BASE_SIZE);
        const seatDrop = 0.7174 * (size - bs);
        for (const [tileId, arr] of seatsByTile) {
          const t = tileById.get(tileId);
          if (!t) continue;
          const { cx, cy } = tilePos(t);
          arr.forEach((b, bi) => {
            if (b.buildingType !== "watchtower") return;
            const p = arr.length === 1 ? { x: cx, y: cy + seatDrop } : { x: cx + (bi === 0 ? -size * 0.45 : size * 0.45), y: cy - size * 0.35 + seatDrop };
            occ.push({ kind: "point", x: p.x, y: p.y, h: 1.6, w: size * 0.30, key: `tower-${b.id}` });
          });
        }
      }
      for (const row of figureRows) {
        occ.push({ kind: "point", x: row.fx, y: row.fy, h: 0.7, w: size * 0.20, key: `fig-${row.placement.id}` });
      }
      for (const w of wanderers) {
        const t = tileById.get(w.tileId);
        if (!t) continue;
        const base = tilePos(t);
        const dp = isoOffset(w.posQ, w.posR, size);
        const dc = isoOffset(t.q, t.r, size);
        occ.push({ kind: "point", x: base.cx + (dp.px - dc.px), y: base.cy + (dp.py - dc.py), h: 0.6, w: size * 0.20, key: `dark-${w.id}` });
      }
      if (tenderFig) {
        occ.push({ kind: "point", x: landX(tenderFig.x), y: landY(tenderFig.y), h: 0.7, w: size * 0.22, key: "tender" });
      }
      const shadowNodes: ReactNode[] = [];
      if (strong.length) {
        for (const o of occ) {
          let best: GlowSource | null = null, bestD = Infinity;
          for (const s of strong) {
            const d = Math.hypot(o.x - s.x, o.y - s.y);
            if (d < bestD) { bestD = d; best = s; }
          }
          if (!best || bestD > size * 3 || bestD < size * 0.2) continue;
          const dx = (o.x - best.x) / bestD, dy = (o.y - best.y) / bestD;
          const prox = Math.max(0, 1 - bestD / (size * 3));
          const len = o.h * size * (0.5 + 0.8 * prox);
          const cxp = o.x + dx * len * 0.55, cyp = o.y + dy * len * 0.55;
          const deg = Math.atan2(dy, dx) * 180 / Math.PI;
          shadowNodes.push(
            <ellipse key={`shadow-${o.key}`} className="light-shadow" cx={cxp} cy={cyp}
              rx={len * 0.72 + o.w * 0.5} ry={Math.max(o.w * 0.62, len * 0.20)}
              transform={`rotate(${deg.toFixed(1)} ${cxp.toFixed(1)} ${cyp.toFixed(1)})`}
              fill="url(#land-shadow-soft)" />,
          );
          if (shadowNodes.length >= 80) break;
        }
      }
      // THE WALLS BLOCK THE LIGHT (Nigel's amendment): for
      // every strong source, each blocking segment throws a
      // SHADOW VOLUME — the segment's two ends carried along
      // their own rays from the source out to the glow's
      // rim. The volume works twice: it is cut out of the
      // source's glow (an even-odd clip: the whole plane
      // minus the volumes — the glow does not cross the
      // wall), and it is laid back over the ground as soft
      // shade, so the ground the glow may not reach reads
      // dark, feathering out at the rim. A doorway's gap
      // has no segment, so it cuts no volume: the glow
      // threads it in a widening tongue, exactly the
      // passage the server's throw allows. The dusk's own
      // radial lift is not wall-aware — the shade volume
      // carries the darkness behind the wall (an honest
      // approximation where two sources' lights overlap:
      // one source's shade can dim another's glow).
      const blockNodes: ReactNode[] = [];
      const blockDefs: ReactNode[] = [];
      const clipDefs: ReactNode[] = [];
      const clipIdFor = new Map<string, string>();
      if (strong.length && blockSegs.length) {
        // The glow ellipse's boundary distance along a ray.
        const rimAt = (ux: number, uy: number) =>
          1 / Math.sqrt((ux / GLOW_RX) ** 2 + (uy / GLOW_RY) ** 2);
        const clipX = minX - size * 4, clipY = minY - size * 4;
        const clipW = (maxX - minX) + size * 8, clipH = (maxY - minY) + size * 8;
        const plane = `M${clipX.toFixed(1)} ${clipY.toFixed(1)} H${(clipX + clipW).toFixed(1)} V${(clipY + clipH).toFixed(1)} H${clipX.toFixed(1)} Z`;
        for (const s of strong) {
          const sid = s.key.replace(/[^a-zA-Z0-9_-]/g, "_");
          const vols: string[] = [];
          for (const g of blockSegs) {
            if (blockNodes.length + shadowNodes.length >= 128) break;
            const ext = (x: number, y: number) => {
              const vx = x - s.x, vy = y - s.y;
              const L = Math.hypot(vx, vy) || 1;
              const reach = rimAt(vx / L, vy / L) * 1.12;
              const d = Math.max(L, reach);
              return [s.x + (vx / L) * d, s.y + (vy / L) * d] as const;
            };
            const tOf = (x: number, y: number) =>
              Math.sqrt(((x - s.x) / GLOW_RX) ** 2 + ((y - s.y) / GLOW_RY) ** 2);
            const tA = tOf(g.ax, g.ay), tB = tOf(g.bx, g.by);
            if (Math.min(tA, tB) > 1.12 || Math.max(tA, tB) < 0.1) continue;
            const [ax2, ay2] = ext(g.ax, g.ay);
            const [bx2, by2] = ext(g.bx, g.by);
            const dPath = `M${g.ax.toFixed(1)} ${g.ay.toFixed(1)} L${g.bx.toFixed(1)} ${g.by.toFixed(1)} L${bx2.toFixed(1)} ${by2.toFixed(1)} L${ax2.toFixed(1)} ${ay2.toFixed(1)} Z`;
            vols.push(dPath);
            const gid = `land-block-${sid}-${g.key.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
            const mx = (g.ax + g.bx) / 2, my = (g.ay + g.by) / 2;
            const fx = (ax2 + bx2) / 2, fy = (ay2 + by2) / 2;
            blockDefs.push(
              <linearGradient key={gid} id={gid} gradientUnits="userSpaceOnUse"
                x1={mx} y1={my} x2={fx} y2={fy}>
                <stop offset="0%" stopColor="#04060e" stopOpacity={0.52} />
                <stop offset="55%" stopColor="#04060e" stopOpacity={0.27} />
                <stop offset="100%" stopColor="#04060e" stopOpacity={0} />
              </linearGradient>,
            );
            blockNodes.push(
              <polygon key={`block-${sid}-${g.key}`} className="light-block"
                data-block={g.key} data-src={s.key}
                data-seg={`${g.ax.toFixed(1)},${g.ay.toFixed(1)},${g.bx.toFixed(1)},${g.by.toFixed(1)}`}
                points={`${g.ax.toFixed(1)},${g.ay.toFixed(1)} ${g.bx.toFixed(1)},${g.by.toFixed(1)} ${bx2.toFixed(1)},${by2.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}`}
                fill={`url(#${gid})`} />,
            );
          }
          if (vols.length) {
            const cid = `land-clip-${sid}`;
            clipIdFor.set(s.key, cid);
            clipDefs.push(
              <clipPath key={cid} id={cid}>
                <path d={`${plane} ${vols.join(" ")}`} clipRule="evenodd" />
              </clipPath>,
            );
          }
        }
      }
      return (
        <g key="land-light" className="light-layer" pointerEvents="none">
          <defs>
            <radialGradient id="land-glow-strong">
              <stop offset="0%" stopColor="#ffe9b2" stopOpacity={0.62} />
              <stop offset="40%" stopColor="#ffd88f" stopOpacity={0.42} />
              <stop offset="70%" stopColor="#ffc670" stopOpacity={0.20} />
              <stop offset="100%" stopColor="#ffbe64" stopOpacity={0} />
            </radialGradient>
            <radialGradient id="land-glow-core">
              <stop offset="0%" stopColor="#fff4cd" stopOpacity={0.60} />
              <stop offset="60%" stopColor="#ffecb4" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#ffecb4" stopOpacity={0} />
            </radialGradient>
            <radialGradient id="land-glow-faint">
              <stop offset="0%" stopColor="#fff0c8" stopOpacity={0.19} />
              <stop offset="55%" stopColor="#ffeec3" stopOpacity={0.09} />
              <stop offset="100%" stopColor="#ffeec3" stopOpacity={0} />
            </radialGradient>
            <radialGradient id="land-shadow-soft">
              <stop offset="0%" stopColor="#04060e" stopOpacity={0.42} />
              <stop offset="60%" stopColor="#04060e" stopOpacity={0.24} />
              <stop offset="100%" stopColor="#04060e" stopOpacity={0} />
            </radialGradient>
            <radialGradient id="land-dusk-hole-strong">
              <stop offset="0%" stopColor="#000000" />
              <stop offset="45%" stopColor="#141414" />
              <stop offset="75%" stopColor="#6f6f6f" />
              <stop offset="100%" stopColor="#ffffff" />
            </radialGradient>
            <radialGradient id="land-dusk-hole-faint">
              <stop offset="0%" stopColor="#6a6a6a" />
              <stop offset="70%" stopColor="#b5b5b5" />
              <stop offset="100%" stopColor="#ffffff" />
            </radialGradient>
            <mask id="land-dusk-mask" maskUnits="userSpaceOnUse" x={maskX} y={maskY} width={maskW} height={maskH}>
              <rect x={maskX} y={maskY} width={maskW} height={maskH} fill="#ffffff" />
              {cursedWash}
              {strong.map(s => (
                <ellipse key={`hole-${s.key}`} cx={s.x} cy={s.y} rx={HOLE_RX} ry={HOLE_RY} fill="url(#land-dusk-hole-strong)" />
              ))}
              {faint.map(s => (
                <ellipse key={`hole-${s.key}`} cx={s.x} cy={s.y} rx={FAINT_RX} ry={FAINT_RY} fill="url(#land-dusk-hole-faint)" />
              ))}
            </mask>
            {blockDefs}
            {clipDefs}
          </defs>
          <path className="light-dusk" d={duskPath} fill="rgba(7,9,22,0.44)" mask="url(#land-dusk-mask)" />
          {strong.map(s => (
            <g key={`glow-${s.key}`} clipPath={clipIdFor.get(s.key) ? `url(#${clipIdFor.get(s.key)})` : undefined}>
              <ellipse className="light-glow" data-glow="fighting" cx={s.x} cy={s.y} rx={GLOW_RX} ry={GLOW_RY} fill="url(#land-glow-strong)" />
              <ellipse className="light-glow" data-glow="core" cx={s.x} cy={s.y} rx={CORE_RX} ry={CORE_RY} fill="url(#land-glow-core)" />
            </g>
          ))}
          {faint.map(s => (
            <ellipse key={`glow-${s.key}`} className="light-glow" data-glow="faint" cx={s.x} cy={s.y} rx={FAINT_RX} ry={FAINT_RY} fill="url(#land-glow-faint)" />
          ))}
          {blockNodes}
          {shadowNodes}
        </g>
      );
    })();
    // THE VOID AT THE EDGE (the Building System, 2026-10-19):
    // empty hexes beside the land are the founding ground — a
    // faint dashed cell on the nothing, and a tap opens the
    // work. The map is the UI: no panel decides where land may
    // be born; the edge itself offers.
    const ghostLayer = (() => {
      const have = new Set(tiles.map(t => `${t.q},${t.r}`));
      const seen = new Set<string>();
      const ghosts: { q: number; r: number }[] = [];
      const DIRS6 = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
      for (const t of tiles) {
        if (tileFloats(t)) continue;
        for (const [dq, dr] of DIRS6) {
          const q = t.q + dq, r = t.r + dr, key = `${q},${r}`;
          if (have.has(key) || seen.has(key)) continue;
          seen.add(key);
          ghosts.push({ q, r });
        }
      }
      return (
        <g key="build-ghosts">
          {ghosts.map(g => {
            const c = tilePos({ q: g.q, r: g.r, height: 1 } as any);
            return (
              <polygon key={`ghost-${g.q},${g.r}`} points={hexCellPoints(c.cx, c.cy, size, 0.94)}
                fill="rgba(212,175,106,0.05)" stroke="rgba(212,175,106,0.4)" strokeWidth={1.1 / zoom} strokeDasharray={`${4 / zoom} ${4 / zoom}`} strokeLinejoin="round"
                style={{ cursor: "pointer" }}
                onClick={(e) => { e.stopPropagation(); openBuildGhost(g.q, g.r); }}>
                <title>Unmade ground — found a new hex here</title>
              </polygon>
            );
          })}
        </g>
      );
    })();
    // Selection layers (fix list #13, refined) — drawn as the LAST
    // layers of the map, above terrain art and creatures, below the
    // modal UI, all from the fitted cell geometry:
    //  · HOVER (desktop): a soft gold glow on the hex under the cursor
    //    while a targeting flow is armed — the hex you are about to
    //    select.
    //  · MIST (touch, and the building flow's pending tile): a pale,
    //    translucent wash — this hex is about to be acted on, not yet
    //    committed; the confirm bar (or the builder popup) decides.
    //  · SHINE (committed): the gold double outline + chevron on the
    //    hex the tap chose, while its action resolves.
    const flowArmed = purifyTargeting || moveTargeting || !!selectedBuilding;
    const mistTileId = hexConfirm?.tileId ?? pendingTile;
    const cellLayer = (tileId: number | null, kind: "hover" | "mist" | "shine") => {
      if (tileId === null) return null;
      const tile = tiles.find(t => t.id === tileId);
      if (!tile) return null;
      const { cx, cy } = tilePos(tile);
      const s = size;
      const lift = tile.cursed ? 0 : -5; // match the terrain layer's lift
      if (kind === "hover") {
        return (
          <g key="target-hex-hover" transform={`translate(0,${lift / zoom})`} pointerEvents="none">
            <polygon points={hexCellPoints(cx, cy, s)} fill="rgba(255,215,0,0.07)" stroke="rgba(255,215,0,0.55)" strokeWidth={1.5 / zoom} strokeLinejoin="round" />
          </g>
        );
      }
      if (kind === "mist") {
        return (
          <g key="target-hex-mist" className="target-hex-mist" transform={`translate(0,${lift / zoom})`} pointerEvents="none">
            <polygon points={hexCellPoints(cx, cy, s)} fill="rgba(255,244,214,0.20)" stroke="rgba(255,236,180,0.85)" strokeWidth={2 / zoom} strokeDasharray={`${5 / zoom} ${4 / zoom}`} strokeLinejoin="round" />
            <polygon points={hexCellPoints(cx, cy, s, 0.82)} fill="rgba(255,248,228,0.12)" stroke="none" />
          </g>
        );
      }
      return (
        <g key="target-hex-marker" className="target-hex-marker" transform={`translate(0,${lift / zoom})`} pointerEvents="none">
          <polygon className="target-hex-pulse" points={hexCellPoints(cx, cy, s, 1.05)} fill="rgba(255,215,0,0.10)" stroke="#ffd700" strokeWidth={3 / zoom} strokeLinejoin="round" />
          <polygon points={hexCellPoints(cx, cy, s, 0.93)} fill="none" stroke="#ffedb0" strokeWidth={1.5 / zoom} strokeLinejoin="round" />
          <g>
            <animateTransform attributeName="transform" type="translate" values={`0 0; 0 ${3 / zoom}; 0 0`} dur="1.6s" repeatCount="indefinite" />
            <polygon points={`${cx - 7 / zoom},${cy - s * 1.14} ${cx + 7 / zoom},${cy - s * 1.14} ${cx},${cy - s * 0.82}`} fill="#ffd700" stroke="#7a5c00" strokeWidth={0.75 / zoom} strokeLinejoin="round" />
          </g>
        </g>
      );
    };
    const hoverLayer = !touchMode && flowArmed && hoverHexId !== null && hoverHexId !== mistTileId && hoverHexId !== targetHexId
      ? cellLayer(hoverHexId, "hover") : null;
    const mistLayer = cellLayer(mistTileId, "mist");
    const targetMarker = cellLayer(targetHexId, "shine");
    // The Written Light standing on the land (the Grimoire):
    // wards burn along their edge with their glyph at its heart,
    // runes sleep on their hex's floor. A Trees pales as it is
    // spent, like a wall. In casting mode, the anchor hex's free
    // edges glow violet and take the tap that raises the ward.
    const workingsLayer = (
      <g key="workings">
        {workings.map((w) => {
          // THE DELIVERY'S HAND-OFF (Nigel, 2026-10-24): a
          // Blade still flying in from its caster is not yet
          // drawn standing — the glyph in the air IS this
          // writing; when the flight lands, the planted
          // glyph stands in its place.
          if (w.engine === "blade" && bladeCastFlights.some((f) => f.workingId === w.id && marchNow - f.bornAt < BLADE_CAST_MS)) return null;
          const img = grimGlyphImg(w.spellKey);
          const filter = `${GRIM_HUE_FILTERS[w.hue] ?? "none"} drop-shadow(0 0 ${5 / zoom}px ${GRIM_HUE_GLOWS[w.hue] ?? "#ffd98a"})`;
          const spName = grim?.spells.find((sp) => sp.key === w.spellKey)?.name ?? w.spellKey;
          const title = `${spName} — ${w.kind}${w.engine === "trees" ? ` · ❤${w.hp}` : ""}${w.engine === "seal" ? ` · ❤${w.hp} · ${Math.max(0, (w.nums.stops ?? 3) - w.stops)} stops left` : ""}${w.engine === "lattice" ? ` · ❤${w.hp}` : ""}${w.engine === "blade" ? ` · ${w.charges} looses left` : ""}${w.engine === "springblade" ? ` · ${w.charges} springs left` : ""}${w.pour > 0 ? ` · ${w.pour} attunement slot${w.pour === 1 ? "" : "s"} carried` : ""}`;
          if (w.kind === "ward" && typeof (w.nums as any)?.linePx === "number") {
            // A WARD CAST IN A T (Nigel, 2026-10-24 22:35):
            // the crossbar drawn where it stands — centred
            // on its cast point, running along its stored
            // direction for its stored length — in the edge
            // wards' own grammar of light.
            const wt = w.tileId != null ? tiles.find((tt) => tt.id === w.tileId) : null;
            const wn = w.nums as any;
            const cAxial = (typeof wn.aimQ === "number" && wt) ? { q: wn.aimQ, r: wn.aimR } : (wt ? { q: wt.q, r: wt.r } : { q: w.q ?? 0, r: w.r ?? 0 });
            const base = wt ? tilePos(wt) : (() => { const { px, py } = isoOffset(cAxial.q, cAxial.r, size); return { cx: originX + px, cy: originY + py }; })();
            const baseAxial = wt ? { q: wt.q, r: wt.r } : cAxial;
            const toScreen = (aq: number, ar: number) => {
              const dp = isoOffset(aq, ar, size);
              const dc = isoOffset(baseAxial.q, baseAxial.r, size);
              return { x: base.cx + (dp.px - dc.px), y: base.cy + (dp.py - dc.py) };
            };
            const half = (Number(wn.lineLen ?? 0) || 0) / 2;
            const e1 = toScreen(cAxial.q - wn.linePx * half, cAxial.r - wn.linePr * half);
            const e2 = toScreen(cAxial.q + wn.linePx * half, cAxial.r + wn.linePr * half);
            const mid = toScreen(cAxial.q, cAxial.r);
            const frac = w.engine === "trees" ? Math.max(0, Math.min(1, w.hp / Math.max(1, w.maxHp || (w.nums.hp ?? 8)))) : w.engine === "seal" ? Math.max(0, Math.min(1, w.hp / Math.max(1, w.maxHp || 6))) : 1;
            return (
              <g key={w.id} opacity={(0.35 + 0.65 * frac).toFixed(2)}>
                <title>{title}</title>
                <line x1={e1.x} y1={e1.y} x2={e2.x} y2={e2.y} stroke="rgba(183,166,255,0.30)" strokeWidth={size * 0.13} strokeLinecap="round" />
                <line x1={e1.x} y1={e1.y} x2={e2.x} y2={e2.y} stroke={GRIM_HUE_GLOWS[w.hue] ?? "#ffd98a"} strokeWidth={size * 0.045} strokeLinecap="round" opacity={0.85} />
                {img && <image href={img} x={mid.x - size * 0.21} y={mid.y - size * 0.21} width={size * 0.42} height={size * 0.42} style={{ filter }} pointerEvents="none" />}
              </g>
            );
          }
          if (w.kind === "ward" && w.q != null && w.r != null && w.dir != null) {
            const wt = tiles.find((tt) => tt.q === w.q && tt.r === w.r);
            const c = wt ? tilePos(wt) : (() => { const { px, py } = isoOffset(w.q, w.r, size); return { cx: originX + px, cy: originY + py }; })();
            const verts = hexCellVertices(c.cx, c.cy, size);
            const [x1, y1] = verts[w.dir];
            const [x2, y2] = verts[(w.dir + 1) % 6];
            const frac = w.engine === "trees" ? Math.max(0, Math.min(1, w.hp / Math.max(1, w.maxHp || (w.nums.hp ?? 8)))) : w.engine === "seal" ? Math.max(0, Math.min(1, w.hp / Math.max(1, w.maxHp || 6))) : 1;
            return (
              <g key={w.id} opacity={(0.35 + 0.65 * frac).toFixed(2)}>
                <title>{title}</title>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(183,166,255,0.30)" strokeWidth={size * 0.13} strokeLinecap="round" />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={GRIM_HUE_GLOWS[w.hue] ?? "#ffd98a"} strokeWidth={size * 0.045} strokeLinecap="round" opacity={0.85} />
                {img && <image href={img} x={(x1 + x2) / 2 - size * 0.21} y={(y1 + y2) / 2 - size * 0.21} width={size * 0.42} height={size * 0.42} style={{ filter }} pointerEvents="none" />}
              </g>
            );
          }
          const t = w.tileId != null ? tiles.find((tt) => tt.id === w.tileId) : null;
          if (!t) return null;
          const { cx, cy } = tilePos(t);
          // A working laid at a tapped point is drawn where
          // it was laid (2026-10-24): the point's screen
          // place, by the land's own iso delta from its
          // tile's heart — the pattern the figures' free
          // points are drawn by.
          let drawCx = cx, drawCy = cy;
          if ((w.kind === "rune" || w.kind === "spell" || w.engine === "springleaf")
            && typeof (w.nums as any)?.aimQ === "number" && typeof (w.nums as any)?.aimR === "number") {
            const dpA = isoOffset((w.nums as any).aimQ, (w.nums as any).aimR, size);
            const dcA = isoOffset(t.q, t.r, size);
            drawCx = cx + (dpA.px - dcA.px); drawCy = cy + (dpA.py - dcA.py);
          }
          if (w.engine === "springleaf") {
            // THE GROVE (Homeland Casting): this layer draws
            // ONLY her living glow on the ground — the radius
            // the server reckons her mending over, an ELLIPSE
            // squashed to the map's own angle (the light
            // face's 0.55 family: "all range calculation
            // displays should match the map angle", Nigel
            // 2026-10-27 — no true circles), its radius the
            // quartered truth with no padding. The Twin
            // Trees themselves STAND in the depth pass
            // below — Nigel's twin tree
            // sprigs, standing as trees, never a flat glyph
            // laid on the ground. Each rooted sapling keeps
            // its smaller glow likewise, half the mother's.
            const gNums = (w.nums ?? {}) as any;
            const radiusPx = size * (typeof gNums.radiusHexes === "number" ? gNums.radiusHexes : 0.5) * 1.45;
            const saps: { tileId: number; rooted?: boolean }[] = Array.isArray(gNums.saplings) ? gNums.saplings : [];
            return (
              <g key={w.id} opacity={0.92}>
                <title>{`${title} — a living grove; the company standing in her glow mends.`}</title>
                <ellipse className="grove-ring" data-grove-ring="mother" cx={drawCx} cy={drawCy} rx={radiusPx} ry={radiusPx * 0.55} fill="rgba(125,208,105,0.10)" stroke="rgba(125,208,105,0.35)" strokeWidth={1 / zoom} pointerEvents="none" />
                {saps.filter(s => s.rooted).map((s, i) => {
                  const st = tiles.find((tt) => tt.id === s.tileId);
                  if (!st) return null;
                  const sp2 = tilePos(st);
                  return <ellipse className="grove-ring" data-grove-ring="sapling" key={i} cx={sp2.cx} cy={sp2.cy} rx={radiusPx / 2} ry={(radiusPx / 2) * 0.55} fill="rgba(125,208,105,0.08)" stroke="rgba(125,208,105,0.25)" strokeWidth={0.7 / zoom} pointerEvents="none" />;
                })}
              </g>
            );
          }
          if (w.engine === "bats" || w.engine === "holdrune") {
            // THE NEW WORKINGS' OWN ART (Nigel, 2026-10-22;
            // ported whole 2026-10-23): the swarm drawn at
            // its quarry's standing point, the rune above
            // its held one's head — Nigel's frames, played
            // by workingFx at the page's own tempos. The
            // quarry is read from the working's own numbers
            // (the server's target), never invented here.
            const target = w.nums.targetId != null ? wanderers.find((x) => x.id === w.nums.targetId) : undefined;
            let fx = cx, fy = cy;
            if (target) {
              const tt2 = tiles.find((x) => x.id === target.tileId);
              if (tt2) {
                const tb = tilePos(tt2);
                const dp2 = isoOffset(target.posQ, target.posR, size);
                const dc2 = isoOffset(tt2.q, tt2.r, size);
                fx = tb.cx + (dp2.px - dc2.px); fy = tb.cy + (dp2.py - dc2.py);
              }
            }
            if (w.engine === "bats") {
              const bw = size * 1.7, bh = bw * (348 / 660);
              return (
                <g key={w.id} opacity={0.95}>
                  <title>{`${title} — the swarm hunts the strongest dark; ${Math.max(0, 3 - (w.nums.bites ?? 0))} bites remain.`}</title>
                  <image href={batsFrameAt(marchNow)} x={fx - bw / 2} y={fy - bh * 0.95} width={bw} height={bh} pointerEvents="none" />
                </g>
              );
            }
            const hw = size * 2.1, hh = hw * (388 / 768);
            return (
              <g key={w.id} opacity={0.95}>
                <title>{`${title} — the rune forms, crashes, and holds.`}</title>
                <image href={holdRuneFrameAt(marchNow, w.nums.bornAt ?? marchNow, w.nums.struckAt || null)} x={fx - hw / 2} y={fy - hh * 0.92} width={hw} height={hh} pointerEvents="none" />
              </g>
            );
          }
          // A RUNE'S DIAMETER, drawn (Nigel, 2026-10-24
          // 22:37): a writing's glyph stands at the size of
          // the footprint it was written with — the stored
          // diameter read at a gentle scale, so a diameter-1
          // writing stands exactly as writings have always
          // stood and a greater one stands greater.
          const diaScale = w.kind === "rune" ? 0.8 + 0.2 * (Number((w.nums as any)?.diameter ?? 1) || 1) : 1;
          if (w.engine === "shard") {
            // THE CROWN SHARD (Nigel, 2026-10-23 — Recovery
            // R5): at the Table its animated glyph hangs over
            // the hex it dooms; here it HOVERS the same way —
            // raised above its hex's floor, bobbing over the
            // shadow it casts, while it waits. When the
            // server's spring falls it, the working is spent
            // whole and gone from this layer, and the dark
            // beneath it shows the fall's harm — the
            // collapse is the glyph's absence and the wound,
            // as the Table tells it.
            const shardW = size * 0.68 * diaScale;
            return (
              <g key={w.id} opacity={0.95}>
                <title>{`${title} — it hovers over this hex, waiting for a dark thing of power ${w.nums.minPower ?? 5}+ to stand beneath it; then it falls on the whole hex.`}</title>
                <ellipse cx={drawCx} cy={drawCy + size * 0.20} rx={size * 0.30} ry={size * 0.10} fill="rgba(0,0,0,0.35)" pointerEvents="none" />
                <g>
                  <animateTransform attributeName="transform" type="translate" values={`0 ${(-size * 0.05).toFixed(2)}; 0 ${(size * 0.05).toFixed(2)}; 0 ${(-size * 0.05).toFixed(2)}`} dur="2.6s" repeatCount="indefinite" />
                  {img && <image href={img} x={drawCx - shardW / 2} y={drawCy - size * 0.98} width={shardW} height={shardW} style={{ filter }} pointerEvents="none" />}
                </g>
              </g>
            );
          }
          if (w.engine === "blade") {
            // THE BLADE LIES ON THE GROUND (Nigel, 2026-11-03):
            // written, the Blade FALLS flat on the ground like
            // the rune it is — no more an upright post on its
            // hex. It is drawn IN THE GROUND'S OWN PLANE: the
            // frame's axes are the land's iso basis itself, so
            // the blade foreshortens exactly as the hex face
            // beneath it does. The frame's +y (the glyph's own
            // tip — the art points down its canvas) is laid
            // along the facing stored in the writing's numbers
            // at the cast (faceQ/faceR, axial): away from where
            // the caster stood, fixed since that moment; its
            // +x along the ground's perpendicular of that
            // facing. A blade written before facings were kept
            // lies pointing the map's east — the fallback the
            // server itself swears by. Two blades on one hex
            // lie where each fell, at its own point and facing
            // — nothing stacks them on the hex's heart. (The
            // hue's glow rides the outer group, in the map's
            // own units, so the ground frame cannot swell it.)
            const bn = (w.nums ?? {}) as any;
            let fq = typeof bn.faceQ === "number" ? bn.faceQ : null;
            let fr = typeof bn.faceR === "number" ? bn.faceR : null;
            if (fq == null || fr == null) { const eLen = Math.sqrt(0.75); fq = 1 / eLen; fr = -0.5 / eLen; }
            const fLen = Math.sqrt(fq * fq + fq * fr + fr * fr) || 1; fq /= fLen; fr /= fLen;
            const pq = (-fq - 2 * fr) / Math.sqrt(3), pr = (2 * fq + fr) / Math.sqrt(3);
            const { u, v } = isoBasis(size);
            const axx = u[0] * pq + v[0] * pr, axy = u[1] * pq + v[1] * pr;
            const bxx = u[0] * fq + v[0] * fr, bxy = u[1] * fq + v[1] * fr;
            const bladeLen = 0.58 * diaScale;
            const bladeWid = bladeLen * (540 / 640);
            return (
              <g key={w.id} opacity={0.92} style={{ filter }} data-blade={w.id} data-face-q={fq.toFixed(4)} data-face-r={fr.toFixed(4)}>
                <title>{title}</title>
                <g transform={`matrix(${axx} ${axy} ${bxx} ${bxy} ${drawCx} ${drawCy})`}>
                  {img && <image href={img} x={-bladeWid / 2} y={-bladeLen / 2} width={bladeWid} height={bladeLen} pointerEvents="none" />}
                </g>
              </g>
            );
          }
          return (
            <g key={w.id} opacity={0.92}>
              <title>{title}</title>
              {img && <image href={img} x={drawCx - size * 0.30 * diaScale} y={drawCy - size * 0.30 * diaScale} width={size * 0.60 * diaScale} height={size * 0.60 * diaScale} style={{ filter }} pointerEvents="none" />}
            </g>
          );
        })}
      </g>
    );
    // SHARD RAIN FALLS (the rain's witness, 2026-11-03):
    // when the rain springs, the fall is drawn AS THE
    // SPELL'S OWN PROVING GROUND PLAYS IT — the demo of
    // 2026-10-17 (your_files/shard-rain-demo.html, where
    // the spell was proven before it was built), ported
    // WHOLE under the porting law (Nigel's correction,
    // 2026-11-03: "Shard rain plays the correct file in
    // the proving grounds"). The demo's measures, in its
    // own numbers: its hexes stand R=34 apart (centre
    // pitch √3·34 ≈ 58.9px), and the rain is ONE image
    // 380px wide — 6.45 pitches — centred on the cast
    // hex, its top 120px (0.316 of its width) above the
    // hex's centre, keeping its 16:9 shape, laid over
    // the ground screen-blended ("laid over the hexes
    // the meteor way: light on black, screen-blended,
    // so the blades fall"), and it stands 3700 ms while
    // the gif plays its full 3410 ms once through. Here
    // the pitch is this ground's own E-step between tile
    // centres, the anchor is the heart of the fall's
    // covered ground (the covered tiles stand symmetric
    // around the writing's hex, so their centroid is
    // that hex's heart), and the window is RAIN_FALL_MS.
    // HALVED (Nigel, 2026-11-03, on the ported fall:
    // "Reduce the size of the ui for shard rain by
    // 50%"): the image stands at HALF the demo's width —
    // 190px on its measure, 3.225 pitches — its height
    // keeping the 16:9 shape and its top (120/380 of its
    // width, a fraction OF the width) scaling with it.
    // His word amends the port; the file, the blend, the
    // centroid and the window are the port's, unchanged.
    // ONE image per fall — never a copy per hex. The
    // falls in rainFallFx are the server's witnessed
    // falls (noteRainFalls), never a local guess: a fall
    // stands here only because the sky truly opened over
    // dark standing on that ground.
    const rainFallLayer = (
      <g key="rain-falls" pointerEvents="none">
        {rainFallFx.map((f) => {
          const pts = f.tileIds
            .map((tid) => tiles.find((tt) => tt.id === tid))
            .filter((t): t is NonNullable<typeof t> => !!t)
            .map((t) => tilePos(t));
          if (!pts.length) return null;
          const cx = pts.reduce((a, p) => a + p.cx, 0) / pts.length;
          const cy = pts.reduce((a, p) => a + p.cy, 0) / pts.length;
          const step = isoOffset(1, 0, size);
          const pitch = Math.hypot(step.px, step.py);
          const w = pitch * (190 / (Math.sqrt(3) * 34));
          return (
            <image key={`rain-${f.id}`} data-rain-fall={f.id}
              href={ANIMATED_GLYPH.shardrain}
              x={cx - w / 2} y={cy - w * (120 / 380)} width={w} height={w * (360 / 640)}
              style={{ mixBlendMode: "screen" }} />
          );
        })}
      </g>
    );
    // The ward aim layer the two-tap flow once drew (the
    // anchor hex's glowing edges) is GONE (Nigel, 2026-10-24
    // 22:35): one tap aims a ward completely now, in a T —
    // there is no second tap for a layer to guide.
    // ── THE CONSTRUCTION (the Hex Building System, slice 1) ──
    // The pieces stand on their own FOOTPRINTS — the axial
    // polygons the server serves — drawn through the land's own
    // lattice (landPt, the tilePos reckoning for a free point),
    // so they can never drift from the hexes. The faces are the
    // PLATE GEOMETRY standing in the world's ink manner: pale
    // stone for a square foundation, warm earth for a triangle
    // floor; the rim speaks the derivation — gold for protected
    // (purified ground beneath all of it), a broken rim where
    // the curse or the void lies beneath. Walls rise one measure
    // of the wall's own height from their edge; a door stands as
    // its two parts, the middle open. These are standing
    // geometry, honestly — the faces Nigel draws are his hand's,
    // and they will wear them when they come.
    // THE FACES CAME (2026-10-26): his drawn faces now wear the
    // triangles, the walls and the doors (buildingFaces.ts).
    // THE SQUARE'S FACE CAME (2026-10-28): the square foundation
    // wears his flat slab panel from "Build 1.psd" (L19), seated
    // by the same affine law as the wedges; the rim still speaks
    // the derivation over every face.
    const landPt = (q: number, r: number): { x: number; y: number } => {
      const { px, py } = isoOffset(q, r, size);
      return { x: originX + px, y: originY + py };
    };
    const polyPts = (poly: Pt[]): string =>
      poly.map(([q, r]) => { const s = landPt(q, r); return `${s.x.toFixed(1)},${s.y.toFixed(1)}`; }).join(" ");
    // A points string as a closed path — the rise's clip
    // windows are cut as paths, never polygons, so the floors'
    // polygon on the land stays the rim alone (the map's own
    // proofs count floor polygons as floors).
    const ptsPath = (pts: string): string => `M${pts.trim().split(/\s+/).join(" L")} Z`;
    // THE STONE CAST's drawing measures, and BUILDING RIDES
    // THE TILE: a piece stands on its tile's own lift — the
    // tray steps and the floating isle's hover, read by the
    // very formula the tiles draw themselves by (tilePos
    // above) — so when the tile rises, the piece rises with
    // it. A piece not yet fully risen also sits SUNK by the
    // un-emerged share of the wall's rise (BUILD_WALL_H): it
    // is coming up out of the ground, not appearing.
    const axialRoundForPiece = (q: number, r: number): { q: number; r: number } => {
      const y = -q - r;
      let rq = Math.round(q), ry = Math.round(y), rr = Math.round(r);
      const dq = Math.abs(rq - q), dy = Math.abs(ry - y), dr = Math.abs(rr - r);
      if (dq > dy && dq > dr) rq = -ry - rr; else if (dy > dr) ry = -rq - rr; else rr = -rq - ry;
      return { q: rq, r: rr };
    };
    const pieceTileOf = (p: BuildPiece): any | null => {
      if (!p.footprint.length) return null;
      const cq = p.footprint.reduce((s, v) => s + v[0], 0) / p.footprint.length;
      const cr = p.footprint.reduce((s, v) => s + v[1], 0) / p.footprint.length;
      const h = axialRoundForPiece(cq, cr);
      const at = tiles.filter(t => t.q === h.q && t.r === h.r);
      if (!at.length) return null;
      return at.find(t => (t.z ?? 0) === (p.z ?? 0)) ?? at.reduce((a, b) => ((a.z ?? 0) >= (b.z ?? 0) ? a : b));
    };
    const pieceLiftY = (p: BuildPiece): number => {
      const t = pieceTileOf(p);
      if (!t) return 0;
      return -(Math.max(1, t.height || 1) - 1) * TRAY_LIFT - floatRise(size, t.z);
    };
    const BUILD_WALL_H = 30; // the wall's rise, in land units — and a floor's emergence depth: the Stone Cast sinks an unrisen piece by the un-emerged share of this same measure
    // THE FLOOR'S THICKNESS (Nigel, 2026-11-10 — "the floor
    // tiles in building aren't being shown with their thickness
    // edge — they are just flat"): a FINISHED floor (frac ≥ 1)
    // wears a code-drawn thickness band along its outer
    // southern edges: the footprint's southern boundary extruded
    // straight down by FLOOR_SLAB_D land units, painted in the
    // land's own cliff family — the translucent black wash of
    // terrainArt's cliffSide (0.34 at the face, deepening to
    // 0.60, easing to 0.30 at the tip), served here as one
    // gradient over the band's own depth so a thin slab reads
    // its shallow slice of the same fall. The band hugs the
    // footprint's own geometry (plate → axial → land through the
    // standing landPt, riding the tile's lift like the face
    // does), so it can never drift from the floor it thickens.
    // AN EDGE IS OUTER when the two floors' shared-edge
    // reckoning finds no sibling floor across it: an edge two
    // floors share is INTERIOR and wears no band (the six
    // wedges of one hex band only around their outside, exactly
    // as a floating group's body hangs only on its outer
    // edges); an edge shared with a WALL is NOT interior — the
    // wall stands ON the floor's edge and the slab still falls
    // beneath it. The band paints INSIDE the piece's own group,
    // under its face, and the floors paint in the ground's own
    // dressing order (this layer), never in the standings — so
    // a figure standing south of a floor always paints over its
    // band, and the band never over a figure. While a floor is
    // still rising (frac < 1) nothing here draws: the rise's
    // own apron clip stands untouched, exactly as it stood.
    const FLOOR_SLAB_D = 9;
    const floorPiecesAll = buildPieces.filter(p => p.kind === "triangle" || p.kind === "square");
    const floorEdgeUsers = new Map<string, number>();
    for (const fp of floorPiecesAll) {
      const n = fp.footprint.length;
      for (let i = 0; i < n; i++) {
        const a = fp.footprint[i], b = fp.footprint[(i + 1) % n];
        const key = [a, b].map(v => `${Math.round(v[0] * 1000)},${Math.round(v[1] * 1000)}`).sort().join("|");
        floorEdgeUsers.set(key, (floorEdgeUsers.get(key) ?? 0) + 1);
      }
    }
    // THE FLOORS' PAINTING ORDER (Nigel, 2026-11-13): the
    // floors paint BACK TO FRONT, in the ground's own dressing
    // order — the very reckoning the land sorts itself by:
    // groundKeyY of the ground a piece stands on (the tray
    // steps counted, the float rise not), the lower plane
    // first on one hex — and, last, the piece's own heart
    // within its hex, so the wedges of one hex also dress
    // north to south. NEVER placement order: a floor laid
    // first no longer paints first, so a southern floor's
    // rim, band and skirt can never be drawn under a northern
    // neighbour's corner, nor a northern one's over a southern
    // floor it should stand behind.
    const floorPaintKey = (p: BuildPiece): [number, number, number, number] => {
      const t = pieceTileOf(p);
      const cq = p.footprint.reduce((s, v) => s + v[0], 0) / (p.footprint.length || 1);
      const cr = p.footprint.reduce((s, v) => s + v[1], 0) / (p.footprint.length || 1);
      const c = landPt(cq, cr);
      return [t ? groundKeyY(t) : c.y, p.z ?? 0, c.y, p.id];
    };
    const floorPiecesOrdered = [...floorPiecesAll].sort((a, b) => {
      const ka = floorPaintKey(a), kb = floorPaintKey(b);
      for (let i = 0; i < ka.length; i++) { const d = ka[i] - kb[i]; if (d !== 0) return d; }
      return 0;
    });
    const buildFloorsLayer = (
      <g key="build-floors" className="build-floors" pointerEvents="none">
        <defs>
          <linearGradient id="floor-slab-wash" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="rgba(0,0,0,0.34)" />
            <stop offset="0.55" stopColor="rgba(0,0,0,0.52)" />
            <stop offset="0.85" stopColor="rgba(0,0,0,0.60)" />
            <stop offset="1" stopColor="rgba(0,0,0,0.30)" />
          </linearGradient>
        </defs>
        {floorPiecesOrdered.map(p => {
          // HIS FACE: a triangle wears the wedge drawn for its
          // orientation, seated by the exact affine of its three
          // corners (frame triangle onto footprint), so the six
          // wedges of one hex compose into his whole floor and
          // can never drift from the tiling. A square wears his
          // slab panel (Build 1.psd L19) by the same law — three
          // of its corners carried onto the footprint's, the
          // fourth following. The polygon remains beneath as
          // the fill alone; the rim stands over the face as
          // exterior-edge segments (the ONE RIM reckoning,
          // below).
          const face = p.kind === "triangle" ? triangleFaceFor(p.verts) : squareFaceFor(p.verts);
          const matrix = face ? affineFor(face.frame, face.order.map(idx => {
            const s = landPt(p.footprint[idx][0], p.footprint[idx][1]);
            return [s.x, s.y] as [number, number];
          })) : null;
          // THE RISE, DRAWN (remade 2026-10-29, Nigel's
          // correction): the floor emerges — sunk by the
          // un-emerged share of the rise, riding its tile's
          // lift (pieceLiftY) the whole way, and CLIPPED to
          // its seat: the window is the footprint ONLY, where
          // the floor will stand (lifted with its tile), so
          // the part still underground is never drawn — the
          // face itself is never scaled. (An earlier window
          // added an apron shifted 18 below the footprint
          // "for the slab's drawn skirt"; the thickness band
          // draws only at frac >= 1, when no clip applies, so
          // the apron served nothing and leaked the sunk face
          // below the seat — removed 2026-11-12, Nigel:
          // "we should not be able to see the tile while its
          // underground".)
          // The gravel churn rides every exposed border of the
          // footprint (the reckoning at the seat below).
          const frac = p.frac ?? 1;
          const liftY = pieceLiftY(p);
          const sinkY = (1 - frac) * BUILD_WALL_H + liftY;
          const clipId = `rise-clip-f${p.id}`;
          const liftedVerts = p.footprint.map(([q, r]) => { const s = landPt(q, r); return { x: s.x, y: s.y + liftY }; });
          const liftedPts = liftedVerts.map(v => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(" ");
          // THE CHURN'S BORDERS (Nigel, 2026-11-12 — "i want
          // the gravel effect to render at all boarders of the
          // piece that are visible following that boarder"):
          // the churn runs along EVERY exposed edge of the
          // footprint, not only the southern one. An edge is
          // EXPOSED when no sibling floor stands across it —
          // the very reckoning the thickness band below reads
          // (floorEdgeUsers): an edge two floors share is
          // interior and churns no more than it bands; an edge
          // shared with a WALL stays exposed, the wall stands
          // ON it and the seam still shows. The seats are the
          // lifted footprint's own edges, in stored order, so
          // each churn follows its border exactly, at its own
          // length (the churn's u reads the seat's length).
          const isInteriorEdge = (i: number): boolean => {
            const a = p.footprint[i], b = p.footprint[(i + 1) % p.footprint.length];
            const key = [a, b].map(v => `${Math.round(v[0] * 1000)},${Math.round(v[1] * 1000)}`).sort().join("|");
            return (floorEdgeUsers.get(key) ?? 0) > 1;
          };
          const churnEdges: { ax: number; ay: number; bx: number; by: number }[] = [];
          for (let i = 0; i < liftedVerts.length; i++) {
            if (isInteriorEdge(i)) continue;
            const A = liftedVerts[i], B = liftedVerts[(i + 1) % liftedVerts.length];
            churnEdges.push({ ax: A.x, ay: A.y, bx: B.x, by: B.y });
          }
          // THE THICKNESS BAND's geometry (see the reckoning
          // above the layer): the footprint's SOUTHERN
          // SILHOUETTE — its lower hull. An edge stands on the
          // hull when the footprint's own heart and a point
          // straight BELOW the edge lie on opposite sides of
          // the edge's line: the edge faces the ground, and the
          // slab's side hangs from it. (The hull test, not a
          // height threshold: a rhombus footprint's second
          // slant ends at its mid-height side corner and is
          // silhouette all the same.) Hull edges band WHOLE,
          // walked in stored order; consecutive edges sharing
          // a vertex merge into one band path; each kept
          // vertex is extruded straight down by FLOOR_SLAB_D.
          const bandPaths: string[] = [];
          if (frac >= 1) {
            const nV = liftedVerts.length;
            const isInterior = isInteriorEdge;
            const heartX = liftedVerts.reduce((s, v) => s + v.x, 0) / nV;
            const heartY = liftedVerts.reduce((s, v) => s + v.y, 0) / nV;
            const sideOf = (A: { x: number; y: number }, B: { x: number; y: number }, px: number, py: number) =>
              (B.x - A.x) * (py - A.y) - (B.y - A.y) * (px - A.x);
            const onHull = (A: { x: number; y: number }, B: { x: number; y: number }): boolean => {
              const sHeart = sideOf(A, B, heartX, heartY);
              const sBelow = sideOf(A, B, (A.x + B.x) / 2, (A.y + B.y) / 2 + 10);
              return sHeart * sBelow < 0;
            };
            const ptStr = (v: { x: number; y: number }) => `${v.x.toFixed(1)},${v.y.toFixed(1)}`;
            const openSegs: { x: number; y: number }[][] = [];
            for (let i = 0; i < nV; i++) {
              if (isInterior(i)) continue;
              const A = liftedVerts[i], B = liftedVerts[(i + 1) % nV];
              if (onHull(A, B)) openSegs.push([A, B]);
            }
            const samePt = (a: { x: number; y: number }, b: { x: number; y: number }) =>
              Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
            const chains: { x: number; y: number }[][] = [];
            for (const seg of openSegs) {
              const last = chains[chains.length - 1];
              if (last && samePt(last[last.length - 1], seg[0])) last.push(seg[1]);
              else chains.push([...seg]);
            }
            if (chains.length > 1 && samePt(chains[chains.length - 1][chains[chains.length - 1].length - 1], chains[0][0])) {
              const tailChain = chains.pop()!;
              chains[0] = [...tailChain, ...chains[0].slice(1)];
            }
            for (const chain of chains) {
              const top = chain.map(ptStr).join(" L");
              const bot = [...chain].reverse().map(v => `${v.x.toFixed(1)},${(v.y + FLOOR_SLAB_D).toFixed(1)}`).join(" L");
              bandPaths.push(`M${top} L${bot} Z`);
            }
          }
          // THE ONE RIM (Nigel, 2026-11-13 — "edges that
          // shouldn't be showing"): joined floors wear ONE
          // rim between them. The rim strokes only the edges
          // the shared-edge reckoning above (floorEdgeUsers)
          // calls EXTERIOR — an edge a second floor also
          // stands on is INTERIOR: the two floors are one
          // floor there, and no line is drawn down their join.
          // The footprint polygon below now carries the fill
          // alone; the rim is these segments, standing in the
          // polygon's own place (the same sunk group, the same
          // landPt seating), and the protected/unprotected
          // colour law is unchanged for the edges that remain.
          const rimSegs: { ax: number; ay: number; bx: number; by: number }[] = [];
          {
            const nF = p.footprint.length;
            for (let i = 0; i < nF; i++) {
              const a = p.footprint[i], b = p.footprint[(i + 1) % nF];
              const key = [a, b].map(v => `${Math.round(v[0] * 1000)},${Math.round(v[1] * 1000)}`).sort().join("|");
              if ((floorEdgeUsers.get(key) ?? 0) > 1) continue;
              const A = landPt(a[0], a[1]), B = landPt(b[0], b[1]);
              rimSegs.push({ ax: A.x, ay: A.y, bx: B.x, by: B.y });
            }
          }
          return (
            <g key={p.id} data-piece={p.id} data-state={p.state ?? "standing"} data-frac={frac}
              data-clip={frac < 1 ? "seat" : undefined} data-sink={frac < 1 ? ((1 - frac) * BUILD_WALL_H).toFixed(1) : "0"}>
              {bandPaths.map((d, bi) => (
                <path key={`slab-${bi}`} className="floor-slab" data-slab={p.id} data-depth={FLOOR_SLAB_D}
                  d={d} fill="url(#floor-slab-wash)" stroke="none" />
              ))}
              {frac < 1 && (
                <clipPath id={clipId}>
                  <path d={ptsPath(liftedPts)} />
                </clipPath>
              )}
              <g clipPath={frac < 1 ? `url(#${clipId})` : undefined}
                transform={sinkY ? `translate(0 ${sinkY.toFixed(1)})` : undefined}>
                {face && matrix && (
                  <g transform={matrix}>
                    <image href={face.src} x={0} y={0} width={face.w ?? FLOOR_FRAME_W} height={face.h ?? FLOOR_FRAME_H} />
                  </g>
                )}
                <polygon points={polyPts(p.footprint)}
                  fill={face && matrix ? "none" : p.kind === "square" ? "rgba(216,202,170,0.34)" : "rgba(178,142,88,0.30)"}
                  stroke="none" />
                {rimSegs.map((s, si) => (
                  <line key={`rim-${si}`} className="floor-rim" data-rim={p.id}
                    x1={s.ax} y1={s.ay} x2={s.bx} y2={s.by}
                    stroke={p.protected ? "#e8c766" : "#97753f"} strokeWidth={1.1 / zoom}
                    strokeDasharray={p.protected ? undefined : `${5 / zoom} ${4 / zoom}`}
                    strokeLinecap="round" />
                ))}
              </g>
              {churnEdges.map((e, ei) => (
                <RiseChurn key={`churn-${ei}`} pieceKey={`f${p.id}e${ei}`} seed={p.id * 8 + ei}
                  ax={e.ax} ay={e.ay} bx={e.bx} by={e.by}
                  frac={frac} state={p.state ?? "standing"} />
              ))}
            </g>
          );
        })}
      </g>
    );
    // THE DEPTH PASS (2026-10-26): the construction's walls are
    // standing things — their drawings are collected here as
    // loose nodes and handed to the pass below (each wall's
    // base anchor is the front point of its footprint), no
    // longer painted as one fixed stratum.
    const buildWallNodes = buildPieces.filter(p => isWallKind(p.kind)).map(p => {
          const [fa, fb] = p.footprint;
          // BUILDING RIDES THE TILE: the wall's edge stands on
          // its tile's lift, like everything else standing.
          const liftY = pieceLiftY(p);
          const A0 = landPt(fa[0], fa[1]), B0 = landPt(fb[0], fb[1]);
          const A = { x: A0.x, y: A0.y + liftY }, B = { x: B0.x, y: B0.y + liftY };
          // HIS FACE (2026-10-26): the wall wears the face drawn
          // for its edge's PERSPECTIVE — the stance × facing row
          // of the table in buildingFaces.ts: the frontal pair on
          // the long edges, the leaning twins on the slants with
          // the near jamb seated on the edge's southern end, at
          // his drawn height. THE TRUE SEAT (2026-10-28): on the
          // side lines no drawing serves yet, the face is no
          // longer the frontal picture ROTATED to the edge — it
          // is carried by the affine law into the draw sheet's
          // frame for the stance (base on the edge, jambs
          // vertical; edge-on, the narrow strip), flagged in the
          // table and in the node's stance name. A door wears its
          // arch face across the whole edge: the opening is the
          // drawing's own transparency, while the door's
          // collision keeps its two standing parts in
          // collisionSegments, untouched. The ground line speaks
          // the derivation now — gold while the ground beneath is
          // the Tender's own. The node names its stance
          // (data-perspective) so a proof can read which
          // perspective stands on each edge.
          // THE RISE, DRAWN (remade 2026-10-29, Nigel's
          // correction — "they are not growing out of the
          // ground with gravel like we designed, they are just
          // shrunk and slowly grow to fully size"): the seat
          // stands the face at its FULL perspective-correct
          // size — the very size it stands at when the rise
          // completes — and the piece EMERGES: translated down
          // by the un-emerged share of its rise and clipped at
          // the ground line (the half-plane above its edge), so
          // the underground part is never drawn and no axis of
          // the face is ever scaled by the rise. The gravel
          // churn rides the edge while the piece moves.
          const seat = wallSeatFor(p.kind, A, B);
          const face = seat.face;
          const frac = p.frac ?? 1;
          const sinkPx = frac < 1 ? (1 - frac) * seat.risePx : 0;
          const clipId = `rise-clip-w${p.id}`;
          const edgeLen = Math.hypot(B.x - A.x, B.y - A.y) || 1;
          const eux = (B.x - A.x) / edgeLen, euy = (B.y - A.y) / edgeLen;
          const ext = seat.risePx * 2 + edgeLen;
          const topReach = seat.risePx + Math.abs(B.y - A.y) + 40;
          const clipPts = [
            `${(A.x - eux * ext).toFixed(1)},${(A.y - euy * ext).toFixed(1)}`,
            `${(B.x + eux * ext).toFixed(1)},${(B.y + euy * ext).toFixed(1)}`,
            `${(B.x + eux * ext).toFixed(1)},${(B.y + euy * ext - topReach).toFixed(1)}`,
            `${(A.x - eux * ext).toFixed(1)},${(A.y - euy * ext - topReach).toFixed(1)}`,
          ].join(" ");
          const faceTransform = sinkPx > 0 ? `translate(0 ${sinkPx.toFixed(2)}) ${seat.transform}` : seat.transform;
          return (
            <g key={p.id} className="build-wall-piece" data-piece={p.id} data-perspective={seat.stance} data-kind={p.kind}
              data-state={p.state ?? "standing"} data-frac={frac} data-hp={p.hp ?? 100}
              data-clip={sinkPx > 0 ? "ground" : undefined} data-rise-px={seat.risePx.toFixed(1)} data-sink={sinkPx.toFixed(1)}>
              <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={p.protected ? "#e8c766" : "#4a3a20"} strokeWidth={1.4 / zoom} opacity={0.6} />
              {sinkPx > 0 && (
                <clipPath id={clipId}>
                  <path d={ptsPath(clipPts)} />
                </clipPath>
              )}
              <g transform={faceTransform} clipPath={sinkPx > 0 ? `url(#${clipId})` : undefined}>
                <image href={face.src} x={0} y={0} width={face.w} height={face.h} />
              </g>
              <RiseChurn pieceKey={`w${p.id}`} seed={p.id}
                ax={A.x} ay={A.y} bx={B.x} by={B.y}
                frac={frac} state={p.state ?? "standing"} />
            </g>
          );
        });
    // The scaffolding's ghost: the piece the hand would lay,
    // the edge a wall would stand on (a door's ghost shows its
    // open middle), or the piece a taking-away would fell.
    const buildModeGhostLayer = buildMode && buildGhost ? (
      <g key="build-ghost" pointerEvents="none">
        {buildGhost.type === "floor" && (
          <polygon points={polyPts(buildGhost.verts.map(v => plateToAxial(v)))}
            fill="rgba(232,199,102,0.30)" stroke="#ffe9a8" strokeWidth={1.6 / zoom}
            strokeDasharray={`${6 / zoom} ${4 / zoom}`} strokeLinejoin="round" />
        )}
        {buildGhost.type === "blocked" && (
          <polygon points={polyPts(buildGhost.verts.map(v => plateToAxial(v)))}
            fill="rgba(255,90,70,0.20)" stroke="#ff7a6b" strokeWidth={1.6 / zoom}
            strokeDasharray={`${6 / zoom} ${4 / zoom}`} strokeLinejoin="round" />
        )}
        {buildGhost.type === "wall" && collisionSegments(buildGhost.kind, buildGhost.edge.map(v => plateToAxial(v))).map(([a, b], i) => {
          const P = landPt(a[0], a[1]), Q = landPt(b[0], b[1]);
          return <line key={i} x1={P.x} y1={P.y - BUILD_WALL_H / 2} x2={Q.x} y2={Q.y - BUILD_WALL_H / 2}
            stroke="#ffe9a8" strokeWidth={5 / zoom} opacity={0.75} strokeLinecap="round" />;
        })}
        {buildGhost.type === "remove" && isWallKind(buildGhost.piece.kind) && (
          <line x1={landPt(buildGhost.piece.footprint[0][0], buildGhost.piece.footprint[0][1]).x}
            y1={landPt(buildGhost.piece.footprint[0][0], buildGhost.piece.footprint[0][1]).y - BUILD_WALL_H / 2}
            x2={landPt(buildGhost.piece.footprint[1][0], buildGhost.piece.footprint[1][1]).x}
            y2={landPt(buildGhost.piece.footprint[1][0], buildGhost.piece.footprint[1][1]).y - BUILD_WALL_H / 2}
            stroke="#ff7a6b" strokeWidth={5 / zoom} opacity={0.8} strokeLinecap="round" />
        )}
        {buildGhost.type === "remove" && !isWallKind(buildGhost.piece.kind) && (
          <polygon points={polyPts(buildGhost.piece.footprint)}
            fill="rgba(255,90,70,0.18)" stroke="#ff7a6b" strokeWidth={1.6 / zoom} strokeLinejoin="round" />
        )}
      </g>
    ) : null;

    // War-Grounds guide (Nigel, 2026-10-16): while the dock stands
    // open, every hex where a work may be laid — an Awoken standing,
    // the ground uncursed — wears a dotted outline on the map, and
    // tapping one moves the dock to that hex. The hex the dock
    // currently holds is ringed solid.
    const wgGuideLayer = wgTileId !== null ? (
      <g key="wg-guide">
        {tiles.filter(t => !t.cursed && placements.some(p => p.tileId === t.id)).map(t => {
          const { cx, cy } = tilePos(t);
          const pts = hexCellVertices(cx, cy, size).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
          const isOpen = t.id === wgTileId;
          return (
            <polygon key={t.id} points={pts}
              fill={isOpen ? "rgba(255,215,0,0.10)" : "rgba(255,215,0,0.03)"}
              stroke={isOpen ? "#ffd700" : "rgba(255,215,0,0.75)"}
              strokeWidth={(isOpen ? 2.5 : 2) / zoom}
              strokeDasharray={isOpen ? undefined : `${1 / zoom} ${6 / zoom}`}
              strokeLinecap="round"
              style={{ cursor: "pointer" }}
              onClick={(e) => { e.stopPropagation(); setWgTileId(t.id); }}
            />
          );
        })}
      </g>
    ) : null;
    // Attunement labels (Nigel, 2026-10-17): while the
    // War-Grounds stand open, every hex its company is attuning
    // wears a label above it — the dominant element's glyph and
    // the net points of that element influencing its attunement,
    // served by the same net press that pours the bank.
    const wgAttuneLayer = wgTileId !== null ? (
      <g key="wg-attune" pointerEvents="none">
        {tiles.filter(t => !t.cursed && ((t as any).pressPts ?? 0) > 0).map(t => {
          const { cx, cy } = tilePos(t);
          const el = (t as any).pressEl as string;
          const pts = (t as any).pressPts as number;
          const col = elementPalette[el as keyof typeof elementPalette] ?? "#d4af6a";
          return (
            <g key={t.id}>
              <rect x={cx - size * 0.62} y={cy - size * 1.36} width={size * 1.24} height={size * 0.46} rx={size * 0.23} fill="rgba(8,6,10,0.88)" stroke={col} strokeWidth={1.4 / zoom} />
              <g transform={`translate(${cx - size * 0.55}, ${cy - size * 1.215})`}><ElementGlyph element={el as GlyphElement} color={col} width={size * 0.42} height={size * 0.168} /></g>
              <text x={cx + size * 0.24} y={cy - size * 1.02} textAnchor="middle" fontSize={size * 0.30} fill="#f0e6cc">{pts}</text>
            </g>
          );
        })}
      </g>
    ) : null;
    // THE SEED-CALM (Nigel, 2026-10-17; its map readings
    // struck 2026-10-25): a lying seed lowers the curse's
    // strength around it, and that reckoning still runs on
    // the server exactly as it always did — the calmLevel
    // data still flows in the territory read and still
    // drives what the curse is reckoned at. The map once
    // SPOKE the level twice over: a gold dashed outline
    // ringed every calmed hex (struck 2026-10-25 09:42 —
    // "what i dont want to see are the yellow doted
    // lines"), and a "curse Lv N" text named the level
    // outright (struck 2026-10-25 11:00 — "we dont need a
    // curse lvl reading .. only the hp and the thorns").
    // So there is NO calm layer anymore: a cursed tile
    // shows only its HP and its thorns, drawn by the tile
    // furniture above. The calm itself is not a drawing
    // and was never touched.
    // THE COLUMNS ON THE MAP (2026-10-17; the Token Strip,
    // 2026-10-23): a marching column is only a traced dotted
    // line from outside the map to its target, with the
    // warning mark at the threatened hex. An ARRIVED column
    // drew its force as letter chips (F / U / T / H) on the
    // cursed hexes beside the target — those letters are
    // STRIPPED, and the force itself now stands there as
    // real wanderers in the wanderersLayer, wearing their
    // drawn faces: the server lands the roster on those
    // very hexes at the arrival (settleIncursions), so this
    // layer draws marching columns only — a landed column
    // is no longer served here at all.
    const axialPos = (q: number, r: number) => {
      const { px, py } = isoOffset(q, r, size);
      return { cx: originX + px, cy: originY + py };
    };
    const columnsLayer = (
      <g key="columns" pointerEvents="none">
        {mapColumns.map(col => {
          const target = tiles.find(t => t.id === col.targetTileId);
          if (!target) return null;
          const tp = tilePos(target);
          if (col.state === "marching") {
            const op = axialPos(col.originQ, col.originR);
            // THE COUNTDOWN ON THE LINE (Nigel, 2026-10-19): the
            // server has always sent arrivesAt; the face never
            // read it. The remaining march, riding the map's own
            // 125ms clock, lettered at the line's midpoint —
            // hours while the road is long, mm:ss as it closes.
            const remainMs = col.arrivesAt - marchNow;
            const remainS = Math.max(0, Math.ceil(remainMs / 1000));
            const eta = remainMs <= 0 ? "at the gates"
              : remainS >= 3600 ? `${Math.floor(remainS / 3600)}h ${String(Math.floor((remainS % 3600) / 60)).padStart(2, "0")}m`
              : `${Math.floor(remainS / 60)}:${String(remainS % 60).padStart(2, "0")}`;
            const midX = (op.cx + tp.cx) / 2, midY = (op.cy + tp.cy) / 2;
            return (
              <g key={col.id}>
                <line x1={op.cx} y1={op.cy} x2={tp.cx} y2={tp.cy} stroke="#b04df0" strokeWidth={2.5 / zoom} strokeDasharray={`${1 / zoom} ${8 / zoom}`} strokeLinecap="round" opacity={0.85} />
                <circle cx={tp.cx} cy={tp.cy} r={size * 0.95} fill="none" stroke="#ff5340" strokeWidth={2 / zoom} opacity={0.8} />
                <text x={tp.cx} y={tp.cy - size * 1.12} textAnchor="middle" fontSize={size * 0.42}>⚠</text>
                <text x={midX} y={midY - size * 0.16} textAnchor="middle" fontSize={size * 0.34} fontWeight={700} fill="#ffb4a6"
                  style={{ paintOrder: "stroke", stroke: "rgba(12,4,18,0.9)", strokeWidth: 3.5 / zoom, letterSpacing: "0.04em" }}>{eta}</text>
              </g>
            );
          }
          return null;
        })}
      </g>
    );
    // THE SEEDS ON THE MAP (the Columns, 2026-10-17): a fallen
    // seed burns gold on its hex; a held seed wears its ring
    // and its growth; a corrupted seed wore a SKULL on cursed
    // ground — stripped (the Token Strip, 2026-10-23): it is
    // a seed still, drawn as a seed, in the dark's violet ring
    // while the dark's guard holds it.
    // THE STAGE FACES (the growth cycle, 2026-10-25): a seed
    // wears the face of its STAGE — the Starseed wears the
    // falling-star meteor, the first seed's own face, at
    // every unrisen seat: the starfield's fallen and held,
    // and a corrupted seed in the dark's violet ring (THE
    // FACES PASS, Nigel 2026-10-25: "stars are still
    // standing in the place where the meteor ui should be
    // for the star seed" — the ⭐ glyph that stood at those
    // seats is gone; the meteor is the seed's face);
    // the Sapling and the Beacon wear Nigel's own artwork,
    // standing on their hex. THE BEACON FILLS ITS HEX AND
    // WEARS NO NAME (Nigel, 2026-10-27: "make the beacon big
    // enough to fully fill its hex. and remove the text from
    // it labeling it a beacon we dont need that... no beacon
    // on any field needs to by labled beacon... its a giant
    // shining beacon... we get it"): the beacon-stage art is
    // drawn as wide as its hex's face at the art's base line
    // (hexWidthAtY — the face's own geometry), its height
    // following the art's own proportions; the twice-the-
    // Tender measure of 2026-10-24 is superseded. THE
    // SAPLING'S HEIGHT IS NOT RULED: it stands at the Tender
    // figure's height (62) as a STAND-IN measure for Nigel's
    // ruling, named in the build report. THE BASTION HAS NO
    // FACE — a Bastion-stage seed wears the Beacon's face at
    // the same fill (the one art is never two sizes on one
    // field) and keeps the Bastion's name.
    const SEED_STAGE_FACE: Record<string, string> = {
      starseed: "Starseed", sapling: "Sapling of Light", beacon: "Beacon", bastion: "Bastion",
    };
    // THE DEPTH PASS (2026-10-26): the seeds are standing
    // things — collected as loose nodes for the pass (a grown
    // seed's base anchor is its drawn base; a fallen seed
    // sorts by its hex's heart), no longer a fixed stratum.
    const seedNodes = mapSeeds.map(sd => {
          const t = tiles.find(t => t.id === sd.tileId);
          if (!t) return null;
          const { cx, cy } = tilePos(t);
          const stage = sd.stage ?? "starseed";
          if (sd.state === "corrupted") {
            // THE SKULL IS STRIPPED (the Token Strip, 2026-10-23):
            // the seed wears its own face in the dark's violet
            // ring — a seed held by the dark, not a skull token.
            // Its guard stands beside it as real wanderers; when
            // the guard is gone the seed itself is fallen again
            // (the exit in settleIncursions) and this face goes
            // with the state. A corrupted seed wears no stage
            // face either: its light is in the dark's hands.
            return (
              <g key={sd.id}>
                <circle cx={cx} cy={cy - size * 0.6} r={size * 0.34} fill="rgba(16,8,24,0.88)" stroke="#b04df0" strokeWidth={2.2 / zoom} />
                <image href={meteorGif} x={cx - size * 0.45} y={cy - size * 1.05} width={size * 0.9} height={size * 0.9} />
                <text x={cx} y={cy - size * 1.08} textAnchor="middle" fontSize={size * 0.25} fill="#d8a6ff">held by the dark</text>
              </g>
            );
          }
          if (stage === "sapling" || stage === "beacon" || stage === "bastion") {
            // The grown faces: Nigel's artwork, standing on the
            // hex, base at the hex's heart. The Beacon's beam
            // runs off the top of his canvas, as drawn. The
            // beacon-stage art (and the bastion wearing it)
            // fills its hex: as wide as the face at the base
            // line, the height following the art's own
            // 512/992 proportions — and the beacon stage wears
            // no name text under it (Nigel, 2026-10-27).
            const art = stage === "sapling" ? seedSaplingArt : seedBeaconArt;
            const base = cy + size * 0.3;
            const figW = stage === "sapling" ? 62 * (512 / 846) : hexWidthAtY(cx, cy, size, base);
            const figH = stage === "sapling" ? 62 : figW * (992 / 512);
            return (
              <g key={sd.id}>
                <image href={art} x={cx - figW / 2} y={base - figH} width={figW} height={figH} preserveAspectRatio="xMidYMax meet" />
                {stage !== "beacon" && <text x={cx} y={base + size * 0.42} textAnchor="middle" fontSize={size * 0.25} fill="#ffd700">{SEED_STAGE_FACE[stage]}</text>}
                {sd.state === "held" && <text x={cx} y={base + size * 0.72} textAnchor="middle" fontSize={size * 0.22} fill="#e8cf8a">held through {sd.defenses} {sd.defenses === 1 ? "stand" : "stands"}</text>}
                {sd.nextStageAt != null && sd.fedEnergy > 0 && <text x={cx} y={base + size * (sd.state === "held" ? 1.0 : 0.72)} textAnchor="middle" fontSize={size * 0.22} fill="#b8a06a">fed {sd.fedEnergy} of {sd.nextStageAt}</text>}
              </g>
            );
          }
          if (sd.state === "first") {
            // THE FIRST SEED (Nigel via Wake, 2026-10-17): the tiny
            // meteor of the ceremony rain, sparkling on the center
            // cursed hex of a brand-new map — his own asset, seated
            // as the seed's face while it stands a Starseed. Grown
            // past that stage it wears the stage faces above.
            return (
              <g key={sd.id}>
                <circle cx={cx} cy={cy - size * 0.5} r={size * 0.55} fill="rgba(232,182,76,0.14)" stroke="#e8b64c" strokeWidth={1.2 / zoom} strokeDasharray={`${3 / zoom} ${4 / zoom}`} />
                <image href={meteorGif} x={cx - size * 0.45} y={cy - size * 1.1} width={size * 0.9} height={size * 0.9} />
                {sd.nextStageAt != null && sd.fedEnergy > 0 && <text x={cx} y={cy + size * 0.62} textAnchor="middle" fontSize={size * 0.22} fill="#b8a06a">fed {sd.fedEnergy} of {sd.nextStageAt}</text>}
              </g>
            );
          }
          return (
            <g key={sd.id}>
              <circle cx={cx} cy={cy - size * 0.6} r={size * 0.34} fill="rgba(20,14,4,0.85)" stroke={sd.state === "held" ? "#ffd700" : "#e8b64c"} strokeWidth={(sd.state === "held" ? 2.4 : 1.4) / zoom} />
              <image href={meteorGif} x={cx - size * 0.45} y={cy - size * 1.05} width={size * 0.9} height={size * 0.9} />
              {sd.state === "held" && <text x={cx} y={cy - size * 1.08} textAnchor="middle" fontSize={size * 0.25} fill="#ffd700">Starseed · held through {sd.defenses} {sd.defenses === 1 ? "stand" : "stands"}</text>}
              {sd.nextStageAt != null && sd.fedEnergy > 0 && <text x={cx} y={cy + size * 0.62} textAnchor="middle" fontSize={size * 0.22} fill="#b8a06a">fed {sd.fedEnergy} of {sd.nextStageAt}</text>}
            </g>
          );
        });
    // Patrol guide: while a road is being laid, the draft road is
    // drawn dotted over the map, its waypoints numbered in order.
    const patrolGuideLayer = patrolSettingFor !== null ? (() => {
      const home = tiles.find(t => t.id === placements.find(p => p.awakenedId === patrolSettingFor)?.tileId);
      if (!home) return null;
      const pts = [home, ...patrolDraft.map(id => tiles.find(t => t.id === id)).filter(Boolean) as TerritoryTile[]].map(t => tilePos(t));
      return (
        <g key="patrol-guide">
          {pts.length > 1 && (
            <polyline points={pts.map(c => `${c.cx},${c.cy}`).join(" ")} fill="none"
              stroke="rgba(255,215,0,0.85)" strokeWidth={2 / zoom} strokeDasharray={`${1 / zoom} ${6 / zoom}`} strokeLinecap="round" />
          )}
          {pts.slice(1).map((c, i) => (
            <g key={i}>
              <circle cx={c.cx} cy={c.cy} r={11 / zoom} fill="rgba(20,20,35,0.92)" stroke="#ffd700" strokeWidth={1.5 / zoom} />
              <text x={c.cx} y={c.cy + 4 / zoom} textAnchor="middle" fontSize={11 / zoom} fill="#ffd700" fontWeight={700}>{i + 1}</text>
            </g>
          ))}
        </g>
      );
    })() : null;
    // MARCHING ISLANDS (Nigel, 2026-11-09): while an island
    // marches, its road is traced THIN AND DOTTED from the
    // island's drifted place to its destination flag — the
    // march's own tracing language, flown at the island's
    // height. The quoting Tender sees the same trace along
    // the quoted road before confirming.
    const islandCentreAt = (q: number, r: number, z: number) => {
      const { px, py } = isoOffset(q, r, size);
      return { cx: originX + px, cy: originY + py - floatRise(size, z) };
    };
    const islandTraceFor = (key: string, pts: { cx: number; cy: number }[]) => (
      <g key={key} className="island-trace" pointerEvents="none">
        <polyline points={pts.map(c => `${c.cx},${c.cy}`).join(" ")} fill="none"
          stroke="rgba(255,215,0,0.8)" strokeWidth={1.2 / zoom} strokeDasharray={`${1 / zoom} ${5 / zoom}`} strokeLinecap="round" />
        {pts.length > 0 && <text x={pts[pts.length - 1].cx} y={pts[pts.length - 1].cy} textAnchor="middle" fontSize={size * 0.3} fill="#ffd700">⚑</text>}
      </g>
    );
    const islandTraceLayer = (() => {
      const layers: ReactNode[] = [];
      for (const m of islandMarches) {
        const anchorTile = tiles.find(t => t.id === m.tileIds[0]);
        const z = anchorTile ? (anchorTile.z ?? 0) : 2;
        const steps = Math.max(0, m.road.length - 1);
        if (!steps) continue;
        const frac = Math.min(1, Math.max(0, (marchNow - m.since) / Math.max(1, m.ends - m.since)));
        const pos = frac * steps;
        const i = Math.min(steps - 1, Math.floor(pos));
        const k = pos - i;
        const a = m.road[i], b = m.road[i + 1];
        const start = islandCentreAt(a.q + (b.q - a.q) * k, a.r + (b.r - a.r) * k, z);
        const pts = [start, ...m.road.slice(i + 1).map(h => islandCentreAt(h.q, h.r, z))];
        layers.push(islandTraceFor(`island-trace-${m.id}`, pts));
      }
      if (islandQuote && islandMarchFor !== null) {
        const lead = placements.find(p => p.awakenedId === islandMarchFor);
        const homeTile = lead ? tiles.find(t => t.id === lead.tileId) : undefined;
        if (homeTile && islandQuote.road.length > 1) {
          const pts = islandQuote.road.map(h => islandCentreAt(h.q, h.r, homeTile.z ?? 0));
          layers.push(islandTraceFor("island-trace-quote", pts));
        }
      }
      return layers.length ? <>{layers}</> : null;
    })();
    // The line, while the right hand draws it (the orders
    // law; the blips ruled by Nigel, 2026-10-23): the line
    // itself, and on it one BLIP for each Awokin the order
    // targets — spread evenly with one at each end, so the
    // hand sees where every figure will stand before the
    // release speaks. A lone Awokin's blip sits at the far
    // end, the point dragged to.
    // The drag state is screen pixels; the layer paints in the
    // land, so both ends convert through the camera's inverse —
    // an affine map, so the blips' even spread is untouched.
    const linePtsLand = linePath && linePath.length
      ? linePath.map(pt => ({ x: landX(pt.x), y: landY(pt.y) }))
      : lineDrag ? [{ x: landX(lineDrag.x0), y: landY(lineDrag.y0) }, { x: landX(lineDrag.x1), y: landY(lineDrag.y1) }] : null;
    const lineBlips = (() => {
      if (!linePtsLand?.length) return [] as { x: number; y: number }[];
      const n = pendingMarch?.ids.length ?? (selectedAwoken !== null ? 1 : selectedGroup.length) ?? 1;
      if (n <= 1) return [linePtsLand[linePtsLand.length - 1]];
      const lens: number[] = []; let total = 0;
      for (let k = 1; k < linePtsLand.length; k++) {
        const d = Math.hypot(linePtsLand[k].x - linePtsLand[k - 1].x, linePtsLand[k].y - linePtsLand[k - 1].y);
        lens.push(d); total += d;
      }
      return Array.from({ length: n }, (_, i) => {
        let want = total * (i / (n - 1));
        for (let k = 0; k < lens.length; k++) {
          if (want <= lens[k] || k === lens.length - 1) {
            const u = lens[k] > 0 ? Math.min(1, want / lens[k]) : 1;
            return { x: linePtsLand[k].x + (linePtsLand[k + 1].x - linePtsLand[k].x) * u,
                     y: linePtsLand[k].y + (linePtsLand[k + 1].y - linePtsLand[k].y) * u };
          }
          want -= lens[k];
        }
        return linePtsLand[linePtsLand.length - 1];
      });
    })();
    const lineLayer = linePtsLand?.length ? (
      <g key="march-line" pointerEvents="none">
        <polyline points={linePtsLand.map(pt => `${pt.x},${pt.y}`).join(" ")} fill="none"
          stroke="rgba(255,215,0,0.9)" strokeWidth={2 / zoom} strokeDasharray={`${6 / zoom} ${4 / zoom}`} strokeLinecap="round" strokeLinejoin="round" />
        {lineBlips.map((bl, i) => (
          <circle key={`blip-${i}`} cx={bl.x} cy={bl.y} r={5 / zoom} fill="#ffd700" stroke="rgba(20,16,4,0.85)" strokeWidth={1.2 / zoom} />
        ))}
      </g>
    ) : null;
    // The drag band itself, while the hand is down.
    const bandLayer = band ? (
      <rect key="drag-band"
        x={landX(Math.min(band.x0, band.x1))} y={landY(Math.min(band.y0, band.y1))}
        width={Math.abs(band.x1 - band.x0) / zoom} height={Math.abs(band.y1 - band.y0) / zoom}
        fill="rgba(255,215,0,0.10)" stroke="#ffd700" strokeWidth={1.2 / zoom} strokeDasharray={`${5 / zoom} ${4 / zoom}`} pointerEvents="none" />
    ) : null;
    // THE TENDER HIMSELF (Nigel, 2026-10-19): drawn last, front-most
    // — his class figure at his gliding place, a soft shadow under
    // his feet, and a gold ring lying on the hex the server holds
    // as his stand. The figure's pose is the Table's own language
    // (tenderArt: direction by stride, west mirrored about his
    // centre), sized to stand a head above the company.
    const tenderLayer = (() => {
      if (!tenderStand || !tenderFig) return null;
      // The Tender is NOT land: his figure rides the glide engine
      // in SCREEN coordinates and is drawn outside the camera
      // groups (see the return), so this layer keeps the screen
      // measures — the screen hex size and the screen tile centre
      // — under the names the rest of renderGrid now reads as
      // land measures.
      const size = HEX_BASE_SIZE * zoom;
      const tilePos = (t: any) => tileCenterScreen(t, pan, zoom);
      const art = TENDER_CLASSES[tenderStand.classKey as TenderClassId];
      if (!art) return null;
      const anchorTile = tiles.find(t => t.id === (tenderAnchorRef.current ?? tenderStand.tileId));
      const anchorC = anchorTile ? tilePos(anchorTile) : null;
      // A cast in flight — a summon or a working — outranks
      // the stride: the Tender plays tenderArt's casting
      // beats (the Proving Ground's cast(), CAST_BEATS and
      // all) in the facing he cast in, for the gesture's
      // 950 ms.
      const castPose = tenderCastAt ? tenderCastPose(art, tenderCastDirRef.current, Date.now() - tenderCastAt) : null;
      const pose = castPose ?? tenderPose(art, tenderFig.dir, tenderFig.walking, tenderFig.step);
      const h = 62 * zoom;
      // THE JUMP on the face: the figure rises by the stride's
      // measured height; the Sage's backflip turns the sprite
      // itself (the game's sheets hold no flip frames — the
      // Ground's frames are its own; the rotation is honest
      // motion, not a borrowed drawing).
      const jh = tenderFig.jh ?? 0;
      const flipDeg = tenderFig.flipU != null && tenderFig.flipU > 0 && tenderFig.flipU < 1 ? tenderFig.flipU * 360 : 0;
      // RIDING THE RISE (the Stone Cast, Nigel 2026-10-27: "a
      // rising piece carries its collision throughout the rise;
      // a Tender standing on a rising piece rides it up"): when
      // the ground under his feet is a floor still rising, his
      // figure sits at the floor's own sunk depth — the same
      // un-emerged share the floor itself is drawn by — and
      // climbs with it as the piece rises.
      const rideSinkPx = (() => {
        // The body's ground point, not the figure's lifted
        // drawn point: screenToAxial reads the ground plane.
        const body = tenderPosRef.current ?? tenderFig;
        const pt = screenToAxial(body.x, body.y, pan, zoom);
        for (const p of buildPieces) {
          if (p.kind !== "triangle" && p.kind !== "square") continue;
          const f = p.frac ?? 1;
          if (f >= 1) continue;
          if (pointInPolygon([pt.q, pt.r], p.footprint)) return (1 - f) * 30 * zoom;
        }
        return 0;
      })();
      const figY = tenderFig.y + rideSinkPx;
      const img = (
        <image href={pose.src} x={tenderFig.x - h / 2} y={figY + 4 - h - jh} width={h} height={h}
          preserveAspectRatio="xMidYMax meet" opacity={tenderStand.down ? 0.5 : 1} />
      );
      const imgTurned = flipDeg
        ? <g transform={`rotate(${flipDeg} ${tenderFig.x} ${figY - h / 2 - jh})`}>{img}</g>
        : img;
      // PHASE D: his body is real — the pool rides above his
      // figure, green to ember as it empties; a fallen Tender
      // lies dimmed under his sentence until the bastion wake.
      const bodyBar = tenderStand.maxHp != null ? (() => {
        const max = tenderStand.maxHp;
        const hp = Math.max(0, Math.min(max, tenderStand.hp ?? max));
        const frac = max > 0 ? hp / max : 0;
        return (
          <g pointerEvents="none">
            <rect x={tenderFig.x - 18 * zoom} y={figY - h - 10 * zoom - jh} width={36 * zoom} height={3.6 * zoom}
              fill="rgba(6,4,10,0.82)" stroke="rgba(201,162,39,0.55)" strokeWidth={0.5} />
            <rect x={tenderFig.x - 18 * zoom} y={figY - h - 10 * zoom - jh} width={36 * zoom * frac} height={3.6 * zoom}
              fill={tenderStand.down ? "#8a2f26" : frac <= 0.35 ? "#d05a3a" : "#9dc08b"} />
            {tenderStand.down && (
              <text x={tenderFig.x} y={figY + 13 * zoom} textAnchor="middle" fontSize={6.5 * zoom} fontWeight={700} fill="#e8a49a"
                style={{ paintOrder: "stroke", stroke: "rgba(8,2,4,0.9)", strokeWidth: 3 }}>fallen — he wakes at the bastion</text>
            )}
          </g>
        );
      })() : null;
      // THE RUNIC WEAPON rides with him (Nigel, 2026-10-19):
      // it floats at his shoulder on the map's own clock,
      // gold-lit; the Sword & Shield's shield keeps the
      // opposite side. Since the homeland weapon referee
      // (Nigel, 2026-10-20) it HUNTS here too: when the server
      // serves a strike newer than the last one witnessed, the
      // weapon lunges at that foe's hex and comes back — the
      // arc below only ever plays a blow the server struck.
      const weaponKey = (tenderStand.weaponKey ?? null) as WeaponKey | null;
      // His golden arrow: two-thirds (2026-10-22), then 50%
      // smaller again (Nigel, 2026-12-18) — 20 -> 10.
      const wh = (weaponKey === "arrow" ? 10 : 30) * zoom;
      // THE GROUND'S MEASURE, PORTED (Nigel, 2026-10-20 — the
      // weapon-motion build): the Proving Ground's weapon rides
      // an elliptical orbit with a sin bob, its shield counter-
      // orbits, its tips track the foe, and its arrow flies a
      // homing circuit home under a fading tracer. The Ground's
      // constants are demo px; the map's body stands 62 where
      // the Ground's stands 117 — the jump arc's own ratio
      // (JUMP_SCALE above) carries them across, times the zoom.
      const WS = (62 / 117) * zoom;
      const wnow = Date.now();
      // The orbit's heart: the shoulder point the weapon
      // already haunts, riding the jump as it always has.
      const ocx = tenderFig.x;
      const ocy = figY - 34 * zoom - jh;
      const orbitA = 0.6 + wnow * 0.00075;
      const orbitX = ocx + Math.cos(orbitA) * 56 * WS;
      const orbitY = ocy + Math.sin(orbitA) * 13 * WS + Math.sin(wnow / 480) * 3 * WS;
      const shieldOrbitX = ocx + Math.cos(orbitA + Math.PI) * 40 * WS;
      const shieldOrbitY = ocy + Math.sin(orbitA + Math.PI) * 11 * WS + Math.sin(wnow / 520 + 2) * 3 * WS;
      // THE FLIGHT: a newly witnessed strike launches the
      // weapon from its orbit point at that foe's hex. A
      // changed hand ends any flight — the striker is gone.
      let flight = weaponFlightRef.current;
      if (weaponStrikeAnim && weaponKey && weaponStrikeAnim.localAt !== weaponAnimConsumedRef.current && (!flight || flight.strikeLocalAt !== weaponStrikeAnim.localAt)) {
        const tt = tiles.find(t => t.id === weaponStrikeAnim.tileId);
        const tp = tt ? tilePos(tt) : null;
        if (tp) {
          flight = weaponFlightRef.current = {
            strikeLocalAt: weaponStrikeAnim.localAt, key: weaponKey, tileId: weaponStrikeAnim.tileId,
            fx: orbitX, fy: orbitY, tx: tp.cx, ty: tp.cy,
            x: orbitX, y: orbitY, heading: Math.atan2(tp.cy - orbitY, tp.cx - orbitX),
            phase: "out", lastT: wnow, shx: shieldOrbitX, shy: shieldOrbitY,
          };
          weaponTrailRef.current = [];
        }
      }
      if (flight && flight.key !== weaponKey) { weaponAnimConsumedRef.current = flight.strikeLocalAt; weaponFlightRef.current = null; flight = null; }
      if (flight && wnow - flight.strikeLocalAt > 4000) { weaponAnimConsumedRef.current = flight.strikeLocalAt; weaponFlightRef.current = null; flight = null; }
      // Where the weapon stands this frame, and where its tip
      // points. Idle: the orbit, with the Ground's sway; the
      // arrow and the spear hunt with their tips even at rest.
      let wx = orbitX, wy = orbitY;
      let wrot = Math.sin(wnow / 620) * 7;
      // The hunting tips' quarry: the strike's foe in flight;
      // at rest, the nearest dark on the field; with no dark,
      // the Tender's own facing, a reach ahead of him.
      const aimPoint = (): { x: number; y: number } => {
        if (flight) return { x: flight.tx, y: flight.ty };
        let best: { x: number; y: number } | null = null; let bestD = Infinity;
        for (const w of wanderers) {
          const t = tiles.find(t => t.id === w.tileId);
          if (!t) continue;
          const p = tilePos(t);
          const d = (p.cx - wx) * (p.cx - wx) + (p.cy - wy) * (p.cy - wy);
          if (d < bestD) { bestD = d; best = { x: p.cx, y: p.cy }; }
        }
        if (best) return best;
        const v = DIR_VEC[tenderFig.dir] ?? [0, 1];
        return { x: tenderFig.x + v[0] * 120 * WS, y: tenderFig.y + v[1] * 120 * WS };
      };
      if (flight && flight.key !== "arrow") {
        // THE BLADED JAB (the Ground's lunge, verbatim
        // timing): 105 ms out on an ease-out cubic, the blow
        // lands, 250 ms home on a smoothstep to the moving
        // orbit point. The blade turns tip-to-target for the
        // whole flight — the Ground's tipDown measure: its
        // drawn tip rides down, so a−90 puts it on the line.
        const OUT_MS = 105, BACK_MS = 250;
        const el = wnow - flight.strikeLocalAt;
        const aimA = Math.atan2(flight.ty - flight.fy, flight.tx - flight.fx) * 180 / Math.PI;
        wrot = flight.key === "spear" ? aimA + 90 : aimA - 90;
        if (el < OUT_MS) {
          const t = el / OUT_MS, e = 1 - Math.pow(1 - t, 3);
          wx = flight.fx + (flight.tx - flight.fx) * e;
          wy = flight.fy + (flight.ty - flight.fy) * e;
        } else {
          if (!weaponLandedRef.current || weaponLandedRef.current.at !== flight.strikeLocalAt + OUT_MS) {
            weaponLandedRef.current = { x: flight.tx, y: flight.ty, at: flight.strikeLocalAt + OUT_MS, felled: !!weaponStrikeAnim?.felled };
          }
          if (el < OUT_MS + BACK_MS) {
            const t = (el - OUT_MS) / BACK_MS, e = t * t * (3 - 2 * t);
            wx = flight.tx + (orbitX - flight.tx) * e;
            wy = flight.ty + (orbitY - flight.ty) * e;
          } else { weaponAnimConsumedRef.current = flight.strikeLocalAt; weaponFlightRef.current = null; flight = null; }
        }
      } else if (flight && flight.key === "arrow") {
        // THE SMALL PROJECTILE'S ARC, WORN BY THE ARROW
        // (Nigel, 2026-12-18: "arrow two projectiles large
        // not following arch, 50% smaller, small follows
        // correct replace with 50% smaller arrow"): one
        // arrow, half size, on the shard's own arc — linear
        // lerp with a sin height bump — out to the foe and
        // back home, tip on the arc's velocity. The steered
        // homing circuit is gone, here as in 3D.
        if (flight.arcStart == null) flight.arcStart = wnow;
        const tgt = flight.phase === "out" ? { x: flight.tx, y: flight.ty } : { x: orbitX, y: orbitY };
        const dist = Math.hypot(tgt.x - flight.fx, tgt.y - flight.fy);
        const dur = Math.max(180, Math.min(700, dist * 2.2));
        const t = Math.min(1, (wnow - flight.arcStart) / dur);
        const posAt = (u: number) => ({
          x: flight!.fx + (tgt.x - flight!.fx) * u,
          y: flight!.fy + (tgt.y - flight!.fy) * u - Math.sin(Math.PI * u) * 36 * WS,
        });
        if (t >= 1) {
          if (flight.phase === "out") {
            weaponLandedRef.current = { x: flight.tx, y: flight.ty, at: wnow, felled: !!weaponStrikeAnim?.felled };
            flight.phase = "loop";
            flight.fx = flight.tx; flight.fy = flight.ty;
            flight.arcStart = wnow;
            wx = flight.x = flight.tx; wy = flight.y = flight.ty;
          } else {
            weaponAnimConsumedRef.current = flight.strikeLocalAt;
            weaponFlightRef.current = null; flight = null;
          }
        } else {
          const pos = posAt(t);
          const ahead = posAt(Math.min(1, t + 0.02));
          flight.x = pos.x; flight.y = pos.y;
          weaponTrailRef.current.push({ x: pos.x, y: pos.y, t: wnow });
          wx = pos.x; wy = pos.y;
          // Tip on the arc's velocity; the drawn arrow's
          // nose sits ~28° above its image axis.
          wrot = Math.atan2(ahead.y - pos.y, ahead.x - pos.x) * 180 / Math.PI + 28;
        }
      }
      if (!flight && (weaponKey === "arrow" || weaponKey === "spear")) {
        const g = aimPoint();
        wrot = Math.atan2(g.y - wy, g.x - wx) * 180 / Math.PI + (weaponKey === "arrow" ? 28 : 90);
      }
      // The tracer: the arrow's flown path, pruned and faded
      // on the Ground's 420 ms measure.
      weaponTrailRef.current = weaponTrailRef.current.filter(p => wnow - p.t <= 420);
      const trail = weaponKey === "arrow" ? weaponTrailRef.current : [];
      const sh = 26 * zoom;
      const scx = flight && weaponKey === "swordshield" ? flight.shx : shieldOrbitX;
      const scy = flight && weaponKey === "swordshield" ? flight.shy : shieldOrbitY;
      const shrot = Math.sin(wnow / 700 + 1) * 5;
      const landed = weaponLandedRef.current;
      const landedLive = !!landed && wnow - landed.at >= 0 && wnow - landed.at < 320;
      // The ground shadow stays home and shrinks with height —
      // the Ground's own telling of how high he is.
      const hRatio = Math.min(1, jh / (JPHYS.sage.peak * (62 / 117) * zoom));
      return (
        <g key="tender-figure" pointerEvents="none">
          {anchorC && (
            <ellipse cx={anchorC.cx} cy={anchorC.cy} rx={size * 0.42} ry={size * 0.2}
              fill="rgba(255,215,0,0.07)" stroke="rgba(255,215,0,0.75)" strokeWidth={1.4} />
          )}
          <ellipse cx={tenderFig.x} cy={tenderFig.y + 2} rx={13 * zoom * (1 - 0.32 * hRatio)} ry={3.5 * zoom * (1 - 0.32 * hRatio)} fill="rgba(0,0,0,0.35)" fillOpacity={1 - 0.35 * hRatio} />
          {pose.flip ? <g transform={`translate(${2 * tenderFig.x} 0) scale(-1 1)`}>{imgTurned}</g> : imgTurned}
          {bodyBar}
          {/* THE TENDER'S OWN TAP (every hand, 2026-12-15 —
              Nigel could not click him with a mouse): the
              figure takes the tap itself, and his controller
              pops — the tap never becomes a road through him.
              Was touch-only; the mouse fell through to the tile. */}
          <circle cx={tenderFig.x} cy={tenderFig.y - 26 * zoom} r={34 * zoom} fill="transparent" pointerEvents="all"
            style={{ cursor: "pointer" }}
            onClick={(e) => { e.stopPropagation(); territoryMapRef.current?.focus({ preventScroll: true }); setTenderCtl(true); }} />
          {trail.length > 1 && (
            <g pointerEvents="none" strokeLinecap="round">
              {trail.slice(1).map((p, i) => {
                const q = trail[i];
                const age = (wnow - p.t) / 420;
                return <line key={i} x1={q.x} y1={q.y} x2={p.x} y2={p.y}
                  stroke={`rgba(255,236,180,${(0.55 * (1 - age)).toFixed(3)})`} strokeWidth={1.6 * WS} />;
              })}
            </g>
          )}
          {weaponKey && WEAPONS[weaponKey] && (
            <g>
              <ellipse cx={wx} cy={wy} rx={wh * 0.66} ry={wh * 0.66} fill="rgba(255,215,100,0.13)" />
              <g transform={`translate(${wx} ${wy}) rotate(${wrot})`}>
                <image href={weaponImg(weaponKey)} x={-wh / 2} y={-wh / 2} width={wh} height={wh}
                  preserveAspectRatio="xMidYMid meet" style={{ filter: "drop-shadow(0 0 5px rgba(255,215,100,0.55))" }} />
              </g>
            </g>
          )}
          {landedLive && landed && (
            <g pointerEvents="none" opacity={Math.max(0, 1 - (wnow - landed.at) / 320)}>
              <path d={`M ${landed.x - 9 * zoom} ${landed.y - 7 * zoom} L ${landed.x + 9 * zoom} ${landed.y + 7 * zoom}`}
                stroke="#ffd977" strokeWidth={1.8 * zoom} strokeLinecap="round" />
              <path d={`M ${landed.x - 6 * zoom} ${landed.y + 8 * zoom} L ${landed.x + 8 * zoom} ${landed.y - 6 * zoom}`}
                stroke="rgba(255,240,200,0.75)" strokeWidth={1.1 * zoom} strokeLinecap="round" />
              {landed.felled && (
                <text x={landed.x} y={landed.y - 14 * zoom} textAnchor="middle" fontSize={9 * zoom} fill="#ffd977"
                  style={{ paintOrder: "stroke", stroke: "rgba(8,2,4,0.9)", strokeWidth: 3 }}>✦</text>
              )}
            </g>
          )}
          {weaponKey === "swordshield" && (
            <g transform={`translate(${scx} ${scy}) rotate(${shrot})`}>
              <image href={shieldImg()} x={-sh / 2} y={-sh / 2} width={sh} height={sh}
                preserveAspectRatio="xMidYMid meet" style={{ filter: "drop-shadow(0 0 4px rgba(255,215,100,0.4))" }} />
            </g>
          )}
          {findPulseAt > 0 && marchNow - findPulseAt < 2400 && (
            <circle cx={tenderFig.x} cy={tenderFig.y - 18 * zoom} r={(10 + ((marchNow - findPulseAt) % 800) / 800 * 30) * zoom}
              fill="none" stroke="#ffd977" strokeWidth={2}
              opacity={0.8 * (1 - (marchNow - findPulseAt) / 2400)} pointerEvents="none" />
          )}
        </g>
      );
    })();
    // DEFENCE WORKS on the face (Nigel, 2026-10-23): a Stone
    // defender's rock wall and a Root defender's bramble,
    // drawn at their nodes' own free points — rocks as
    // standing stones, the thicket as Nigel's Bramble 1
    // flipbook growing in on its raise (ruled 2026-10-22,
    // bound 2026-10-24; before the binding the thicket stood
    // as drawn dark green knots) — each paling as its wounds
    // deepen. The bramble's MOTES (WATERING, Nigel
    // 2026-10-24) stand in the same layer at their own
    // points, drawn young and small from the same flipbook.
    // BULWARK's cast line
    // of shields (Recovery R12) stands in this same layer,
    // in the same ledger: Nigel's own Shield piece at each
    // node, paling the same way.
    // THE DEPTH PASS (2026-10-26): the defence works' nodes
    // are standing things — collected as loose nodes for the
    // pass (each work sorts by its front node's base).
    const defenceWorkNodes = defenceWorks.map(wk => (
          <g key={wk.id}>
            {wk.nodes.filter(n => n.hp > 0).map((n, i) => {
              const dp = isoOffset(n.q, n.r, size);
              const cx = originX + dp.px;
              const cy = originY + dp.py;
              const frac = Math.max(0, Math.min(1, n.hp / Math.max(1, n.maxHp)));
              return wk.kind === "rockwall" ? (
                <g key={i} opacity={0.35 + 0.65 * frac}>
                  <ellipse cx={cx} cy={cy + size * 0.1} rx={size * 0.17} ry={size * 0.06} fill="rgba(0,0,0,0.4)" />
                  <polygon points={`${cx},${cy - size * 0.3} ${cx + size * 0.16},${cy + size * 0.08} ${cx - size * 0.16},${cy + size * 0.08}`} fill="#8d8578" stroke="#4c463c" strokeWidth={1 / zoom} strokeLinejoin="round" />
                </g>
              ) : wk.kind === "bulwark" ? (
                // BULWARK (Nigel, 2026-10-23 — Recovery R12):
                // the Tender's cast line of shields, drawn
                // with his own uploaded Shield piece (the
                // rune/ward set's "Artwork 4") — no substitute
                // art — paling as its wounds deepen, as the
                // rocks pale beside it.
                <g key={i} opacity={0.35 + 0.65 * frac}>
                  <ellipse cx={cx} cy={cy + size * 0.12} rx={size * 0.2} ry={size * 0.07} fill="rgba(0,0,0,0.4)" />
                  <image href={bulwarkShieldImg} x={cx - size * 0.31} y={cy - size * 0.34} width={size * 0.62} height={size * 0.64} preserveAspectRatio="xMidYMid meet" />
                </g>
              ) : wk.kind === "blackgate" ? (
                // BLACK GATE REBORN (Nigel, 2026-10-23 —
                // Recovery R13): the impassable wall itself,
                // drawn with his own uploaded Black Gate
                // piece (Untitled_Artwork.png of the
                // rune/ward set, 2026-10-21 — pure black
                // carried in alpha, cropped to its drawn
                // shape; no substitute art) standing at the
                // wall's own point, its base on the ground
                // it bars, paling as its wounds deepen as
                // the works beside it pale.
                <g key={i} opacity={0.35 + 0.65 * frac}>
                  <ellipse cx={cx} cy={cy + size * 0.12} rx={size * 0.3} ry={size * 0.09} fill="rgba(0,0,0,0.45)" />
                  <image href={blackGateImg} x={cx - size * 0.42} y={cy - size * 1.3} width={size * 0.84} height={size * 1.43} preserveAspectRatio="xMidYMax meet" />
                </g>
              ) : n.mote ? (
                // A BRAMBLE MOTE (WATERING, Nigel 2026-10-24):
                // the young growth at a node's fringe — and
                // the growth a watering's bank spreads —
                // drawn from the flipbook's whole growth run
                // at mote scale, seated on its own point by
                // the thicket's constants scaled, paling with
                // its wounds as the works beside it pale. It
                // is born small and grows ON ITS OWN (the
                // refinement, 2026-10-24): the frame is read
                // off its SERVED age — the birth moment the
                // engine stored in its entry — at the slowed
                // tempo brambleFx keeps, so a mote swells to
                // its grown frame (frame 32 at mote scale)
                // in seconds as you watch. It is no
                // decoration: the engine serves it in the
                // work's node list, the dark is hindered on
                // its ground and can hack it down, and a
                // Tide strike that lands on it banks toward
                // the next.
                <g key={i} opacity={0.35 + 0.65 * frac}>
                  <ellipse cx={cx} cy={cy + size * 0.05} rx={size * 0.09} ry={size * 0.03} fill="rgba(0,0,0,0.4)" />
                  <image href={brambleMoteFrameAt(marchNow, typeof n.born === "number" ? n.born : (brambleBornRef.current.get(brambleKeyOf(wk.id, n)) ?? Date.now()))}
                    x={cx + size * BRAMBLE_CENTRE_OFF * BRAMBLE_MOTE_SCALE - size * BRAMBLE_DRAW_W * BRAMBLE_MOTE_SCALE / 2} y={cy + size * BRAMBLE_BASE_OFF * BRAMBLE_MOTE_SCALE - size * BRAMBLE_DRAW_W * BRAMBLE_MOTE_SCALE * BRAMBLE_ASPECT} width={size * BRAMBLE_DRAW_W * BRAMBLE_MOTE_SCALE} height={size * BRAMBLE_DRAW_W * BRAMBLE_MOTE_SCALE * BRAMBLE_ASPECT}
                    preserveAspectRatio="xMidYMax meet" />
                </g>
              ) : (
                // BRAMBLE (Nigel's Bramble 1 flipbook — ruled
                // for the field 2026-10-22, bound 2026-10-24):
                // the Root defender's thicket wears the art
                // itself, growing in frame by frame from the
                // moment the map first saw the node raised,
                // then holding its full-grown frame — the
                // growth walked from the map's own clock by
                // brambleFx, never SMIL. Its base stands on
                // the node's own ground and it pales as its
                // wounds deepen, as the works beside it pale.
                // The copies are cropped to the thicket alone
                // (Nigel's tap, 2026-10-24 — the frames'
                // detached spore dots blanked, never drawn);
                // the box below is seated by brambleFx's
                // re-derived constants so the thicket stands
                // at the same size and place the first
                // binding gave it.
                <g key={i} opacity={0.35 + 0.65 * frac}>
                  <ellipse cx={cx} cy={cy + size * 0.12} rx={size * 0.2} ry={size * 0.07} fill="rgba(0,0,0,0.4)" />
                  <image href={brambleFrameAt(marchNow, brambleBornRef.current.get(brambleKeyOf(wk.id, n)) ?? Date.now())}
                    x={cx + size * BRAMBLE_CENTRE_OFF - size * BRAMBLE_DRAW_W / 2} y={cy + size * BRAMBLE_BASE_OFF - size * BRAMBLE_DRAW_W * BRAMBLE_ASPECT} width={size * BRAMBLE_DRAW_W} height={size * BRAMBLE_DRAW_W * BRAMBLE_ASPECT}
                    preserveAspectRatio="xMidYMax meet" />
                </g>
              );
            })}
          </g>
        ));
    // PHASE D — THE DARK ON THE FACE: each wanderer wears
    // ITS OWN kind's face (Bind Them All, Nigel's tap
    // 2026-10-24 23:40), standing in its hex on the map's
    // clock — a slow, sightless sway, nothing like a march.
    // The Fray walks: since "Fray 1" (2026-10-22) its face is
    // the five-stride cycle looping on its own heartbeat, and
    // since the Token Strip (2026-10-23) the cycle is its
    // standing face on this map outright — Nigel's animated
    // one, never the still workshop upload standing in its
    // place (the resolver rule lives in EnemyFace.tsx); the
    // upload still rules the Fray on the other surfaces. The
    // Hollow, the Unraveler and the Tangle stand in their
    // own bundled stills, resolved by the one resolver
    // (enemyImgFor) the Table and the Battleground read —
    // before this binding the map wore the Fray's walk on
    // every kind, and their own faces stood bound only on
    // the other grounds.
    // THE DEPTH PASS (2026-10-26): the dark are standing
    // things — collected as loose nodes for the pass (each
    // wanderer's base anchor is the ground under its feet);
    // the spring-and-flight below keeps its own overlay.
    const wandererNodes = wanderers.map(w => {
          const t = tiles.find(t => t.id === w.tileId);
          if (!t) return null;
          const base = tilePos(t);
          // THE FREE POINT (Nigel, 2026-10-23): the dark
          // stands where it walks — its own stored point on
          // the land, read through the same iso delta as
          // every figure's standing point.
          // THE SMOOTH GLIDE (rung 1, 2026-11-11): the point
          // read here is the GLIDING point — between serves
          // the dark is drawn walking from its previous
          // served point to its latest, on the wall clock,
          // clamped at the latest and snapped on teleports
          // (enemyGlide.ts). The anchor tile (w.tileId) is
          // the latest serve's, as it always was — a walk
          // crosses its own hex's border only in the last
          // fraction of a step, and the free point was
          // always read as a delta off the anchor's heart,
          // indifferent to which side of the line it falls.
          const drawnW = enemyGlidePoint(enemyGlideRef.current, w.id, w, Date.now());
          const dp = isoOffset(drawnW.q, drawnW.r, size);
          const dc = isoOffset(t.q, t.r, size);
          const cx = base.cx + (dp.px - dc.px);
          const cy = base.cy + (dp.py - dc.py);
          const wh = size * 0.475; // enemies halved (Nigel, 2026-12-22)
          const sway = Math.sin(marchNow / 620 + w.id * 1.7) * 1.6 / zoom;
          // THE WOUND TRACK (Nigel, 2026-10-20): a Fray his
          // weapon has bitten wears its wounds — a thin dark
          // bar above it, emptying as the blows deepen.
          const wounded = w.hp != null && w.maxHp != null && w.hp < w.maxHp;
          return (
            <g key={w.id}>
              <ellipse cx={cx} cy={cy + size * 0.17} rx={size * 0.3} ry={size * 0.11} fill="rgba(0,0,0,0.42)" />
              <EnemyFaceSvgImage kind={w.kind} art={enemyArtData?.art} x={cx - wh / 2} y={cy - wh * 0.66 + sway} width={wh} height={wh}
                opacity={0.95} />
              {/* THE ENEMY TAP (Nigel, 2026-10-20; re-ruled
                  2026-10-23 — Recovery R4; routed by target
                  profiles 2026-10-24): a tap on the dark
                  itself goes to the enemy router
                  (handleEnemyTap) — a planted Blade springs
                  first, then the readied working by its
                  declared profiles — the server refereeing
                  each road and answering plainly. */}
              <circle cx={cx} cy={cy} r={size * 0.36} fill="transparent" pointerEvents="all"
                style={{ cursor: "pointer" }}
                onClick={(e) => { e.stopPropagation(); void handleEnemyTap(w); }}>
                <title>Loose the Single Blade on this dark thing, or cast your readied working at it</title>
              </circle>
              {wounded && (
                <g>
                  <rect x={cx - size * 0.26} y={cy - wh * 0.78 + sway} width={size * 0.52} height={2.6 / zoom} fill="rgba(6,4,10,0.82)" stroke="rgba(160,60,50,0.6)" strokeWidth={0.4 / zoom} />
                  <rect x={cx - size * 0.26} y={cy - wh * 0.78 + sway} width={size * 0.52 * Math.max(0, (w.hp ?? 0) / (w.maxHp ?? 1))} height={2.6 / zoom} fill="#b0402f" />
                </g>
              )}
            </g>
          );
        });
    const dropFxLayer = (
      <g key="dropfx" pointerEvents="none">
        {/* THE SPRING AND THE FLIGHT (the loot table fix,
            2026-10-25): a fell's drops spring out of the
            ground the dark stood on and fly to the Tender —
            drawn on the map's own clock, each face a beat
            behind the last, energy wearing its size law,
            attunement the Root Sap at its element's hue. */}
        {dropFx.filter(f => marchNow - f.born < 1200).map(f => {
          const host = tiles.find(t => t.q === Math.round(f.fromQ) && t.r === Math.round(f.fromR)) ?? tiles[0];
          const tenderTile = tenderStand ? tiles.find(t => t.id === tenderStand.tileId) : null;
          if (!host || !tenderTile) return null;
          const hb = tilePos(host);
          const hd = isoOffset(f.fromQ, f.fromR, size);
          const hc = isoOffset(host.q, host.r, size);
          const from = { x: hb.cx + (hd.px - hc.px), y: hb.cy + (hd.py - hc.py) };
          const tb = tilePos(tenderTile);
          return (
            <g key={`dropfx-${f.id}`} pointerEvents="none">
              {f.drops.map((d, i) => {
                const t01 = Math.max(0, Math.min(1, (marchNow - f.born - i * 110) / 800));
                if (t01 <= 0 || t01 >= 1) return null;
                const ease = 1 - Math.pow(1 - t01, 2);
                const x = from.x + (tb.cx - from.x) * ease;
                const y = from.y + (tb.cy - from.y) * ease - Math.sin(t01 * Math.PI) * size * 0.5;
                const s = dropSize(d);
                return <image key={i} href={faceForDrop(d)} x={x - s / 2} y={y - s / 2} width={s} height={s} opacity={0.95} style={{ filter: filterForDrop(d) }} />;
              })}
            </g>
          );
        })}
      </g>
    );
    // ── THE DEPTH PASS, GATHERED (2026-10-26) ──────────────
    // The standing things the layers above drew as fixed
    // strata are gathered here with their base anchors — the
    // seat buildings already stand in the pass (pushed as
    // their tiles were dressed); the rest join now, each
    // anchor read off the very reckoning its own drawing
    // uses, so the sort can never drift from the picture:
    //   · a field Awoken — the ground under its feet (fy, the
    //     figures' own depth measure since free standing);
    //   · a construction wall — the front point of its
    //     footprint;
    //   · a seed — a grown seed's drawn base (the hex heart
    //     + the seat's drop), a fallen seed's hex heart;
    //   · a wanderer — the ground under its feet;
    //   · a defence work — its front living node's ground.
    figureRows.forEach((row, i) => {
      const node = awokenElements[i];
      if (node) standingItems.push({ key: `standing-fig-${row.placement.id}`, baseY: row.fy, node });
    });
    // THE ROOM's SEATS, standing on the land (THE HOMELAND
    // SERVES DISCORD, 2026-10-28): every other seated Tender's
    // figure at their stand, in their class's own idle frame —
    // the same standing form the viewer's own figure takes —
    // with their name above their head. A seat stepped away
    // stands dimmed; its figure does not leave.
    (roomSeats ?? []).forEach((seat) => {
      if (seat.tileId == null) return;
      const t = tiles.find(tt => tt.id === seat.tileId);
      if (!t) return;
      const art = seat.classKey ? TENDER_CLASSES[seat.classKey as TenderClassId] : null;
      if (!art) return;
      const c = tilePos(t);
      const fh = 30 * (0.8 + zoom * 0.5) / zoom;
      const feet = c.cy + fh * 0.16;
      const node = (
        <g key={`room-seat-${seat.tenderId ?? seat.name}`} pointerEvents="none" opacity={seat.away ? 0.45 : 1}>
          <ellipse cx={c.cx} cy={feet} rx={fh * 0.3} ry={fh * 0.09} fill="rgba(0,0,0,0.35)" />
          <image href={art.idle} x={c.cx - fh / 2} y={feet - fh} width={fh} height={fh} preserveAspectRatio="xMidYMax meet" />
          <text x={c.cx} y={feet - fh - 3 / zoom} textAnchor="middle" fontSize={7.5 / zoom} fontWeight={700}
            fill="#cfe8ff" style={{ paintOrder: "stroke", stroke: "rgba(8,2,14,0.92)", strokeWidth: 3 / zoom, letterSpacing: "0.03em" }}>
            {seat.name}
          </text>
        </g>
      );
      standingItems.push({ key: `standing-seat-${seat.tenderId ?? seat.name}`, baseY: c.cy, node });
    });
    buildPieces.filter(p => isWallKind(p.kind)).forEach((p, i) => {
      const node = buildWallNodes[i];
      if (!node) return;
      const liftY = pieceLiftY(p);
      const A = landPt(p.footprint[0][0], p.footprint[0][1]);
      const B = landPt(p.footprint[1][0], p.footprint[1][1]);
      standingItems.push({ key: `standing-piece-${p.id}`, baseY: Math.max(A.y, B.y) + liftY, node: <g key={`standing-piece-${p.id}`} className="build-walls" pointerEvents="none">{node}</g> });
    });
    mapSeeds.forEach((sd, i) => {
      const node = seedNodes[i];
      if (!node) return;
      const t = tiles.find(tt => tt.id === sd.tileId);
      if (!t) return;
      const { cy } = tilePos(t);
      const grown = sd.stage === "sapling" || sd.stage === "beacon" || sd.stage === "bastion";
      standingItems.push({ key: `standing-seed-${sd.id}`, baseY: grown ? cy + size * 0.3 : cy, node: <g key={`standing-seed-${sd.id}`} pointerEvents="none">{node}</g> });
    });
    // THE MOON SHROOM (Nigel, 2026-11-10): a standing thing
    // of the depth pass, seated where the grown seeds seat —
    // its base on the hex's heart line. MAX HEIGHT = twice a
    // bastion's: the bastion-stage face fills its hex (as
    // wide as the face at the base line, its height the art's
    // own 992/512), and the shroom at full growth stands
    // twice that tall, wearing its artwork's own proportions
    // (1200×2900). THE RISE, DRAWN on the masonry law (the
    // wall's own drawing, 2026-10-29): the face stands at its
    // FULL size and EMERGES — sunk by the un-grown share of
    // its height and clipped at the ground line, so what is
    // still underground is never drawn, and no axis of the
    // art is ever scaled by the growth. At its base, the
    // blue/white glowing gravel it sprouted with: a soft
    // moonlit bed and its scattered stones, seeded per shroom
    // so a shroom's gravel is its own and never reshuffles.
    moonShrooms.forEach((ms) => {
      const t = tiles.find(tt => tt.id === ms.tileId);
      if (!t) return;
      const { cx, cy } = tilePos(t);
      const base = cy + size * 0.3;
      const bastionH = hexWidthAtY(cx, cy, size, base) * (992 / 512);
      const fullH = bastionH * 2;
      const fullW = fullH * (1200 / 2900);
      const sink = (1 - Math.max(0, Math.min(1, ms.growth))) * fullH;
      const clipId = `moon-clip-${ms.id}`;
      const glowId = `moon-glow-${ms.id}`;
      let seedA = (ms.id * 2654435761) >>> 0 || 1;
      const rnd = () => {
        seedA = (seedA + 0x6d2b79f5) | 0;
        let tt = Math.imul(seedA ^ (seedA >>> 15), 1 | seedA);
        tt = (tt + Math.imul(tt ^ (tt >>> 7), 61 | tt)) ^ tt;
        return ((tt ^ (tt >>> 14)) >>> 0) / 4294967296;
      };
      const gravelFills = ["#eaf4ff", "#cfe4ff", "#a9c8ff", "#ffffff"];
      const gravel = Array.from({ length: 16 }, (_, i) => {
        const ang = rnd() * Math.PI * 2, rad = Math.sqrt(rnd());
        const gx = cx + Math.cos(ang) * rad * fullW * 0.30;
        const gy = base + Math.sin(ang) * rad * size * 0.10 + size * 0.02;
        const gr = (0.9 + rnd() * 1.8) * Math.max(0.6, size / 54);
        return <circle key={i} cx={gx} cy={gy} r={gr} fill={gravelFills[i % 4]} opacity={0.8} />;
      });
      const node = (
        <g key={`shroom-${ms.id}`} className="moon-shroom" data-shroom={ms.id} data-variant={ms.variant} data-growth={ms.growth} data-full-grown={ms.fullGrown ? "1" : undefined}>
          <defs>
            <clipPath id={clipId}>
              <rect x={cx - fullW} y={base - fullH - size} width={fullW * 2} height={fullH + size} />
            </clipPath>
            <radialGradient id={glowId}>
              <stop offset="0%" stopColor="rgb(190,216,255)" stopOpacity="0.85" />
              <stop offset="60%" stopColor="rgb(150,180,240)" stopOpacity="0.35" />
              <stop offset="100%" stopColor="rgb(150,180,240)" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g clipPath={`url(#${clipId})`} transform={`translate(${cx},${base})`}>
            <DreamshroomArraySvg seed={ms.id * 31 + 7} growth={ms.growth} size={fullH * 0.62} />
          </g>
          <ellipse cx={cx} cy={base + size * 0.02} rx={fullW * 0.34} ry={size * 0.13} fill={`url(#${glowId})`} />
          {gravel}
        </g>
      );
      standingItems.push({ key: `standing-shroom-${ms.id}`, baseY: base, node: <g key={`standing-shroom-${ms.id}`} pointerEvents="none">{node}</g> });
    });
    // THE RUNE (Nigel, 2026-11-10): a standing thing of the
    // depth pass, seated where the grown seeds seat — its
    // base on the hex's heart line. FULL HEIGHT = 2/3 a
    // bastion's: the bastion-stage face fills its hex (as
    // wide as the face at the base line, its height the
    // art's own 992/512), and the Rune at full raising
    // stands 2/3 of that, wearing its artwork's own
    // proportions (1200×1800). THE RISE, DRAWN on the
    // masonry law (the wall's own drawing, 2026-10-29): the
    // face stands at its FULL size and EMERGES — sunk by
    // the un-risen share of its height and clipped at the
    // ground line, so what is still underground is never
    // drawn, and no axis of the art is ever scaled by the
    // rising.
    runes.forEach((rn) => {
      const t = tiles.find(tt => tt.id === rn.tileId);
      if (!t) return;
      const { cx, cy } = tilePos(t);
      const base = cy + size * 0.3;
      const bastionH = hexWidthAtY(cx, cy, size, base) * (992 / 512);
      const fullH = bastionH * (2 / 3);
      const fullW = fullH * (1200 / 1800);
      const sink = (1 - Math.max(0, Math.min(1, rn.progress))) * fullH;
      const clipId = `rune-clip-${rn.id}`;
      const node = (
        <g key={`rune-${rn.id}`} className="the-rune" data-rune={rn.id} data-progress={rn.progress} data-complete={rn.complete ? "1" : undefined}>
          <defs>
            <clipPath id={clipId}>
              <rect x={cx - fullW} y={base - fullH - size} width={fullW * 2} height={fullH + size} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <image href={runeStoneArt} x={cx - fullW / 2} y={base - fullH + sink} width={fullW} height={fullH} />
          </g>
        </g>
      );
      standingItems.push({ key: `standing-rune-${rn.id}`, baseY: base, node: <g key={`standing-rune-${rn.id}`} pointerEvents="none">{node}</g> });
    });
    // THE SHRUB, standing on the land (Nigel, 2026-11-10):
    // at full growth it stands A THIRD OF A TENDER'S HEIGHT
    // — the Tender figure on this face stands 62 land units
    // tall (the measure the Sapling itself was set by), and
    // the Shrub is reckoned from her. Its growth obeys the
    // EMERGENCE LAW: the whole painting is drawn at its true
    // size, sunk (1 − growth) of its ink's height BELOW its
    // standing place, and clipped at the tile's ground line
    // (the base line the seeds use), so only what has broken
    // through the ground shows — nothing scales, nothing
    // pops. The painting's ink occupies x 744–1178, y 417–
    // 728 of its 1920×1280 canvas (fractions of the whole:
    // ink height 311/1280, ink bottom 728/1280, ink centre
    // 961/1920). Wounds pale it, in the works' own language
    // (the opacity the defence nodes wear), and a watered
    // shrub drinks on — the card over the orb speaks its
    // numbers, not the surface.
    shrubs.forEach((s) => {
      const t = tiles.find(tt => tt.id === s.tileId);
      if (!t || s.growth <= 0) return;
      const { cx, cy } = tilePos(t);
      const base = cy + size * 0.3;
      const drawH = (62 / 3) * (1280 / 311);
      const drawW = drawH * (1920 / 1280);
      const sink = (1 - s.growth) * (62 / 3);
      const top = base + sink - drawH * (728 / 1280);
      const left = cx - drawW * (961 / 1920);
      const clipId = `shrub-clip-${s.id}`;
      const node = (
        <g key={`standing-shrub-${s.id}`} pointerEvents="none">
          <ellipse cx={cx} cy={base + size * 0.05} rx={size * 0.3} ry={size * 0.09} fill="rgba(0,0,0,0.3)" />
          <clipPath id={clipId}><rect x={cx - size} y={base - size * 4} width={size * 2} height={size * 4} /></clipPath>
          <g clipPath={`url(#${clipId})`}>
            <image href={shrubArt} x={left} y={top} width={drawW} height={drawH}
              opacity={0.35 + 0.65 * Math.max(0, Math.min(1, s.hp / s.maxHp))} preserveAspectRatio="none" />
          </g>
        </g>
      );
      standingItems.push({ key: `standing-shrub-${s.id}`, baseY: base, node });
    });
    // THE DARK'S TENDRILS, creeping on the ground (Dark
    // Builds, Nigel, 2026-11-20): each tendril tile wears
    // a dark growth across its face — ink-dark strokes
    // crawling from the tile's heart toward its edges over
    // a faint curse-coloured seep, seeded per tendril so a
    // tendril's creep is its own and never reshuffles. A
    // tendril cut off from its Root withers pale. No new
    // art: drawn shapes in the dark's own ink, as the
    // defence nodes and the works are drawn.
    darkGrowth.tendrils.forEach((tn) => {
      const t = tiles.find(tt => tt.id === tn.tileId);
      if (!t) return;
      const { cx, cy } = tilePos(t);
      const base = cy + size * 0.3;
      let seedT = (tn.id * 2654435761) >>> 0 || 1;
      const rndT = () => {
        seedT = (seedT + 0x6d2b79f5) | 0;
        let tt = Math.imul(seedT ^ (seedT >>> 15), 1 | seedT);
        tt = (tt + Math.imul(tt ^ (tt >>> 7), 61 | tt)) ^ tt;
        return ((tt ^ (tt >>> 14)) >>> 0) / 4294967296;
      };
      const ink = tn.withering ? "#4a3a42" : "#170a12";
      const op = tn.withering ? 0.45 : 0.88;
      const strokes = Array.from({ length: 4 }, (_, i) => {
        const ang = rndT() * Math.PI * 2;
        const bend = (rndT() - 0.5) * 1.2;
        const ex = cx + Math.cos(ang) * size * 0.52, ey = cy + Math.sin(ang) * size * 0.30;
        const mx = cx + Math.cos(ang + bend) * size * 0.26, my = cy + Math.sin(ang + bend) * size * 0.15;
        return <path key={i} d={`M ${cx} ${cy} Q ${mx} ${my} ${ex} ${ey}`} fill="none" stroke={ink} strokeWidth={Math.max(1.4, size * 0.055)} strokeLinecap="round" opacity={op} />;
      });
      const knots = Array.from({ length: 3 }, (_, i) => {
        const ang = rndT() * Math.PI * 2, rad = 0.12 + rndT() * 0.24;
        return <circle key={i} cx={cx + Math.cos(ang) * size * rad} cy={cy + Math.sin(ang) * size * rad * 0.6} r={Math.max(1.2, size * 0.045)} fill={ink} opacity={op} />;
      });
      const node = (
        <g key={`standing-tendril-${tn.id}`} className="dark-tendril" data-tendril={tn.id} data-withering={tn.withering ? "1" : undefined}>
          <ellipse cx={cx} cy={cy} rx={size * 0.5} ry={size * 0.29} fill="#940e34" opacity={tn.withering ? 0.05 : 0.10} />
          {strokes}
          {knots}
        </g>
      );
      standingItems.push({ key: `standing-tendril-${tn.id}`, baseY: base, node: <g key={`standing-tendril-${tn.id}`} pointerEvents="none">{node}</g> });
    });
    // THE ROOT, standing on its tile (Dark Builds, Nigel,
    // 2026-11-20): the dark's building — a knotted mound
    // of ink-dark spikes, drawn shapes in the dark's own
    // palette, no new art. It stands a little over half a
    // Tender tall. Its wounds show as pale cracks in the
    // ink as its health falls; its numbers live on the
    // tile's click card, never on the surface.
    if (darkGrowth.root) {
      const rt = darkGrowth.root;
      const t = tiles.find(tt => tt.id === rt.tileId);
      if (t) {
        const { cx, cy } = tilePos(t);
        const base = cy + size * 0.3;
        const frac = rt.maxHp > 0 ? Math.max(0, Math.min(1, rt.hp / rt.maxHp)) : 0;
        const node = (
          <g key={`standing-root-${rt.id}`} className="the-root" data-root={rt.id} data-hp={rt.hp} data-max-hp={rt.maxHp}>
            <ellipse cx={cx} cy={base + size * 0.03} rx={size * 0.46} ry={size * 0.15} fill="#12060d" />
            <path d={`M ${cx - size * 0.30} ${base} Q ${cx - size * 0.26} ${base - size * 0.30} ${cx - size * 0.13} ${base - size * 0.40} Q ${cx - size * 0.20} ${base - size * 0.16} ${cx - size * 0.16} ${base} Z`} fill="#241019" />
            <path d={`M ${cx + size * 0.14} ${base} Q ${cx + size * 0.20} ${base - size * 0.34} ${cx + size * 0.30} ${base - size * 0.46} Q ${cx + size * 0.30} ${base - size * 0.18} ${cx + size * 0.28} ${base} Z`} fill="#0d050a" />
            <path d={`M ${cx - size * 0.17} ${base} Q ${cx - size * 0.10} ${base - size * 0.44} ${cx} ${base - size * 0.64} Q ${cx + size * 0.10} ${base - size * 0.44} ${cx + size * 0.17} ${base} Z`} fill="#170a12" />
            <ellipse cx={cx - size * 0.34} cy={base + size * 0.02} rx={size * 0.13} ry={size * 0.05} fill="#170a12" />
            <ellipse cx={cx + size * 0.34} cy={base + size * 0.02} rx={size * 0.13} ry={size * 0.05} fill="#241019" />
            {frac < 0.66 && (
              <path d={`M ${cx - size * 0.03} ${base - size * 0.58} L ${cx + size * 0.02} ${base - size * 0.40} L ${cx - size * 0.02} ${base - size * 0.24}`} fill="none" stroke="#7a5c68" strokeWidth={Math.max(0.8, size * 0.02)} opacity={0.9} />
            )}
            {frac < 0.33 && (
              <path d={`M ${cx + size * 0.20} ${base - size * 0.40} L ${cx + size * 0.24} ${base - size * 0.22} L ${cx + size * 0.19} ${base - size * 0.08}`} fill="none" stroke="#7a5c68" strokeWidth={Math.max(0.8, size * 0.02)} opacity={0.9} />
            )}
          </g>
        );
        standingItems.push({ key: `standing-root-${rt.id}`, baseY: base, node: <g key={`standing-root-${rt.id}`} pointerEvents="none">{node}</g> });
      }
    }
    wanderers.forEach((w, i) => {
      const node = wandererNodes[i];
      if (!node) return;
      const t = tiles.find(tt => tt.id === w.tileId);
      if (!t) return;
      const base = tilePos(t);
      // The depth sort reads the same GLIDING point the
      // node was drawn at (the smooth glide, rung 1), so a
      // walking enemy crosses in front of and behind the
      // standings at the line it is actually drawn on.
      const drawnW = enemyGlidePoint(enemyGlideRef.current, w.id, w, Date.now());
      const dp = isoOffset(drawnW.q, drawnW.r, size);
      const dc = isoOffset(t.q, t.r, size);
      standingItems.push({ key: `standing-dark-${w.id}`, baseY: base.cy + (dp.py - dc.py), node: <g key={`standing-dark-${w.id}`} pointerEvents="none">{node}</g> });
    });
    defenceWorks.forEach((wk, i) => {
      const node = defenceWorkNodes[i];
      if (!node) return;
      let front = Number.NEGATIVE_INFINITY;
      for (const n of wk.nodes) {
        if (n.hp <= 0) continue;
        const dp = isoOffset(n.q, n.r, size);
        front = Math.max(front, originY + dp.py);
      }
      standingItems.push({ key: `standing-work-${wk.id}`, baseY: (front === Number.NEGATIVE_INFINITY ? 0 : front) + size * 0.08, node: <g key={`standing-work-${wk.id}`} pointerEvents="none">{node}</g> });
    });
    // THE GROVE'S TREES STAND (Nigel, 2026-10-27: "spring
    // leaf is using the wrong sprite. i much prefer my
    // twin tree sprigs with the srites"): the mother and
    // every rooted sapling wear his Twin Trees art
    // STANDING in this pass — base at the grove's anchor
    // (her planted point when the cast carried one, read
    // by the same iso delta the workings layer draws her
    // glow by; else her tile's heart), sorted with the
    // other standing things. The glow itself stays on
    // the ground in the workings layer; nothing of the
    // grove is drawn flat any more.
    workings.filter((w) => w.engine === "springleaf").forEach((w) => {
      const gNums = (w.nums ?? {}) as any;
      const t = w.tileId != null ? tiles.find((tt) => tt.id === w.tileId) : null;
      if (!t) return;
      const base0 = tilePos(t);
      let bx = base0.cx, by = base0.cy;
      if (typeof gNums.aimQ === "number" && typeof gNums.aimR === "number") {
        const dp = isoOffset(gNums.aimQ, gNums.aimR, size);
        const dc = isoOffset(t.q, t.r, size);
        bx += dp.px - dc.px; by += dp.py - dc.py;
      }
      const treeNode = (keyStr: string, cxp: number, cyp: number, wdt: number, kind: "mother" | "sapling") => {
        const hgt = wdt * (491 / 607);
        return (
          <g key={keyStr} className="grove-trees" pointerEvents="none">
            <image className="grove-tree" data-grove-tree={kind} href={glyphTreesImg} x={cxp - wdt / 2} y={cyp - hgt} width={wdt} height={hgt} preserveAspectRatio="xMidYMax meet" />
          </g>
        );
      };
      standingItems.push({ key: `standing-grove-${w.id}`, baseY: by, node: treeNode(`standing-grove-${w.id}`, bx, by, size * 0.95, "mother") });
      const saps: { tileId: number; rooted?: boolean }[] = Array.isArray(gNums.saplings) ? gNums.saplings : [];
      saps.filter((s) => s.rooted).forEach((s, i) => {
        const st = tiles.find((tt) => tt.id === s.tileId);
        if (!st) return;
        const sp = tilePos(st);
        standingItems.push({ key: `standing-grove-${w.id}-sap-${i}`, baseY: sp.cy, node: treeNode(`standing-grove-${w.id}-sap-${i}`, sp.cx, sp.cy, size * 0.55, "sapling") });
      });
    });
    // Back to front by base line. The sort is stable: things
    // sharing a base line keep the order the strata gave
    // them (buildings, figures, walls, seeds, the dark,
    // defence works), as they painted before this pass.
    standingItems.sort((a, b) => a.baseY - b.baseY);
    // THE TERRAIN SPLIT (the smooth glide, rung 1,
    // 2026-11-11): the tile faces built above are HOISTED
    // out of this render and held in the component's cache,
    // keyed by everything the faces read EXCEPT the motion
    // state (the clocks, the wanderers, the frame census).
    // React keeps the subtree whose element is the identical
    // object — so on a tick that only moves figures (a glide
    // frame, a clock tick), the whole tile layer — thousands
    // of nodes — is not re-diffed at all, and the DOM does
    // not re-mutate under it. A tick that changes the land
    // itself (a new snapshot, a pan, a zoom, the art
    // arriving) changes the key, and the faces rebuild once,
    // exactly as they always did. The key is assembled from
    // the state variables' own identities in the component
    // body (terrainCacheKey, below renderGrid), which is
    // threaded in as this function's one new input.
    const terrainFaces = takeTerrainFaces(terrainCacheKey, elements);
    // The Tender's own base line, read back into land space
    // through the camera transform's inverse — he paints
    // between the standings behind his line and those before
    // it, in the screen space where he has always ridden.
    const tenderBaseY = tenderFig
      ? originY + (tenderFig.y - originY - pan.y) / zoom
      : Number.POSITIVE_INFINITY;
    const standingsBack = standingItems.filter(it => it.baseY <= tenderBaseY);
    const standingsFront = standingItems.filter(it => it.baseY > tenderBaseY);
    // ONE PARENT FOR EVERY STANDING THING (Nigel, 2026-12-18:
    // 2D images disappearing/reappearing, biggest culprit):
    // back and front once painted in two different camera
    // groups, so a figure crossing the Tender's base line —
    // or the Tender walking past a company — moved between
    // DOM parents, and React unmounted/remounted its whole
    // image stack: the vanish-and-reload he sees. All
    // standings now paint in ONE group, in depth order, with
    // the Tender seated between back and front inside it:
    // his layer is screen-space, so it rides the camera's
    // exact inverse transform and lands pixel-identical.
    const camInverse = `translate(${originX} ${originY}) scale(${1 / zoom}) translate(${-originX - pan.x} ${-originY - pan.y})`;
    const standingsAll = [
      ...standingsBack.map(it => it.node),
      ...(tenderLayer ? [<g key="tender-standing" transform={camInverse}>{tenderLayer}</g>] : []),
      ...standingsFront.map(it => it.node),
    ];

    // THE SPARK CLAIM MARKER RIDES ON TOP (Nigel, 2026-11-12:
    // "ive found my first fire aspect but the button to claim
    // it is behind so many things i cant click it"). The marker
    // (t.spark === 1) used to be painted inside its own tile's
    // group, mid tile-pass — in SVG the topmost shape at a
    // point takes the click, so everything painted after it
    // (the rest of that tile's dressing, every later tile, the
    // hit layer, buildings, figures, effects, the light layer)
    // buried it, and the tap landed anywhere but on it. It now
    // stands in its own overlay in the LAST camera group of
    // the map, above every layer: same face, same words, same
    // claim — only the seat moved. Each marker anchors at its
    // tile's drawn place (tilePos — tray lift and float rise
    // ride inside it — with the terrain layer's own hover lift
    // beside it, exactly as the tile group carried it), and
    // only the marker's own image and words take clicks: no
    // hit area is laid over the map, so taps elsewhere are
    // untouched.
    const sparkClaimLayer = (
      <g key="spark-claims">
        {sortedTiles.filter((t: any) => t.spark === 1).map((t: any) => {
          const { cx, cy } = tilePos(t);
          const lift = t.cursed ? 0 : -5; // match the terrain layer's lift
          return (
            <g key={`spark-claim-${t.id}`} transform={`translate(0,${lift / zoom})`}>
              <g className="spark-claim-marker" data-tile-id={t.id} onClick={(e) => { e.stopPropagation(); if (bandJustClosed()) return; handleSparkClick(t.id); }} style={{ cursor: "pointer" }}>
                {fireAspectImg ? (
                  <image href={fireAspectImg} x={cx - 30 / zoom} y={cy - 40 / zoom} width={60 / zoom} height={60 / zoom}
                    preserveAspectRatio="xMidYMid meet" opacity="0.95" />
                ) : (
                  <text x={cx} y={cy - 10 / zoom} textAnchor="middle" fontSize={24 / zoom} fill="#ff6600" opacity="0.95">🔥</text>
                )}
                <text x={cx} y={cy + 25 / zoom} textAnchor="middle" fontSize={8 / zoom}
                  fill="#ffaa00" opacity="0.9" fontWeight="bold">
                  SPARK — tap to claim
                </text>
              </g>
            </g>
          );
        })}
      </g>
    );

    // The land rides the camera: tile art in the back group, the
    // screen-space hit layer at its old stacking place, every
    // other land layer in the front groups — both carrying the
    // ONE camera transform. The standings paint by the DEPTH
    // PASS (above): the ground's own dressing first (shroom
    // wedges, build floors, the floor writings, the guides),
    // then the standings behind the Tender's base line, then
    // the Tender himself in screen space, then the standings
    // before his line, then the overlays that have always
    // ridden on top (targeting, columns, the drop flights,
    // the guides and markers and ghosts) — and last of all,
    // in its own camera group, the spark claim markers, which
    // nothing on the map may cover (Nigel, 2026-11-12).
    return (
      <>
        <g key="land-back" className="land-cam" transform={camTransform}>
          <defs>{faceClipDefs}</defs>
          {terrainFaces}
        </g>
        {hitLayer}
        <g key="land-front" className="land-cam" transform={camTransform}>
          {lightLayer}
          {buildingElements}
          {buildFloorsLayer}
          {workingsLayer}
          {wgGuideLayer}
          {wgAttuneLayer}
          {standingsAll}
        </g>
        <g key="land-front-top" className="land-cam" transform={camTransform}>
          {columnsLayer}
          {dropFxLayer}
          {rainFallLayer}
          {patrolGuideLayer}
          {islandTraceLayer}
          {lineLayer}
          {bandLayer}
          {hoverLayer}
          {mistLayer}
          {targetMarker}
          {ghostLayer}
          {buildModeGhostLayer}
        </g>
        <g key="land-spark-top" className="land-cam" transform={camTransform}>
          {sparkClaimLayer}
        </g>
      </>
    );
  };

  const deedLabel = (deed: string) => {
    switch (deed) {
      case "wave_survived": return "Unravelings survived";
      case "curse_broken": return "Curses broken";
      case "battle_won": return "Battles won";
      case "level_10": return "Reached level 10";
      case "level_20": return "Reached level 20";
      case "level_30": return "Reached level 30";
      default: return deed;
    }
  };

/** Hall of Champions: dwellings for champions — house, feed, and raise the Hall. */
function HallPanel({ tenderItems, onUpdate, onChampionChange }: { tenderItems: any[]; onUpdate: () => void; onChampionChange?: () => void }) {
  const queryClient = useQueryClient();
  const hallQ = useQuery({ queryKey: ["hall"], queryFn: () => api.getHall(), refetchInterval: 30000 });
  const legendsQ = useQuery({ queryKey: ["legends"], queryFn: () => api.getLegends() });
  const championId = (legendsQ.data as any)?.champion?.id ?? null;
  const makeChampion = useMutation({
    mutationFn: (awakenedId: number) => api.setChampion({ awakenedId }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["legends"] }); onChampionChange?.(); },
    onError: (e: any) => alert(e.message),
  });
  const attQ = useQuery({ queryKey: ["aspectAttunement"], queryFn: () => api.getAspectAttunement() });
  const [selectedRoom, setSelectedRoom] = useState<number>(0);
  // Feeding reports inline (browser alerts are clunky on iPad); a level-up
  // also pulses the resident card gold.
  const [feedNote, setFeedNote] = useState<{ text: string; tone: "plain" | "leveled" | "error" } | null>(null);
  const [pulse, setPulse] = useState(false);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerPulse = () => {
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    setPulse(false);
    // Restart the animation even on back-to-back level-ups.
    requestAnimationFrame(() => requestAnimationFrame(() => setPulse(true)));
    pulseTimer.current = setTimeout(() => setPulse(false), 2000);
  };
  const refresh = () => { queryClient.invalidateQueries({ queryKey: ["hall"] }); queryClient.invalidateQueries({ queryKey: ["aspectAttunement"] }); onUpdate(); };
  const fundE = useMutation({ mutationFn: (amount: number) => api.fundHallEnergy({ amount }), onSuccess: refresh, onError: (e: any) => alert(e.message) });
  const fundEl = useMutation({ mutationFn: (v: { element: string; points: number }) => api.fundHallElement(v), onSuccess: refresh, onError: (e: any) => alert(e.message) });
  const begin = useMutation({ mutationFn: () => api.beginHallUpgrade(), onSuccess: refresh, onError: (e: any) => alert(e.message) });
  const house = useMutation({ mutationFn: (v: { roomIndex: number; awakenedId: number }) => api.houseAwoken(v), onSuccess: refresh, onError: (e: any) => alert(e.message) });
  const unhouse = useMutation({ mutationFn: (roomIndex: number) => api.unhouseAwoken({ roomIndex }), onSuccess: refresh, onError: (e: any) => alert(e.message) });
  const feed = useMutation({
    mutationFn: (v: { awakenedId: number; energy: number }) => api.feedEnergy(v),
    onSuccess: (r: any, v: any) => {
      refresh();
      const a = tenderItems.find(t => t.id === v.awakenedId);
      const name = a?.name ?? "Your champion";
      if (r.leveledUp) {
        setFeedNote({ tone: "leveled", text: `✦ ${name} rises to Lv ${r.newLevel}! (+${r.xpGain} XP${r.statPointsGained ? ` · +${r.statPointsGained} stat point${r.statPointsGained > 1 ? "s" : ""}` : ""})` });
        triggerPulse();
      } else {
        setFeedNote({ tone: "plain", text: `+${r.xpGain} XP — ${name} drinks deep.` });
      }
    },
    onError: (e: any) => setFeedNote({ tone: "error", text: e?.message ?? "Feeding failed." }),
  });

  if (hallQ.isPending) return <div className="champion-tab"><div className="celestial-title">Hall of Champions</div><img src={hallBanner} className="hall-banner" alt="The Hall of Champions" /><p className="quiet">Approaching the castle…</p></div>;
  const hall = hallQ.data?.hall;
  if (!hall) return (
    <div className="champion-tab">
      <div className="celestial-title">Hall of Champions</div>
      <img src={hallBanner} className="hall-banner" alt="The Hall of Champions" />
      <p className="quiet">No hall stands yet. Raise the 🏰 Hall of Champions from the build menu — a castle haunted by ancient Awokin, where your champions will dwell, be fed, and grow.</p>
    </div>
  );
  if (hall.status === "building") return (
    <div className="champion-tab">
      <div className="celestial-title">Hall of Champions</div>
      <img src={hallBanner} className="hall-banner" alt="The Hall of Champions" />
      <p className="quiet">The castle is rising from the stone… it will stand soon.</p>
    </div>
  );
  const housedIds = new Set(hall.rooms.map((r: any) => r.awakenedId).filter(Boolean));
  const room = hall.rooms[Math.min(selectedRoom, hall.rooms.length - 1)] ?? hall.rooms[0];
  const resident = room?.awakenedId ? tenderItems.find(t => t.id === room.awakenedId) : null;
  const cost = hall.nextCost;
  const fund = hall.fund;
  const elGlyph: Record<string, string> = { tide: "🌊", sky: "🌪️", stone: "🪨", root: "🌱" };
  const full = cost && fund.energy >= cost.energy && ["tide", "sky", "stone", "root"].every(el => fund[el] >= cost.elementalEach);
  const upgradeLeft = hall.upgradeReadyAt ? Math.max(0, new Date(hall.upgradeReadyAt).getTime() - Date.now()) : 0;

  return (
    <div className="champion-tab">
      <div className="celestial-title">🏰 Hall of Champions — Level {hall.level}</div>
      <img src={hallBanner} className="hall-banner" alt="The Hall of Champions" />
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0" }}>
        {hall.rooms.map((r: any) => {
          const a = r.awakenedId ? tenderItems.find(t => t.id === r.awakenedId) : null;
          return (
            <button key={r.roomIndex} className="abtn small" style={room?.roomIndex === r.roomIndex ? { outline: "2px solid #d4af6a" } : { opacity: 0.85 }} onClick={() => { setSelectedRoom(r.roomIndex); setFeedNote(null); }} title={a ? a.name : "Empty room"}>
              {a ? <img src={a.image_url} alt="" style={{ width: 34, height: 34, objectFit: "cover", borderRadius: 4, verticalAlign: "middle" }} /> : <span style={{ fontSize: 20 }}>🕯️</span>}
              <span style={{ marginLeft: 4 }}>Room {r.roomIndex + 1}</span>
            </button>
          );
        })}
      </div>
      {room && (resident ? (
        <div className={`champion-tab-card${pulse ? " levelup-pulse" : ""}`}>
          <img src={resident.image_url} alt={resident.name} />
          <div className="champion-name">{championId === resident.id ? "⭐ " : ""}{resident.name}</div>
          <div className="champion-stats">{resident.power}⚔ {resident.toughness}🛡 · Lv {resident.level ?? 0} · ✦ {resident.experience ?? 0} XP</div>
          {(() => {
            const into = resident.xp_into_level ?? Math.max(0, (resident.experience ?? 0) - (resident.xp_current ?? 0));
            const forNext = resident.xp_for_next_level ?? Math.max(0, (resident.xp_next ?? 0) - (resident.xp_current ?? 0));
            const pct = forNext > 0 ? Math.min(100, Math.round((into / forNext) * 100)) : 100;
            return (
              <div className="hall-xp">
                <div className="hall-xp-bar"><div className="hall-xp-fill" style={{ width: `${pct}%` }} /></div>
                <div className="hall-xp-text">✦ {into}/{forNext} XP — {Math.max(0, forNext - into)} to Lv {(resident.level ?? 0) + 1}</div>
              </div>
            );
          })()}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
            {[1, 5, 10].map(amt => (
              <button key={amt} className="abtn small" disabled={feed.isPending} onClick={() => feed.mutate({ awakenedId: resident.id, energy: amt })} title={`Feed ${amt} energy → ${amt * 2} XP`}>
                Feed {amt}✦ → {amt * 2} XP
              </button>
            ))}
            <button className="abtn small" onClick={() => unhouse.mutate(room.roomIndex)}>Leave room</button>
            {championId === resident.id
              ? <span className="quiet" style={{ alignSelf: "center" }}>Your champion — represents you in the Confluence.</span>
              : <button className="abtn small" style={{color:"#221a08",background:"#ffd700"}} disabled={makeChampion.isPending} onClick={() => makeChampion.mutate(resident.id)} title="Crown this Awokin as your champion">⭐ Make Champion</button>}
          </div>
          {feedNote && <div className={`hall-feed-note ${feedNote.tone}`}>{feedNote.text}</div>}
        </div>
      ) : (
        <div>
          <p className="quiet">Room {room.roomIndex + 1} stands empty. House an Awokin:</p>
          <div className="champion-field-list" style={{ maxHeight: 150 }}>
            {tenderItems.filter(a => !housedIds.has(a.id)).map(a => (
              <div key={a.id} className="champion-field-item">
                <img src={a.image_url} alt={a.name} />
                <div className="champion-field-info"><div>{a.name}</div><div className="quiet">Lv {a.level ?? 0} · {a.xp_into_level ?? 0}/{a.xp_for_next_level ?? 0} XP · {a.power}⚔ {a.toughness}🛡</div></div>
                <button className="abtn small" onClick={() => house.mutate({ roomIndex: room.roomIndex, awakenedId: a.id })}>House</button>
              </div>
            ))}
            {tenderItems.filter(a => !housedIds.has(a.id)).length === 0 && <p className="quiet">Every Awokin is housed or none remain.</p>}
          </div>
        </div>
      ))}
      {cost && !hall.upgrading && (
        <div style={{ marginTop: 12 }}>
          <div className="celestial-title" style={{ fontSize: 14 }}>Raise the Hall to Level {hall.level + 1}</div>
          <div style={{ fontSize: 13, display: "grid", gap: 4 }}>
            <div>✦ Energy: {fund.energy}/{cost.energy}
              <button className="abtn small" style={{ marginLeft: 8 }} disabled={fundE.isPending} onClick={() => fundE.mutate(10)}>+10</button>
              <button className="abtn small" style={{ marginLeft: 4 }} disabled={fundE.isPending} onClick={() => fundE.mutate(50)}>+50</button>
            </div>
            {(["tide", "sky", "stone", "root"] as const).map(el => (
              <div key={el}>{elGlyph[el]} {el}: {fund[el]}/{cost.elementalEach} <span className="quiet">(meter: {Math.floor(attQ.data?.levels?.[el] ?? 0)})</span>
                <button className="abtn small" style={{ marginLeft: 8 }} disabled={fundEl.isPending} onClick={() => fundEl.mutate({ element: el, points: 1 })}>+1</button>
                <button className="abtn small" style={{ marginLeft: 4 }} disabled={fundEl.isPending} onClick={() => fundEl.mutate({ element: el, points: 10 })}>+10</button>
              </div>
            ))}
          </div>
          {full ? <button className="abtn" style={{ marginTop: 8 }} disabled={begin.isPending} onClick={() => begin.mutate()}>Begin the raising ({cost.buildMinutes >= 1440 ? `${Math.round(cost.buildMinutes / 1440 * 10) / 10} days` : cost.buildMinutes >= 60 ? `${Math.round(cost.buildMinutes / 60 * 10) / 10} h` : `${cost.buildMinutes} min`})</button>
            : <p className="quiet" style={{ marginTop: 6 }}>Fill every reservoir, then begin. The spirits stir as the stores grow.</p>}
        </div>
      )}
      {hall.upgrading && <p className="quiet" style={{ marginTop: 10 }}>🛠️ The Hall is being raised — a new room opens in {Math.ceil(upgradeLeft / 3600000)}h {Math.ceil((upgradeLeft % 3600000) / 60000)}m. Housed champions rest undisturbed.</p>}
      {hall.level >= 10 && <p className="quiet" style={{ marginTop: 10 }}>Ten rooms stand. The Hall is complete — for now, the castle dreams no deeper.</p>}
    </div>
  );
}

  // ── THE BAND'S COMPLETION AND THE FINGER'S CHOOSING (the
  // group-orders fix, Nigel 2026-10-23 23:42: "i was able to
  // selece a group of awoken but the action menue did not
  // apear so i could not give them orders"). The defect, named
  // exactly: on the homeland a non-mouse drag armed the band
  // ONLY while the War-Grounds dock stood open (onPointerDown's
  // wgTileId gate), so a finger or pencil drag in the map's
  // normal posture panned the screen and never chose anyone —
  // and even with the dock open, the completion lived only in
  // the map div's own onPointerUp, so a release over the dock
  // the gate had forced open (or over the hand tray) never
  // completed the choosing: a drawn box, no menu, no orders.
  // Every standing drive proved the flow with a MOUSE, which
  // the button law had already freed of the gate — the touch
  // road was the dead one. The fix takes the Table's standing
  // shape for the finger (click law, 2026-10-23: there a drag
  // that BEGINS on one of my own standing Awokin draws the
  // band, a drag from empty ground pans): the homeland finger
  // now chooses the same way, dock or no dock; and the band's
  // completion is ONE function, run by the map's pointer-up
  // and by a window-level release listener, so a completed
  // drag-select raises the orders wheel wherever the hand
  // lifts. The mouse road is untouched, the single-Awoken
  // wheel is untouched, and no step is added anywhere:
  // selecting is the ask, the menu is the answer.

  /** Does this press (a map point, the svg's own measure)
   *  begin on a standing Awokin's own ground — within one
   *  hex's measure of where a fielded Awokin stands (its
   *  standing point, as the band's choosing reads it)? */
  const pressBeginsOnAwoken = (pt: { x: number; y: number }): boolean => {
    const reach = HEX_BASE_SIZE * zoom;
    for (const p of placements) {
      const t = tiles.find(tt => tt.id === p.tileId);
      if (!t) continue;
      let a = tileCenterScreen(t, pan, zoom);
      if (p.posQ != null && p.posR != null) {
        const dp = isoOffset(p.posQ, p.posR, HEX_BASE_SIZE * zoom);
        const dc = isoOffset(t.q, t.r, HEX_BASE_SIZE * zoom);
        a = { cx: a.cx + (dp.px - dc.px), cy: a.cy + (dp.py - dc.py) };
      }
      if (Math.hypot(a.cx - pt.x, a.cy - pt.y) <= reach) return true;
    }
    return false;
  };

  /** The band's completion: the wardens inside the band are
   *  chosen, and their orders wheel rises where the hand
   *  lifted — one caught gets ITS wheel; a company gets the
   *  company's wheel (March · Attack · Defend · Follow). */
  const completeBand = (clientX: number, clientY: number) => {
    const rect = bandRectRef.current;
    bandRectRef.current = null;
    setBand(null);
    if (!rect) return;
    const x0 = Math.min(rect.x0, rect.x1), x1 = Math.max(rect.x0, rect.x1);
    const y0 = Math.min(rect.y0, rect.y1), y1 = Math.max(rect.y0, rect.y1);
    bandClosedAt.current = Date.now();
    // The wardens inside the band are chosen. A MARCHER is
    // caught by where it stands on its road (the same road +
    // clock derivation the map draws); a STANDING figure by
    // its own standing point (Nigel, 2026-10-23 — the band
    // gathers Awoken where they stand, never by a centre
    // borrowed from their tile); the patrolling by their
    // post, as ever.
    const chosen: number[] = [];
    const bandSize = HEX_BASE_SIZE * zoom; // the render block's own measure
    const centerOf = (t: TerritoryTile) => {
      const { px, py } = isoOffset(t.q, t.r, bandSize);
      return { cx: 250 + px + pan.x, cy: 170 + py + pan.y - (Math.max(1, t.height || 1) - 1) * Math.round(bandSize * 0.2) };
    };
    for (const p of placements) {
      const t = tiles.find(tt => tt.id === p.tileId);
      if (!t) continue;
      let anchor = centerOf(t);
      let onRoad = false;
      const road = marchRoadOf(p).map(id => tiles.find(tt => tt.id === id)).filter(Boolean) as TerritoryTile[];
      if (road.length >= 2 && p.marchSince && p.marchEnds && p.marchEnds > p.marchSince) {
        const centers = road.map(centerOf);
        // The same cursed weighting the walker's drawn
        // place uses (a segment into cursed ground takes
        // twice its share of the hour).
        const total = centers.reduce((s, c, i) => i === 0 ? 0 : s + Math.hypot(c.cx - centers[i - 1].cx, c.cy - centers[i - 1].cy) * (road[i].cursed ? 2 : 1), 0);
        if (total > 0) {
          onRoad = true;
          let d = Math.min(1, Math.max(0, (Date.now() - p.marchSince) / (p.marchEnds - p.marchSince))) * total;
          for (let i = 0; i < centers.length - 1; i++) {
            const len = Math.hypot(centers[i + 1].cx - centers[i].cx, centers[i + 1].cy - centers[i].cy) * (road[i + 1].cursed ? 2 : 1);
            if (d <= len) { const k = len ? d / len : 0; anchor = { cx: centers[i].cx + (centers[i + 1].cx - centers[i].cx) * k, cy: centers[i].cy + (centers[i + 1].cy - centers[i].cy) * k }; break; }
            d -= len;
            anchor = centers[centers.length - 1];
          }
        }
      }
      if (!onRoad && p.posQ != null && p.posR != null) {
        const dp = isoOffset(p.posQ, p.posR, bandSize);
        const dc = isoOffset(t.q, t.r, bandSize);
        anchor = { cx: anchor.cx + (dp.px - dc.px), cy: anchor.cy + (dp.py - dc.py) };
      }
      if (anchor.cx >= x0 && anchor.cx <= x1 && anchor.cy >= y0 && anchor.cy <= y1) chosen.push(p.awakenedId);
    }
    if (chosen.length) setSelectedCompany(null);
    if (chosen.length === 1) {
      // One caught: ITS orders wheel, where the band's
      // release falls (Nigel, 2026-10-22).
      setSelectedGroup([]);
      setSelectedAwoken(chosen[0]);
      setOrdersWheel({ ids: [chosen[0]], x: clientX, y: clientY });
    } else if (chosen.length > 1) {
      // The company's wheel: ONE wheel for the whole
      // selection — March · Attack · Defend · Follow.
      setSelectedAwoken(null);
      setSelectedGroup(chosen);
      setOrdersWheel({ ids: chosen, x: clientX, y: clientY });
    }
  };
  completeBandRef.current = completeBand;
  // The release is the completion, wherever it lands: the
  // map's own pointer-up consumes the band first when the
  // hand lifts over the map (it clears bandRef); this
  // listener runs the SAME completion when the lift lands on
  // a surface outside the map's handlers — the War-Grounds
  // dock, the hand tray — and a browser-cancelled drag just
  // sets the band down, half-chosen nothing.
  useEffect(() => {
    const up = (e: PointerEvent) => {
      if (bandRef.current?.active) { bandRef.current = null; completeBandRef.current(e.clientX, e.clientY); }
    };
    const cancel = () => {
      if (bandRef.current) { bandRef.current = null; bandRectRef.current = null; setBand(null); }
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => { window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel); };
  }, []);

  // ── THE 3D MOUSE LAW'S DOORS (Nigel, 2026-12-10) ───────
  // The voxel face names raw gestures; every reckoning stays
  // here, the flat face's own. A 3D ground point is spoken
  // into the flat face's measure through screenToAxial's
  // exact inverse, so orderRightClickMarch and fireLineMarch
  // run UNCHANGED — the same crowd, the same fallbacks, the
  // same refusals in plain words, on either face.
  const axialSvgPoint = (a: { q: number; r: number }) => {
    const { px, py } = isoOffset(a.q, a.r, HEX_BASE_SIZE * zoom);
    return { x: 250 + px + pan.x, y: 170 + py + pan.y };
  };
  const completeBand3d = (ids: number[], clientX: number, clientY: number) => {
    bandClosedAt.current = Date.now();
    if (ids.length) setSelectedCompany(null);
    // An empty band changes nothing, exactly as at home.
    if (ids.length === 1) {
      setSelectedGroup([]);
      setSelectedAwoken(ids[0]);
      setOrdersWheel({ ids: [ids[0]], x: clientX, y: clientY });
    } else if (ids.length > 1) {
      setSelectedAwoken(null);
      setSelectedGroup(ids);
      setOrdersWheel({ ids, x: clientX, y: clientY });
    }
  };
  const rightClick3d = (clientX: number, clientY: number, axial: { q: number; r: number }) => {
    // A waiting summon-company target is put down first
    // (Nigel, 2026-12-27): right-click cancels the waiting.
    if (summonCompanyRef.current) { cancelSummonCompany(); return; }
    // The click law whole: a readied working is cancelled
    // first; else the chosen march at once; else the Tender's
    // wheel where the hand rests (client measure in this seat).
    if (!tenderStandRef.current) return;
    if (castMode) { endMapCastRunRef.current(); return; }
    // After another menu (terraform/palette) the default
    // right-click is the zodiac wheel again (Nigel,
    // 2026-12-22): put the menu down and clear its armed
    // state instead of marching a stale selection or
    // swallowing the click whole.
    if (terraformMode || paletteOpen || tenderTerraformArmed) {
      setTerraformMode(false); setPaletteOpen(false); setTenderTerraformArmed(false);
      setTfSelection([]); setTfHeld(null); setOrdersWheel(null); setPendingMarch(null);
      setSelectedAwoken(null); setSelectedGroup([]);
      setTenderRadial({ x: clientX, y: clientY });
      return;
    }
    if (tenderInputBlockedRef.current) return;
    const chosenIds = selectedAwoken !== null ? [selectedAwoken] : selectedGroup;
    if (chosenIds.length > 0 && orderRightClickMarch(chosenIds, axialSvgPoint(axial))) return;
    setTenderRadial({ x: clientX, y: clientY });
  };
  const marchLine3d = (a: { q: number; r: number }, b: { q: number; r: number }) => {
    const ids = pendingMarch?.ids ?? (selectedAwoken !== null ? [selectedAwoken] : selectedGroup);
    if (!ids.length) return;
    setPendingMarch(null);
    void fireLineMarch(ids, axialSvgPoint(a), axialSvgPoint(b));
  };
  const marchFreehand3d = (pts: { q: number; r: number }[]) => {
    const ids = pendingMarch?.ids ?? (selectedAwoken !== null ? [selectedAwoken] : selectedGroup);
    if (!ids.length || pts.length < 2) return;
    setPendingMarch(null);
    setOrdersWheel(null);
    void fireFreehandMarch(ids, pts.map(axialSvgPoint));
  };
  // LEFT CHOOSES, RIGHT ORDERS (Nigel, 2026-12-26,
  // superseding the 2026-12-16 march-default): the left
  // hand selects and reselects, left-click on the map
  // deselects any selected company, and orders are given
  // with the right hand — right-click, or right-drag a
  // line for them to stand along. The armed March from
  // the orders wheel keeps its tap, as every armed order
  // keeps its tap; a plain left tap never marches anyone.
  const marchDefaultIds: number[] | null = null;

  // ── THE TERRAIN CURTAIN (Nigel, 2026-12-05) ─────────────
  // "create a loading screen for awokin that shows my little
  // meteor animation traveling across a loading bar as the
  // terrain loads behind. this will give the map time to load
  // the heavier screen without the player seeing it"
  // The curtain stands over the homeland's entry while the
  // land truly loads behind it, and the meteor's crossing is
  // paced by the load itself — three real steps, no timer
  // theatre:
  //   · the world's data has landed — the first snapshot
  //     applied whole through the one door (territoryLoaded);
  //   · the land's faces stand ready — on the flat face, the
  //     mix layer textures arrived (primed by the curtain
  //     itself, so the wait is the textures' own) and the
  //     stage-art read has settled (the map renders whole on
  //     bundled art either way; the read settling is the
  //     honest end of that road); in the 3D seat, the voxel
  //     land itself reports standing (its build queue drained
  //     and a frame rendered) — the seat's own readiness, per
  //     the stall of 2026-12-06, and a watchdog on the covered
  //     view's standing guards both faces (below);
  //   · the first full frame of the map has painted — two
  //     animation frames after both steps above, so what the
  //     curtain lifts onto is the finished map, not its bones.
  // Each step moves the meteor its honest share (½, 3/10, ⅕),
  // in whatever order the steps land. Rooms keep their own
  // entry in this pass — the curtain is the homeland's — and
  // once it has lifted in a session it never stands again
  // (terrainCurtainServed, above). Nothing about the map's
  // behaviour changes behind or after it: it is a curtain,
  // not a door.
  // Amended at his word the same day: "dont show anything
  // but the loading bar and the awokin title on the loading
  // screen" — the curtain now covers the WHOLE screen: it is
  // portalled to the document body and seated above every
  // layer the app itself uses, so no piece of the frame —
  // top bar, bag, music pill, whispers — shows through or
  // takes a tap while the land loads. Over the void stand
  // only two things: the Awokin title, in the game's own
  // treatment (FrontTitle — the title face's own lettering,
  // mounted verbatim), and the bar with his meteor crossing
  // it, the title above the bar as the composed pair.
  const [curtainOn] = useState(() => !roomSeats && !terrainCurtainServed);
  const curtainStartRef = useRef(Date.now());
  const [layersReady, setLayersReady] = useState(() => mixLayersReady());
  useEffect(() => {
    if (!curtainOn) return;
    primeMixLayers();
    if (mixLayersReady()) { setLayersReady(true); return; }
    return onMixLayersReady(() => setLayersReady(true));
  }, [curtainOn]);
  // THE SEAT'S OWN READINESS (the stall of 2026-12-06): in
  // the 3D seat the curtain was paced by the flat face's
  // faces — the mix-layer priming and the stage-art read —
  // which the voxel land neither needs nor waits for. Worse,
  // the priming's load callbacks queue on the same main
  // thread the voxel build saturates, so the curtain waited
  // minutes on a step whose completion was hostage to the
  // very load it covered (Nigel, on a desktop PC: the bar
  // stood at halfway long past any honest load, then landed
  // all at once). The seat's curtain is therefore paced by
  // the seat's own load: the voxel land standing, reported
  // by the land itself (onLandStanding). No signal from the
  // flat face's art pipeline gates the seat's curtain.
  const [seatLandReady, setSeatLandReady] = useState(false);
  // THE WATCHDOG (both faces): the curtain must never hang
  // forever on a missing progress signal. The signals keep
  // their honest chance first — the faces step is given a
  // generous bound past the world data's landing (twenty
  // seconds, far beyond any honest arrival of bundled art
  // or a settled read, far below the minutes the stall of
  // 2026-12-06 lasted). Past that bound, if the frame step
  // still has not landed, the watchdog judges by the covered
  // view itself: if the view is STANDING (the seat: its
  // canvas up, its census reporting the whole land with the
  // build queue drained; the flat face: its own world-frame
  // census carrying the land's tiles), the land is up
  // whatever the signals say,
  // and the faces step is counted landed so the ordinary
  // lift path runs. It can never lift onto an unbuilt land:
  // the standing is the requirement, the bound only decides
  // when the signals have had their chance.
  const [viewStands, setViewStands] = useState(false);
  const territoryLoadedAtRef = useRef(0);
  useEffect(() => {
    if (territoryLoaded && !territoryLoadedAtRef.current) territoryLoadedAtRef.current = Date.now();
  }, [territoryLoaded]);
  useEffect(() => {
    if (!curtainOn || !territoryLoaded || viewStands) return;
    const check = () => {
      if (Date.now() - territoryLoadedAtRef.current < CURTAIN_WATCHDOG_MS) return;
      if (face3d) {
        const w = window as unknown as { __v08Stats?: { tiles?: number; queued?: number; chunks?: number } };
        const s = w.__v08Stats;
        // NOT queued === 0: living change re-queues rebuilds
        // forever, so that gate never opened on a busy land
        // and the curtain ate every click (Nigel, 2026-12-17).
        // Canvas up + tiles in census + chunks built = standing.
        if (document.querySelector(".voxel-land-3d canvas") && s && (s.tiles ?? 0) > 0 && (s.chunks ?? 0) > 0) setViewStands(true);
      } else {
        // The flat face's own census: the world frame the
        // view itself writes on every snapshot it applies —
        // the counts the map is painting from. Tiles in the
        // census = the land is up and painting.
        const w = window as unknown as { __awokenWorldFrame?: { tiles?: number } };
        if (document.querySelector(".territory-view") && (w.__awokenWorldFrame?.tiles ?? 0) > 0) setViewStands(true);
      }
    };
    check();
    const iv = setInterval(check, 1000);
    return () => clearInterval(iv);
  }, [curtainOn, territoryLoaded, viewStands, face3d]);
  // A brand-new Tender's land is empty until the first seed
  // is claimed — no tiles, nothing for the voxel land to
  // build, so its standing signal can never fire. Since
  // 2026-12-26 every Tender enters the 3D terrain from the
  // beginning, empty land included: loaded-and-empty IS
  // ready, or the curtain hangs over a first-day Tender
  // forever.
  const facesReady = viewStands || (face3d ? seatLandReady || (territoryLoaded && tiles.length === 0) : layersReady && !terrainArtPending);
  const [firstFramePainted, setFirstFramePainted] = useState(false);
  useEffect(() => {
    if (!curtainOn || firstFramePainted || !territoryLoaded || !facesReady) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setFirstFramePainted(true));
    });
    return () => { cancelAnimationFrame(raf1); if (raf2) cancelAnimationFrame(raf2); };
  }, [curtainOn, firstFramePainted, territoryLoaded, facesReady]);
  const curtainProgress = (territoryLoaded ? 0.5 : 0) + (facesReady ? 0.3 : 0) + (firstFramePainted ? 0.2 : 0);
  const [curtainLifted, setCurtainLifted] = useState(false);
  const [curtainGone, setCurtainGone] = useState(false);
  useEffect(() => {
    if (!curtainOn || !firstFramePainted || curtainLifted) return;
    const wait = Math.max(0, TERRAIN_CURTAIN_MIN_MS - (Date.now() - curtainStartRef.current));
    const lift = setTimeout(() => {
      terrainCurtainServed = true;
      setCurtainLifted(true);
    }, wait);
    return () => clearTimeout(lift);
  }, [curtainOn, firstFramePainted, curtainLifted]);
  useEffect(() => {
    if (!curtainLifted) return;
    const t = setTimeout(() => setCurtainGone(true), 550);
    return () => clearTimeout(t);
  }, [curtainLifted]);

  return (
    <div className="territory-view">
      {/* ACORN'S LINE, SEATED (the tutorial redo, 2026-10-23):
          the homeland's speaking lesson — one at a time from
          the queue, dismissible, gating nothing. */}
      <HomelandWhisper homeland={homeland} />
      {territoryLoaded && firstSeedEv && firstSeedEv.state !== "done" && (() => {
        // The First Seed's hold (Nigel via Wake, 2026-10-17): the
        // event surface that replaced the old "Face the Unraveler"
        // first claim. The court stays in hand, as everywhere —
        // housed Awoken and the champion are never offered. Every
        // number here is the server's own ledger, read fresh. When
        // the hold is DONE the panel leaves entirely (Nigel,
        // 2026-10-20: "it never disappeared afterwords") — the
        // server keeps the record readable; the face stops
        // mounting it.
        const ev = firstSeedEv;
        const placedIds = new Set(placements.map(p => p.awakenedId));
        const standing = ev.defenders
          .map(d => { const a = tenderItems.find(x => x.id === d.awakenedId); return a ? { ...a, hp: d.hp, maxHp: d.maxHp } : null; })
          .filter(Boolean) as (Awakened & { hp: number; maxHp: number })[];
        const eligible = tenderItems.filter(a => !isCourt(a) && !placedIds.has(a.id));
        const room = Math.max(0, 4 - standing.length);
        const toggleSeedTeam = (id: number) => setSeedTeam(prev =>
          prev.includes(id) ? prev.filter(x => x !== id) : prev.length >= room ? prev : [...prev, id]);
        const waveInSec = ev.state === "holding" && ev.nextWaveAt
          ? Math.max(0, Math.round((ev.nextWaveAt - Date.now()) / 1000)) : null;
        // THE SEED'S LESSON (the tutorial redo, 2026-10-23):
        // the hold's first touch (any touch of this section)
        // teaches the seed's GROUND TRUTH only — the claim at
        // twenty, the seed as rebuilding heart. The seed's
        // BATTLE lesson is deliberately NOT taught here: the
        // hold's battle shape was settled by Nigel's word
        // (2026-10-24: the risings ride the engine — the
        // panel's words now say "risings", as his ruling
        // names them), and this panel's own standing words
        // about that shape are the hold's, not a lesson's.
        return (
          <section className="first-claim first-seed" aria-live="polite" onClick={() => homeland.touch("seed")}>
            <p className="eyebrow">The Last Bastion · The First Seed</p>
            <h2>A starseed lies in the cursed heart of your land.</h2>
            {ev.state === "holding" ? (
              <>
                <p>The hold is underway. <strong>{ev.wavesCleared} rising{ev.wavesCleared === 1 ? "" : "s"} beaten</strong> · the seed stands a <strong>{({ starseed: "Starseed", sapling: "Sapling of Light", beacon: "Beacon", bastion: "Bastion" } as Record<string, string>)[ev.seedStage] ?? "Starseed"}</strong>, fed <strong>{ev.fedEnergy}{ev.nextStageAt != null ? ` of ${ev.nextStageAt}` : ""}</strong>{ev.banked ? " · banked" : ""}.{waveInSec !== null ? <> Rising {ev.nextWave} comes in <strong>{waveInSec}s</strong> — Fray ride with it.</> : ""}</p>
                <p>The seed grows by FEEDING, never by the risings: while you stand on its own hex, it drinks from your purse. The risings are only the defence that comes while it feeds. Casting never closes: send more of your hand to the seed's hex whenever you can pay their way.</p>
              </>
            ) : ev.banked ? (
              <p>The seed is <strong>banked</strong> — the ground is yours and the company stands on it. The seed grows by FEEDING now: stand on its hex yourself and it drinks from your purse, rising through its stages. <strong>Feed it to level 3 — a full lighthouse at 30 fed — and it lays up a shining point of attunement, yours to gather.</strong></p>
            ) : (
              <>
                <p>Send your Awokin onto the seed's hex, then begin the hold. Risings of Fray will come, one upon the next — <strong>clear three risings and the seed banks</strong>: the ground purifies under the company, and your energy pool fills to its cap. Fail before then and nothing is lost — the seed waits, and you may try again whenever you like.</p>
                <p>The seed grows by FEEDING, never by the risings: while you stand on its own hex, it drinks from your purse, and the risings are the defence that comes while it feeds. <strong>Feed it to level 3 — a full lighthouse at 30 fed — and it lays up a shining point of attunement, yours to gather.</strong></p>
              </>
            )}
            {initialPatrolIds && initialPatrolIds.length > 0 && standing.length === 0 && seedTeam.length > 0 && ev.state !== "done" && (
              <p className="patrol-arrived">🚶 Your patrol from the spark is named below — the first three you woke, ready to be sent to the seed.</p>
            )}
            {standing.length > 0 && (
              <p className="quiet">Holding the seed: {standing.map(a => `${a.name} (${a.hp}/${a.maxHp})`).join(" · ")}</p>
            )}
            {ev.state !== "done" && (
              eligible.length === 0 && standing.length === 0 ? (
                <p className="quiet">Your deck is empty — wake Awokin at the spark first, then return to claim your ground.</p>
              ) : (
                <>
                  {eligible.length > 0 && (
                    <div className="first-claim-team">
                      {eligible.map(a => (
                        <button key={a.id} type="button" className={`first-claim-card ${seedTeam.includes(a.id) ? "in-pool" : ""}`} onClick={() => toggleSeedTeam(a.id)} aria-pressed={seedTeam.includes(a.id)}>
                          <img src={a.image_url} alt={a.name} />
                          <div className="first-claim-card-name">{a.name}</div>
                          <div className="quiet">{a.power}⚔ {a.toughness}🛡</div>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="first-claim-actions">
                    <button type="button" className="abtn" disabled={seedTeam.length === 0 || seedBusy} onClick={() => void handleDeployFirstSeed()}>
                      {seedBusy ? "Sending…" : `Send to the seed${seedTeam.length ? ` (${seedTeam.length})` : ""}`}
                    </button>
                    {ev.state === "waiting" && (
                      <button type="button" className="abtn" disabled={standing.length === 0 || seedBusy} onClick={() => void handleStartFirstSeedHold()}>
                        Begin the Hold
                      </button>
                    )}
                    {ev.state === "holding" && (
                      <button type="button" className="abtn" disabled={seedBusy} onClick={() => void handleEndFirstSeedRun()}>
                        End the Run
                      </button>
                    )}
                  </div>
                  {ev.state === "waiting" && standing.length === 0 && (
                    <p className="quiet">No defender stands on the seed's hex yet — name a company above and send them.</p>
                  )}
                  {seedError && <p className="notice error" role="status">{seedError}</p>}
                </>
              )
            )}
          </section>
        );
      })()}
      {showChampionTab && (
        <>
        <div id="hall-panel-anchor">
          <button className="aspect-close" onClick={() => setShowChampionTab(false)} title="Close">✕</button>
          <HallPanel tenderItems={tenderItems} onUpdate={onUpdate} onChampionChange={() => { api.getLegends().then(setLegends).catch(() => {}); }} />
        </div>
        <div className="champion-tab">
          <div className="celestial-title">Champion & Field</div>
          {legends.champion ? (
            <div className="champion-tab-card">
              <img src={legends.champion.image_url} alt={legends.champion.name} />
              <div className="champion-name">⭐ {legends.champion.name}</div>
              <div className="champion-stats">
                {legends.champion.power}⚔ {legends.champion.toughness}🛡 · Lv {legends.champion.level ?? 0}
              </div>
              <button
                className="abtn small"
                onClick={() => {
                  setShowChampionTab(false);
                  if (legends.champion) setApplyingToTarget(legends.champion.id);
                  setShowAspects(true);
                }}
                title="Apply an aspect to your champion"
              >
                Add Aspect
              </button>
              <button
                className="abtn small"
                onClick={() => {
                  setShowChampionTab(false);
                  setShowChampionPicker(true);
                }}
              >
                Change
              </button>
            </div>
          ) : (
            <div>
              <p className="quiet">No champion chosen yet.</p>
              <button className="abtn small" onClick={() => { setShowChampionTab(false); setShowChampionPicker(true); }}>
                Choose Champion
              </button>
            </div>
          )}
          <div className="celestial-title" style={{ marginTop: 12, fontSize: 14 }}>📜 Hall of Legends</div>
          <div className="champion-field-list" style={{ maxHeight: 120 }}>
            {legends.legends.length === 0 ? (
              <p className="quiet">No legends yet. Battle on.</p>
            ) : (
              legends.legends.map(l => (
                <div key={l.id} className="legend-entry">
                  <span className="legend-name">{l.awokenName}</span>
                  <span className="legend-deed">{deedLabel(l.deed)} ×{l.count}</span>
                </div>
              ))
            )}
          </div>
          <div className="celestial-title" style={{ marginTop: 12, fontSize: 14 }}>Field Awokin</div>
          <div className="champion-field-list">
            {tenderItems.filter(a => placedIds.has(a.id)).map(a => (
              <div key={a.id} className="champion-field-item">
                <img src={a.image_url} alt={a.name} />
                <div className="champion-field-info">
                  <div>{a.name}</div>
                  <div className="quiet">{a.power}⚔ {a.toughness}🛡</div>
                </div>
                <button
                  className="abtn small"
                  onClick={() => {
                    setShowChampionTab(false);
                    setApplyingToTarget(a.id);
                    setShowAspects(true);
                  }}
                >
                  Aspect
                </button>
              </div>
            ))}
            {tenderItems.filter(a => placedIds.has(a.id)).length === 0 && (
              <p className="quiet">No Awokin on the field.</p>
            )}
          </div>
        </div>
        </>
      )}
      <AspectAttunement onOpenZodiac={onOpenZodiac} visible={showAspects} onClose={() => { setShowAspects(false); setApplyingToTarget(null); }} tenderItems={tenderItems} placedIds={placedIds} onUpdate={onUpdate} targetAwokenId={applyingToTarget} onDeepenAspect={async (wornAspect: any) => {
        if (!applyingToTarget) return;
        try {
          const awoken = tenderItems.find(x => x.id === applyingToTarget);
          const oldP = awoken?.power ?? 0, oldT = awoken?.toughness ?? 0;
          const result: any = await api.call("deepenAspect", { awakenedId: applyingToTarget, targetAspectKey: wornAspect.key });
          refreshAspects();
          await onUpdate();
          setShowAspects(false);
          setCelebration({
            awoken: awoken,
            aspect: { name: result.targetName || wornAspect.name, imageUrl: result.imageUrl || wornAspect.imageUrl },
            element: result.element,
            newLevel: result.newLevel,
            oldPower: oldP, oldToughness: oldT,
            newPower: oldP + 1, newToughness: oldT + 1,
          });
        } catch (err) {
          alert(err instanceof Error ? err.message : "Failed to deepen");
        }
        setApplyingToTarget(null);
      }} onApplyAspect={async (aspect) => {
        setShowAspects(false);
        if (applyingToTarget) {
          try {
            const awoken = tenderItems.find(x => x.id === applyingToTarget);
            const oldP = awoken?.power ?? 0, oldT = awoken?.toughness ?? 0;
            const result: any = await api.call("applyAspect", { awakenedId: applyingToTarget, inventoryAspectId: aspect.id });
            refreshAspects();
            await onUpdate();
            setCelebration({
              awoken: awoken,
              aspect: result.upgraded ? { name: result.targetName, imageUrl: result.imageUrl } : aspect,
              element: result.element,
              newLevel: result.newLevel,
              oldPower: oldP, oldToughness: oldT,
              newPower: oldP + 1, newToughness: oldT + 1,
            });
          } catch (err) {
            alert(err instanceof Error ? err.message : "Failed to apply");
          }
          setApplyingToTarget(null);
        } else {
          setApplyingAspect(aspect);
        }
      }} />
      {celebration && (
        <AspectCelebration
          awoken={celebration.awoken}
          aspect={celebration.aspect}
          element={celebration.element}
          newLevel={celebration.newLevel}
          oldPower={celebration.oldPower}
          oldToughness={celebration.oldToughness}
          newPower={celebration.newPower}
          newToughness={celebration.newToughness}
          onDone={() => setCelebration(null)}
        />
      )}
      {applyingAspect && (
        <div className="applying-aspect-banner" onClick={() => setApplyingAspect(null)}>
          Tap an Awokin to apply {applyingAspect.name} — tap here to cancel
        </div>
      )}
      {potionFor && (
        <div className="applying-aspect-banner" onClick={() => setPotionFor(null)}>
          Tap a tile — or the Awokin it should mend — to pour the {potionFor.name} — tap here to cancel
        </div>
      )}
      <button
        className="champion-fab"
        onClick={() => setShowChampionTab(!showChampionTab)}
        title="Champion"
      >
        <svg viewBox="0 0 32 32"><path d="M16 4 C17.2 11 21 14.8 28 16 C21 17.2 17.2 21 16 28 C14.8 21 11 17.2 4 16 C11 14.8 14.8 11 16 4 Z"/><circle cx="16" cy="16" r="1.7"/></svg>
      </button>
      {onToggleDeck && (
        <button
          className={`aspect-fab deck-fab${deckOpen ? " active" : ""}`}
          onClick={onToggleDeck}
          title="My Deck — your awakened collection"
          aria-label="My Deck — your awakened collection"
        >
          <svg viewBox="0 0 32 32"><path d="M6 8.5 C9.5 7 13 7 16 9 C19 7 22.5 7 26 8.5 V23 C22.5 21.5 19 21.5 16 23.5 C13 21.5 9.5 21.5 6 23 Z"/><path d="M16 9 V23.5"/><path d="M9 12 C11 11.3 13 11.3 14.5 12.1"/><path d="M17.5 12.1 C19 11.3 21 11.3 23 12"/></svg>
        </button>
      )}
      {onOpenZodiac && (
        <button
          className={`aspect-fab tree-fab${homeland.active?.key === "party" ? " lesson-point" : ""}`}
          onClick={onOpenZodiac}
          title="The Skill Zodiac — the tree of skills"
          aria-label="The Skill Zodiac"
        >
          <svg viewBox="0 0 32 32"><path d="M16 27 V14"/><path d="M16 14 C13 11 10 10 7 10"/><path d="M16 12 C19 9 22 8 25 8"/><path d="M16 19 C13.5 17 11 16.5 8.5 16.5"/><path d="M16 18 C18.5 16 21 15.5 23.5 15.5"/><path d="M16 27 C14 25.5 12 25 10 25"/><path d="M16 27 C18 25.5 20 25 22 25"/><circle cx="16" cy="5.5" r="1.6"/></svg>
        </button>
      )}
      <button
        className="aspect-fab"
        onClick={() => setShowAspects(!showAspects)}
        title="Aspect Attunement"
      >
        <svg viewBox="0 0 32 32"><path d="M16 3.5 C16 3.5 10 10.2 10 16.3 C10 22.3 13.4 25.8 16 27.3 C18.6 25.8 22 22.3 22 16.3 C22 10.2 16 3.5 16 3.5 Z"/><path d="M16 9.5 C13.8 13.2 13.8 18.4 16 23"/></svg>
      </button>
      {/* Left panel: Champion + Hall of Legends (collapsable) */}

      {showChampionPicker && (
        <div className="champion-picker-overlay" onClick={() => setShowChampionPicker(false)}>
          <div className="champion-picker" onClick={e => e.stopPropagation()}>
            <h3>Choose your champion</h3>
            <p className="quiet">Any of your Awokin can bear the title, wherever they stand. The champion's pieces pass into confluence victory births. The Hall is where champions are trained — fed and leveled.</p>
            <div className="champion-grid">
              {tenderItems.map(a => (
                <button key={a.id} className="champion-option"
                  onClick={async () => {
                    try {
                      await api.setChampion({ awakenedId: a.id });
                      const updated = await api.getLegends();
                      setLegends(updated);
                      setShowChampionPicker(false);
                    } catch (e: any) { alert(e.message); }
                  }}>
                  <img src={a.image_url} alt={a.name} />
                  <div>{a.name}</div>
                  <div className="champion-option-stats">{a.power}/{a.toughness} · Lv {a.level ?? 0}</div>
                </button>
              ))}
            </div>
            <button className="abtn small" onClick={() => setShowChampionPicker(false)}>Close</button>
          </div>
        </div>
      )}
      {returnReport && (
        <div className="return-report-overlay" onClick={() => setReturnReport(null)}>
          <div className="return-report" onClick={e => e.stopPropagation()}>
            <div className="return-report-label">Upon your return, an Awokin speaks:</div>
            <div className="return-report-text">"{returnReport.text}"</div>
            <button className="abtn small" onClick={() => setReturnReport(null)}>Tend on</button>
          </div>
        </div>
      )}
      {ceremonyOpen && (
        // THE CEREMONY (the growth cycle, 2026-10-25): the short
        // story of the first seed, served once at the claim's own
        // seat — the Tender named, the seed fallen, the hold not
        // yet done. It introduces the lighthouse by story, as
        // designed (2026-10-24 19:14): the original beacon
        // becomes the lighthouse, and its mechanics ride its
        // tale. THE WORDS ARE DRAFT — written in the game's
        // voice for Nigel's ear, flagged in the build report
        // for his strike or blessing; they are not ratified law.
        <div className="return-report-overlay" onClick={closeCeremony}>
          <div className="return-report ceremony-card" onClick={e => e.stopPropagation()}>
            <div className="return-report-label">The First Seed — where the light fell</div>
            <div className="ceremony-text">
              <p>The star fell before there were names for falling, and it fell on your ground.</p>
              <p>The Awokin are the only beings in all the world who can take a fallen starseed's light into their hands and raise it — seed to sapling, sapling to shining beacon. No other creature can. The dark can only smother what it cannot hold.</p>
              <p>That first beacon is yours. Fed from your own purse and guarded by your own company, it becomes your lighthouse: win ground and the victories bank its minutes; light it by hand, and while it burns the curse cannot breed in its light and the waves stand at their weakest.</p>
              <p>Everything else in the Last Bastion is built around a light you raised yourself.</p>
            </div>
            <button className="abtn small" onClick={closeCeremony}>Tend on</button>
          </div>
        </div>
      )}
      {/* THE SKY SAYS WHAT THE WEATHER MEANS, IN WORDS (parity
          row N26, Nigel, 2026-10-28): the mood's description —
          the same served record (mood.description) the Table's
          sky reads inline — stands on the face of this pill,
          exactly as the Table renders it. It stood only in a
          title tooltip before; touch players never see a
          tooltip, so the tooltip-only reading is struck. */}
      {mood && (
        <div className="world-mood">
          🌙 {mood.mood.charAt(0).toUpperCase() + mood.mood.slice(1)}{mood.description ? ` — ${mood.description}` : ""}
        </div>
      )}
      {/* THE BAG (the loot table fix, Nigel, ruled
          2026-10-25 18:06–18:09): his Backpack stands on
          the right side of the map — the Pack's door. Its
          badge counts what waits unclaimed. Behind it:
          the Pack (the felled dark's leavings, claimed by
          a click) and her inventory beneath, with the
          shard forge at its foot — twenty shards into one
          point of attunement, of the element she chooses. */}
      <button className="bag-btn" onClick={() => { setBagOpen(o => !o); pingRoadNav("pack", roadQueryClient); }} title="The Pack — what the felled dark leaves behind" aria-label="The Pack">
        <img src={BACKPACK_FACE} alt="" />
        {loot.length > 0 && <span className="bag-badge">{loot.length}</span>}
      </button>
      {bagOpen && (
      <div className="pack-panel loot-panel">
        <div className="pack-head">🎒 The Pack
          <button className="loot-x" onClick={() => setBagOpen(false)} aria-label="Close the Pack">✕</button>
        </div>
        {/* THE ROOM'S PACK (2026-10-28): in a room this pile is
            the LAND's, shared by every seat, and its dealing
            law is spoken at its head. At home there is no line:
            the solo face stands exactly as it always has. */}
        {roomPack && (
          <div className="pack-mode-line">
            {roomPack.mode === "manual" && "Dealt by hand — take what you choose, give what you choose."}
            {roomPack.mode === "roundrobin" && "Round robin — what falls is dealt in turn around the seats; what rests here may be taken."}
            {roomPack.mode === "dealer" && (roomPack.isHost
              ? "Dealer's choice — you deal this Pack: take from it, or deal a measure to a seat."
              : "Dealer's choice — the host deals this Pack. You may still give to it.")}
          </div>
        )}
        {loot.length === 0 ? (
          <div className="pack-empty">Nothing waits — fell the dark, and what it leaves gathers here.</div>
        ) : (
          loot.map((e) => {
            const canTake = !roomPack || roomPack.mode !== "dealer" || roomPack.isHost;
            const canSplit = e.kind === "attunement" ? e.qty > 0.1 : e.qty > 1;
            const takeRaw = (packTakeAmt[e.id] ?? "").trim();
            const takeAmount = takeRaw === "" ? undefined : Number(takeRaw);
            return (
            <div key={e.id} className="loot-row">
              <img className="loot-face" src={faceForDrop(e)} alt="" style={{ width: dropSize(e), height: dropSize(e), filter: filterForDrop(e) }} />
              <span className="loot-name">{e.name}</span>
              <span className="pack-qty">{e.kind === "attunement" ? Math.round(e.qty * 10) / 10 : `×${e.qty}`}</span>
              {!canTake ? (
                <span className="quiet small">Waits for the host</span>
              ) : (
                <>
                  {canSplit && (
                    <input
                      className="pack-amt"
                      type="number"
                      min={e.kind === "attunement" ? 0.1 : 1}
                      max={e.qty}
                      step={e.kind === "attunement" ? 0.1 : 1}
                      placeholder={String(e.kind === "attunement" ? Math.round(e.qty * 10) / 10 : e.qty)}
                      value={packTakeAmt[e.id] ?? ""}
                      onChange={(ev) => setPackTakeAmt(m => ({ ...m, [e.id]: ev.target.value }))}
                      aria-label={`How much of the ${e.name} to take`}
                    />
                  )}
                  <button
                    className="abtn small"
                    onClick={async () => {
                      try {
                        const r = await api.claimPackDrop({ entryId: e.id, amount: takeAmount });
                        setLoot(r.loot);
                        setPack(r.pack);
                        setPackTakeAmt(m => { const n = { ...m }; delete n[e.id]; return n; });
                        showHexNotice(r.line);
                      } catch (err) {
                        showHexNotice(refusalText(err, "The Pack would not yield it."));
                      }
                    }}
                  >
                    Claim
                  </button>
                  {roomPack?.mode === "dealer" && roomPack.isHost && roomPack.seats.length > 0 && (
                    <>
                      <select
                        className="pack-seat-pick"
                        value={packAssignTo[e.id] ?? roomPack.seats[0].tenderId}
                        onChange={(ev) => setPackAssignTo(m => ({ ...m, [e.id]: Number(ev.target.value) }))}
                        aria-label="Deal to which seat"
                      >
                        {roomPack.seats.map(s => (
                          <option key={s.tenderId} value={s.tenderId}>{s.name}</option>
                        ))}
                      </select>
                      <button
                        className="abtn small"
                        onClick={async () => {
                          try {
                            const r = await api.assignPackDrop({
                              entryId: e.id,
                              amount: takeAmount,
                              targetTenderId: packAssignTo[e.id] ?? roomPack.seats[0].tenderId,
                            });
                            setLoot(r.loot);
                            setPack(r.pack);
                            setPackTakeAmt(m => { const n = { ...m }; delete n[e.id]; return n; });
                            showHexNotice(r.line);
                          } catch (err) {
                            showHexNotice(refusalText(err, "The dealing would not land."));
                          }
                        }}
                      >
                        Deal
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
            );
          })
        )}
        <div className="loot-carried-head">Your inventory</div>
        {pack.stacks.length === 0 ? (
          <div className="pack-empty">Empty — claim the Pack's gatherings, and they rest here.</div>
        ) : (
          pack.stacks.map((s) => (
            <div key={s.key} className="pack-row">
              <img className="loot-face small" src={faceForDrop({ kind: "item", itemKey: s.key, qty: s.qty })} alt="" />
              <span>{s.name}</span>
              <span className="pack-qty">×{s.qty}</span>
              {s.kind === "potion" && (
                <button
                  className="abtn small"
                  onClick={async () => {
                    const fam = s.key.split(":")[1];
                    if (fam === "vigor" || fam === "veil") {
                      // These two land on the drinker — no mark to tap.
                      try {
                        const r = await api.usePotion({ itemKey: s.key });
                        setPack(r.pack);
                        await refreshTerritory();
                        showHexNotice(`The ${s.name} is drunk.`);
                      } catch (err) {
                        showHexNotice(refusalText(err, "The draught would not pour."));
                      }
                    } else {
                      setPotionFor({ itemKey: s.key, name: s.name });
                      setBagOpen(false);
                      showHexNotice(`Tap the mark for the ${s.name} — a tile, or the Awokin it should mend.`);
                    }
                  }}
                >
                  Use
                </button>
              )}
              {roomPack && (
                <>
                  <input
                    className="pack-amt"
                    type="number"
                    min={1}
                    max={s.qty}
                    step={1}
                    placeholder={String(s.qty)}
                    value={packGiveAmt[s.key] ?? ""}
                    onChange={(ev) => setPackGiveAmt(m => ({ ...m, [s.key]: ev.target.value }))}
                    aria-label={`How much of the ${s.name} to give to the Pack`}
                  />
                  <button
                    className="abtn small"
                    onClick={async () => {
                      try {
                        const raw = (packGiveAmt[s.key] ?? "").trim();
                        const r = await api.givePackDrop({ itemKey: s.key, amount: raw === "" ? s.qty : Number(raw) });
                        setLoot(r.loot);
                        setPack(r.pack);
                        setPackGiveAmt(m => { const n = { ...m }; delete n[s.key]; return n; });
                        showHexNotice(r.line);
                      } catch (err) {
                        showHexNotice(refusalText(err, "The Pack would not take it."));
                      }
                    }}
                  >
                    Give to the Pack
                  </button>
                </>
              )}
            </div>
          ))
        )}
        {/* BREWING (Dark Builds, Build 2 — Alchemy): the eight
            families at the strengths the bag's reagents can
            afford, brewed from the bag wherever the tender
            stands. One tap brews. Plain names and strength
            words only — what a brewing wants is spoken on the
            button's title, never as a paragraph on the face. */}
        {alchemy.families.length > 0 && (
          <div className="brew-section">
            <div className="loot-carried-head">Brewing — from the bag</div>
            {alchemy.families.map((fam) => (
              <div key={fam.key} className="brew-row">
                <span className="brew-name">{fam.name}</span>
                <span className="brew-btns">
                  {fam.strengths.map((str) => (
                    <button
                      key={str.key}
                      className="abtn small"
                      disabled={!str.canBrew}
                      title={str.lines.map(l => `${l.name} ×${l.qty} — the bag holds ${l.have}`).join(" · ")}
                      onClick={async () => {
                        try {
                          const r = await api.brewPotion({ family: fam.key, strength: str.key });
                          setPack(r.pack);
                          setAlchemy(r.alchemy);
                          showHexNotice(`Brewed — a ${str.word} ${fam.name} rests in the bag.`);
                        } catch (err) {
                          showHexNotice(refusalText(err, "The brewing would not take."));
                        }
                      }}
                    >
                      {str.word}
                    </button>
                  ))}
                </span>
              </div>
            ))}
          </div>
        )}
        {pack.shardCount >= 20 && (
          <div className="pack-forge">
            <div className="pack-forge-label">Turn 20 shards into a point of:</div>
            <div className="pack-forge-btns">
              {(["root", "tide", "sky", "stone", "fire"] as const).map((el) => (
                <button
                  key={el}
                  className="abtn small pack-el"
                  onClick={async () => {
                    try {
                      const r = await api.convertRuneShards({ element: el });
                      setPack(r.pack);
                      showHexNotice(`The shards turn in your hands — a point of ${el} attunement is yours.`);
                    } catch (e) {
                      showHexNotice(refusalText(e, "The shards would not turn."));
                    }
                  }}
                >
                  {el}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      )}
      {showFriends && <Friends onClose={() => setShowFriends(false)} hand={hand} />}
      {!legends.champion && (
        <button className="champion-fab" onClick={() => setShowChampionPicker(true)} title="Choose your champion">
          <svg viewBox="0 0 32 32"><path d="M16 4 C17.2 11 21 14.8 28 16 C21 17.2 17.2 21 16 28 C14.8 21 11 17.2 4 16 C11 14.8 14.8 11 16 4 Z"/><circle cx="16" cy="16" r="1.7"/></svg>
        </button>
      )}
      <button className="friends-btn" onClick={() => setShowFriends(true)} title="Friends">
        🤝
      </button>
      {wave && (
        <div className="wave-panel">
          <div className="wave-comp">
            {wave.frayCount} Fray{wave.unravelers > 0 && ` + ${wave.unravelers} Unraveler${wave.unravelers > 1 ? "s" : ""}`}
            {" "}· Power {wave.totalPower}
          </div>

        </div>
      )}

      {/* The centre-screen attune card stood here until      </div>

      {/* The centre-screen attune card stood here until
          2026-10-21 — retired by the Attune Ability law
          (Nigel: Attune is an ABILITY on the wheel, and the
          card rode centre-board under the movement
          tutorial): the wheel's Ability → Attune branch is
          the only door now, its taps naming their tile, its
          reach the hex and its ring. The ground's own
          reckoning — its element, its bank, its tray — is
          still drawn on the map itself, where it always was. */}

      <div className="territory-map"
        ref={territoryMapRef}
        tabIndex={-1}
        style={{ outline: "none" }}
        onPointerDown={(e) => {
          // Any hand on the map takes the keyboard with it
          // (2026-12-15): WASD answers from that moment.
          if (!(e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable]")) {
            territoryMapRef.current?.focus({ preventScroll: true });
          }
          castPressAtRef.current = Date.now();
          // Modality follows the actual input (#13 refined): a touch
          // raises mist + confirm; a mouse glows on hover and commits
          // on click. Pens count as touch — they tap like fingers.
          setTouchMode(e.pointerType !== "mouse");
          if (e.pointerType === "mouse") {
            // THE BUTTON LAW (Nigel, 2026-10-23): on a mouse the
            // buttons divide the drags — the LEFT hand chooses
            // (the band), the MIDDLE hand moves the screen, and
            // the RIGHT hand only ever clicks (the wheel, casts,
            // orders; the svg's own handlers keep its measure).
            // No tab gates the split: the War-Grounds' open state
            // no longer chooses what a mouse drag does.
            if (e.button === 2) return;
            if (e.button === 1) {
              e.preventDefault(); // a middle press must not wake the browser's autoscroll
              panDragRef.current = { cx: e.clientX, cy: e.clientY, panX: pan.x, panY: pan.y, moved: false };
              return;
            }
            const p = svgPoint(e.clientX, e.clientY);
            // MARCH DEFAULT (Nigel, 2026-12-16): with a
            // company chosen, the left press on open ground
            // begins the freehand march line; a press on an
            // Awokin (or with Shift/Ctrl) still chooses.
            if (p && marchDefaultIds && !e.shiftKey && !e.ctrlKey && !e.metaKey && !pressBeginsOnAwoken(p)) {
              linePathRef.current = { pts: [p], cx: e.clientX, cy: e.clientY, active: false };
              return;
            }
            // The left hand's choosing drag.
            if (p) bandRef.current = { cx: e.clientX, cy: e.clientY, sx: p.x, sy: p.y, active: false };
            return;
          }
          // THE DRAG LAW for a finger (Nigel, 2026-10-16),
          // amended by the group-orders fix (2026-10-24, on
          // Nigel's defect report of 2026-10-23 23:42): a drag
          // from EMPTY ground still MOVES THE SCREEN — but a
          // drag that BEGINS on a standing Awokin's own ground
          // draws the choosing band, War-Grounds open or not.
          // That is the Table's standing shape for the finger
          // under the click law (a drag beginning on my own
          // Awokin chooses the company; a drag from empty
          // ground pans), and it is the shape the single-
          // Awoken wheel already keeps here: choosing never
          // waited on the fine-edit dock. The old gate — band
          // only while the dock stood open — is the condition
          // that never held in the map's normal posture, and
          // it is why a touch-chosen group got no orders menu.
          const p = svgPoint(e.clientX, e.clientY);
          if (p && (wgTileId !== null || pressBeginsOnAwoken(p))) {
            bandRef.current = { cx: e.clientX, cy: e.clientY, sx: p.x, sy: p.y, active: false };
          } else {
            panDragRef.current = { cx: e.clientX, cy: e.clientY, panX: pan.x, panY: pan.y, moved: false };
          }
          if (longPressRef.current) window.clearTimeout(longPressRef.current.timer);
          longPressRef.current = null;
          const chosenTouch = selectedAwoken !== null ? [selectedAwoken] : selectedGroup;
          if (p && chosenTouch.length && !terraformMode && !paletteOpen) {
            const pt = p;
            const timer = window.setTimeout(() => {
              if (!longPressRef.current) return;
              longPressRef.current.fired = true;
              bandClosedAt.current = Date.now(); // the order's release is not a tap
              if (castMode) { endMapCastRunRef.current(); return; }
              orderRightClickMarch(chosenTouch, pt);
            }, 550);
            longPressRef.current = { timer, x: e.clientX, y: e.clientY, fired: false };
          }
        }}
        onPointerMove={(e) => {
          if (longPressRef.current && !longPressRef.current.fired
              && Math.hypot(e.clientX - longPressRef.current.x, e.clientY - longPressRef.current.y) > 9) {
            window.clearTimeout(longPressRef.current.timer);
            longPressRef.current = null;
          }
          const lp = linePathRef.current;
          if (lp) {
            if (!lp.active && Math.hypot(e.clientX - lp.cx, e.clientY - lp.cy) < 9) return;
            lp.active = true;
            const p = svgPoint(e.clientX, e.clientY);
            if (p) {
              const last = lp.pts[lp.pts.length - 1];
              if (Math.hypot(p.x - last.x, p.y - last.y) >= 3) lp.pts.push(p);
              setLinePath([...lp.pts]);
            }
            return;
          }
          const b = bandRef.current;
          if (b) {
            if (!b.active && Math.hypot(e.clientX - b.cx, e.clientY - b.cy) < 9) return;
            b.active = true;
            const p = svgPoint(e.clientX, e.clientY);
            if (p) {
              const rect = { x0: b.sx, y0: b.sy, x1: p.x, y1: p.y };
              bandRectRef.current = rect; // the completion reads the rect from here (see completeBand)
              setBand(rect);
            }
            return;
          }
          const pd = panDragRef.current;
          if (pd) {
            const dx = e.clientX - pd.cx, dy = e.clientY - pd.cy;
            if (Math.hypot(dx, dy) > 3) pd.moved = true;
            if (pd.moved) setPan({ x: pd.panX + dx, y: pd.panY + dy });
          }
        }}
        onPointerUp={(e) => {
          if (longPressRef.current) {
            window.clearTimeout(longPressRef.current.timer);
            const fired = longPressRef.current.fired;
            longPressRef.current = null;
            if (fired) { bandRef.current = null; panDragRef.current = null; return; }
          }
          const lp = linePathRef.current;
          if (lp) {
            linePathRef.current = null;
            setLinePath(null);
            bandClosedAt.current = Date.now(); // the order's release is not a tap/dismissal
            if (lp.active && marchDefaultIds) {
              const ids = marchDefaultIds;
              setPendingMarch(null);
              setOrdersWheel(null);
              void fireFreehandMarch(ids, lp.pts);
            }
            // an unmoved press falls to the hex tap, which
            // marches the chosen company there at once —
            // but bandClosedAt would eat it, so clear it.
            if (!lp.active) bandClosedAt.current = 0;
            return;
          }
          const pd = panDragRef.current;
          panDragRef.current = null;
          if (pd?.moved) bandClosedAt.current = Date.now(); // a screen-drag's release-click is not a tap
          const b = bandRef.current;
          bandRef.current = null;
          if (b?.active) completeBand(e.clientX, e.clientY);
        }}
        onClick={() => {
        if (bandJustClosed()) return; // the band's own click is not a dismissal
        // Clicking empty map dismisses the choosing —
        // left-click on the map deselects any selected
        // company (Nigel, 2026-12-26).
        setSelectedAwoken(null);
        setOrbInfo(null); // the card over the orb closes with the choosing (Nigel, 2026-11-12)
        setSelectedGroup([]);
        setSelectedCompany(null);
        setPurifyTargeting(false);
        setMoveTargeting(false);
        setTargetHexId(null);
        clearHexConfirm();
      }}>
        {/* The frame stamp rides the svg root alone: the
            land's own law (the flicker drive) is that nothing
            inside the camera groups mutates while the camera
            moves, and a stamp that changed with every applied
            snapshot would break it. The root is outside the
            land; the census on the window carries the rest. */}
        {face3d ? (<>
          {tenderStand && tenderStand.hp != null && tenderStand.maxHp ? (
            <div className="tender-health-hud" role="status" aria-label={`Tender health ${Math.ceil(tenderStand.hp)} of ${tenderStand.maxHp}`}
              style={{ position: "absolute", top: 10, left: 10, zIndex: 40, width: 190, padding: "6px 9px",
                background: "rgba(8,2,4,0.78)", border: "1px solid rgba(201,162,39,0.55)", borderRadius: 8,
                color: "#e8dcc3", fontSize: 12, pointerEvents: "none" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>♥ Tender</span><span>{Math.ceil(tenderStand.hp)} / {tenderStand.maxHp}</span>
              </div>
              <div style={{ height: 9, marginTop: 4, background: "rgba(255,255,255,0.14)", borderRadius: 5, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${Math.max(0, Math.min(100, tenderStand.hp / tenderStand.maxHp * 100))}%`,
                  background: tenderStand.hp / tenderStand.maxHp <= 0.35 ? "#d05a3a" : "#9dc08b", transition: "width 300ms" }} />
              </div>
              {tenderStand.down && <div style={{ color: "#e8a49a", marginTop: 3 }}>fallen — he wakes at the bastion</div>}
            </div>
          ) : null}
          <Suspense fallback={null}>
            <VoxelLand3D
              snapBuild={snapBuild}
              tiles={tiles}
              islandMarches={islandMarches}
              buildings={buildings}
              placements={placements}
              passiveLives={passiveLives}
              telekineticFlights={telekineticFlights}
              fallingBricks={fallingBricks}
              darkMatter={darkMatter}
              lootWaiting={lootWaiting}
              tenderItems={tenderItems}
              assets={assets}
              moonShrooms={moonShrooms}
              shrubs={shrubs}
              runes={runes}
              darkGrowth={darkGrowth}
              wanderers={wanderers}
              webPatches={webPatches}
              bastionDim={beaconBattle?.bastionDim ?? 0}
              levitations={levitations}
              peakFlight={peakFlight}
              tenderStand={tenderStand}
              seeds={seedsQ.data?.seeds ?? []}
              lighthouseLit={beaconBattle?.lighthouseLit ?? false}
              mood={mood}
              strikes={servedStrikes} worldEvents={worldFx} starHexes={starHexes} water={water} bendWork={bendWork}
              weaponStrikes={servedWeaponStrikes}
              onLandStanding={() => setSeatLandReady(true)}
              summonCompanyArmed={!!summonCompanyFor}
              selectedIds={selectedAwoken !== null ? [selectedAwoken] : selectedGroup}
              pendingMarchIds={pendingMarch?.ids ?? null}
              marchDefaultIds={marchDefaultIds}
              onMarchFreehand={marchFreehand3d}
              onBandSelect={completeBand3d}
              onRightClickGround={rightClick3d}
              onMarchLine={marchLine3d}
              terraformMode={terraformMode}
              terraformSelection={tfSelection}
              tenderTerraformArmed={tenderTerraformArmed}
              onTenderTerraformLift={async (i, j) => {
                try {
                  const r = await api.tenderTerraformLift({ i, j });
                  await refreshTerritory();
                  return r.bricks;
                } catch (e) { showHexNotice(refusalText(e, "The bricks would not lift.")); return []; }
              }}
              onTenderTerraformDrop={async (brickIds, i, j) => {
                try {
                  const r = await api.tenderTerraformDrop({ brickIds, i, j });
                  refreshAfterFalling(r.fallingBricks ?? []);
                  return r.fallingBricks ?? [];
                } catch (e) { showHexNotice(refusalText(e, "The bricks would not settle.")); return []; }
              }}
              onTenderTerraformLine={async (brickIds, points) => {
                try {
                  const r = await api.tenderTerraformLine({ brickIds, points });
                  refreshAfterFalling(r.fallingBricks ?? []);
                  const dmg = r.hits.reduce((n, h) => n + h.damage, 0);
                  const felled = r.hits.filter((h) => h.felled).length;
                  if (r.thrown > 0) showHexNotice(`The line throws ${r.thrown} brick${r.thrown === 1 ? "" : "s"} shotgun-fashion${r.hits.length ? ` — ${dmg} harm struck${felled ? `, ${felled} felled` : ""}` : " — nothing dark was hit"}.`);
                  else showHexNotice(`The bricks settle along the line — ${r.settled} set on top of the drawn hexes.`);
                  return r.fallingBricks ?? [];
                } catch (e) { showHexNotice(refusalText(e, "The line would not take the bricks.")); return []; }
              }}
              paletteArmed={terraformMode && paletteTool !== "lasso"}
              paletteBrush={paletteBrush}
              onPalettePaint={(cols) => { void palettePaint(cols); }}
              onTerraformTap={(t, tap, mods) => { void tfTap(t, tap, mods); }}
              onTerraformLasso={(cols, mods, refused) => { tfApplySelection(cols.map((c) => c.tileId === 0 ? `ghost:${c.i}:${c.j}` : `${c.tileId}:${c.i}:${c.j}`), mods);
                if (refused?.length) showHexNotice(`Some ground was left out: ${refused.join("; ")}.`); }}
              cameraCtlRef={camera3dCtlRef}
              tenderStrideRef={tenderStrideVecRef}
              tenderBodyRef={tenderBodyRef}
              movementRef={movementRef}
              tenderJoystickRef={tenderJoystickRef}
              onFigureTap={(t, cx, cy, tap, awakenedId) => {
                // A tap on a fielded Awokin's ground is a tap
                // on the Awokin. An armed order takes the tap
                // through the land's own door, as the tile's
                // click does at home; otherwise the tap does
                // what a click on its figure does: chooses it,
                // stands its card over the orb, and opens ITS
                // orders wheel at the tap — the game's own
                // wheel, in the game's own shape (Nigel,
                // 2026-12-05: all current UI, wheels and all).
                // Attune armed rides the tap point through, so
                // the pour can land on the tapped tiny column
                // (Amendment 24), as every armed order here does.
                if (summonCompanyFor || attuneElement || purifyTargeting || moveTargeting || patrolSettingFor !== null || pendingMarch || islandMarchFor !== null || moonShroomFor !== null || runeFor !== null || shrubFor !== null || cutFor !== null || peakThrowFor !== null) { void handleHexTap(t, tap); return; }
                if (readyColumnAt(t, tap)) { void handleHexTap(t, tap); return; }
                // LEFT CHOOSES (Nigel, 2026-12-26, over the
                // 2026-12-25 ground-tap order): a left tap on
                // a member of the selected company reselects
                // the same company whole — never dropping it
                // to one, never ordering it. A tap naming a
                // NEW Awokin deselects the company and
                // chooses that one. Orders ride the right
                // hand; the selection stands after an order.
                {
                  const namedId = awakenedId ?? placements.find((p) => p.tileId === t.id)?.awakenedId;
                  if (selectedCompany && namedId != null && selectedCompany.memberIds.includes(namedId)) {
                    const fielded = selectedCompany.memberIds.filter(id => placements.some(pl => pl.awakenedId === id));
                    setSelectedAwoken(null);
                    setSelectedGroup(fielded);
                    setOrbInfo({ kind: "awoken", awakenedId: namedId });
                    setOrdersWheel({ ids: fielded.length ? fielded : [namedId], x: cx, y: cy });
                    return;
                  }
                }
                // The figure actually clicked, when the ray named
                // one — never merely the first on its tile.
                const pl = (awakenedId != null ? placements.find((p) => p.awakenedId === awakenedId) : undefined)
                  ?? placements.find((p) => p.tileId === t.id);
                if (!pl) { void handleHexTap(t); return; }
                setSelectedAwoken(pl.awakenedId);
                setOrbInfo({ kind: "awoken", awakenedId: pl.awakenedId });
                setSelectedGroup([]);
                setSelectedCompany(null);
                setPurifyTargeting(false);
                setMoveTargeting(false);
                setOrdersWheel({ ids: [pl.awakenedId], x: cx, y: cy });
              }}
              onTenderTap={(t, cx, cy, tap) => {
                // A tap on the Tender's own ground is a tap on
                // the Tender: an armed order takes it through
                // the land's door; otherwise his wheel — the
                // zodiac wheel, with its branches — blooms
                // where he was touched.
                if (summonCompanyFor || attuneElement || purifyTargeting || moveTargeting || patrolSettingFor !== null || pendingMarch || islandMarchFor !== null || moonShroomFor !== null || runeFor !== null || shrubFor !== null || cutFor !== null || peakThrowFor !== null) { void handleHexTap(t, tap); return; }
                if (readyColumnAt(t, tap)) { void handleHexTap(t, tap); return; }
                // Every hand (2026-12-15, Nigel could not click
                // him to move): a tap on the Tender pops his
                // controller — pad to move, wheel on its ✦.
                territoryMapRef.current?.focus({ preventScroll: true });
                tenderTouchRef.current = { x: cx, y: cy };
                setTenderCtl(true);
              }}
              onTileTap={(t, pt) => { void handleHexTap(t, pt); }}
              onEmptyTap={() => {
                if (summonCompanyFor) { showHexNotice("No ground there to summon to — click standing land. Esc or right-click cancels.", true); return; }
                setSelectedAwoken(null); setOrbInfo(null); setSelectedGroup([]); setSelectedCompany(null);
                setPurifyTargeting(false); setMoveTargeting(false); setTargetHexId(null);
                clearHexConfirm();
              }}
            />
          </Suspense>
        </>) : (
        <svg ref={svgRef} viewBox="0 0 500 340" className="territory-svg" data-frame={frameId} style={{ width: "100%", height: "100%" }}
          onContextMenu={(e) => { e.preventDefault(); if (summonCompanyRef.current) cancelSummonCompany(); }}
          onMouseDown={(e) => {
            if (e.button === 2) { // Right press
              // THE LINE (Nigel, 2026-10-22 — the marching-
              // orders spec; its hand confirmed 2026-10-23):
              // while a March order is armed, a right-drag
              // draws the line the selection will stand along.
              // No tab gates the gesture — the armed order is
              // the gate, as on every ground.
              // RIGHT-DRAG ORDERS (Nigel, 2026-12-26): with
              // Awokin chosen — a company or any selection —
              // the right-drag draws their line, March armed
              // or not; the release is the order.
              const chosenForLine = pendingMarch?.ids ?? (selectedAwoken !== null ? [selectedAwoken] : selectedGroup);
              if (chosenForLine.length) {
                const p = svgPoint(e.clientX, e.clientY);
                if (p) {
                  lineDragRef.current = { sx: p.x, sy: p.y };
                  linePathRef.current = { pts: [p], cx: e.clientX, cy: e.clientY, active: true };
                  setLinePath([p]);
                  linePressRef.current = { x: e.clientX, y: e.clientY, moved: false };
                  return;
                }
              }
              // THE CLICK LAW (Nigel, 2026-10-23): the right
              // hand never casts and never drags the screen —
              // its plain press is only measured, so the
              // release can tell a click from a drag. A moved
              // press is simply spent; an unmoved one cancels
              // a readied working or calls the wheel.
              rightPressRef.current = { x: e.clientX, y: e.clientY, moved: false };
            }
          }}
          onMouseMove={(e) => {
            const rp = rightPressRef.current;
            if (rp && (e.buttons & 2) && Math.hypot(e.clientX - rp.x, e.clientY - rp.y) > 6) rp.moved = true;
            if (lineDragRef.current) {
              if (linePressRef.current && Math.hypot(e.clientX - linePressRef.current.x, e.clientY - linePressRef.current.y) > 6) linePressRef.current.moved = true;
              const p = svgPoint(e.clientX, e.clientY);
              if (p && linePathRef.current) {
                const last = linePathRef.current.pts[linePathRef.current.pts.length - 1];
                if (Math.hypot(p.x - last.x, p.y - last.y) >= 3) linePathRef.current.pts.push(p);
                setLinePath([...linePathRef.current.pts]);
              }
            }
          }}
          onMouseUp={(e) => {
            if (e.button === 2) {
              // A drawn line with a March order armed is the
              // order itself: the selection spreads EVENLY
              // along it, at once, no confirm.
              if (lineDragRef.current) {
                const wasMoved = !!linePressRef.current?.moved;
                const pts = linePathRef.current?.pts ?? [];
                lineDragRef.current = null;
                linePressRef.current = null;
                linePathRef.current = null;
                setLinePath(null);
                const lineIds = pendingMarch?.ids ?? (selectedAwoken !== null ? [selectedAwoken] : selectedGroup);
                if (wasMoved && pts.length > 1 && lineIds.length) {
                  const ids = lineIds;
                  setPendingMarch(null);
                  void fireFreehandMarch(ids, pts);
                  return;
                }
                if (wasMoved) return; // a moved right press with no line taken is spent
                // Unmoved: fall through to the click law below
                // (cast-cancel, then the chosen march, then the wheel).
                rightPressRef.current = { x: e.clientX, y: e.clientY, moved: false };
              }
              // A right CLICK — pressed and released unmoved.
              // THE CLICK LAW (Nigel, 2026-10-23): the right
              // hand never casts. While a working stands
              // readied, the first right-click CANCELS it —
              // the run is set down and no wheel opens; the
              // NEXT right-click opens the wheel, as an
              // unarmed right-click does (Nigel, 2026-10-19:
              // the wheel where the hand rests, even mid-
              // glide). A right DRAG is simply spent: it
              // neither cancels nor calls. This replaces the
              // 2026-10-22 carve-out that let an armed caster
              // re-pick on the wheel with the same click.
              const rp = rightPressRef.current;
              rightPressRef.current = null;
              if (rp && !rp.moved && tenderStandRef.current) {
                if (castMode) { endMapCastRunRef.current(); return; }
                if (terraformMode || paletteOpen || tenderTerraformArmed) {
                  setTerraformMode(false); setPaletteOpen(false); setTenderTerraformArmed(false);
                  setTfSelection([]); setTfHeld(null); setOrdersWheel(null); setPendingMarch(null);
                  setSelectedAwoken(null); setSelectedGroup([]);
                  const p0 = svgPoint(e.clientX, e.clientY);
                  if (p0) setTenderRadial(p0);
                  return;
                }
                if (!tenderInputBlockedRef.current) {
                  const p = svgPoint(e.clientX, e.clientY);
                  if (p) {
                    // MARCH IS THE DEFAULT (Nigel, 2026-11-15):
                    // with Awoken chosen — one, or a whole
                    // company (22:43) — this release is their
                    // march order, all of them from the one
                    // click, fired at once, no wheel. The
                    // cast-cancel above keeps its precedence (the
                    // more specific state); with nothing chosen
                    // the wheel opens here, as it always has.
                    const chosenIds = selectedAwoken !== null ? [selectedAwoken] : selectedGroup;
                    if (chosenIds.length > 0 && orderRightClickMarch(chosenIds, p)) return;
                    setTenderRadial(p);
                  }
                }
              }
            }
          }}
          onMouseLeave={() => { lineDragRef.current = null; linePressRef.current = null; setLineDrag(null); }}>
          <defs>
            {/* THE CURSED GLOW'S FADE (Nigel, 2026-11-15): one
                curse colour, read in each glowing hex's own
                bounding space (objectBoundingBox is the
                gradient's native measure) — full strength at
                the hex's base, nothing at its top, the same
                stops for every hex so neighbours agree along
                their shared edge. */}
            <filter id="shadowFogSoft" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
            <linearGradient id="cursedGlowFade" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#940e34" stopOpacity={0.34} />
              <stop offset="45%" stopColor="#940e34" stopOpacity={0.19} />
              <stop offset="75%" stopColor="#940e34" stopOpacity={0.07} />
              <stop offset="100%" stopColor="#940e34" stopOpacity={0} />
            </linearGradient>
          </defs>
          {/* SHADOW FOG (Nigel, 2026-12-24): one dark
              billowy mass tracing the homeland past the
              cursed generation line — dealt along the
              outline, never locked to territories, centres
              outside the land. */}
          {(() => {
            const ground = tiles.filter((t: any) => ((t.z ?? 0) < 2));
            const standing = new Set(ground.map((t: any) => `${t.q},${t.r}`));
            const DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]] as const;
            const edges: any[] = [];
            for (const t of ground) for (const [dq, dr] of DIRS)
              if (!standing.has(`${t.q + dq},${t.r + dr}`)) edges.push({ t, dq, dr });
            const line = edges.some((e) => e.t.cursed) ? edges.filter((e) => e.t.cursed) : edges;
            const stride = Math.max(1, Math.ceil(line.length / 90));
            const size = HEX_BASE_SIZE * zoom;
            return (
              <g data-shadow-fog={line.length} pointerEvents="none" filter="url(#shadowFogSoft)">
                {line.filter((_, i) => i % stride === 0).flatMap((e, i) => {
                  const a = tileCenterScreen(e.t, pan, zoom);
                  const b = tileCenterScreen({ q: e.t.q + e.dq, r: e.t.r + e.dr }, pan, zoom);
                  return [0.62, 1.25].map((out, layer) => (
                    <ellipse key={`fog-${i}-${layer}`}
                      cx={a.cx + (b.cx - a.cx) * out} cy={a.cy + (b.cy - a.cy) * out}
                      rx={size * (layer === 0 ? 1.5 : 2.2)} ry={size * (layer === 0 ? 0.85 : 1.2)}
                      fill="#05070d" opacity={layer === 0 ? 0.5 : 0.36} />
                  ));
                })}
              </g>
            );
          })()}
          {renderGrid()}
          {/* THE STRIP (the Token Strip, 2026-10-23): the
              mirror's unit chips stood here — battleUnits with
              their image-or-red-circle fallback, and below the
              blade flights the simUnits with their 🌀/💥 letter
              tokens. Both are gone whole: the only dark drawn
              on this map is the real wanderers, inside
              renderGrid's wanderersLayer, wearing their drawn
              faces at their free points. */}
          {/* THE BLADE FLIGHTS (Recovery R4; the clock,
              2026-10-24): the loosed blades rise from the
              rune's ground and spear down into the mark from
              above. The road is the one the SMIL telling
              walked — up from the writing, down into the
              mark, the second blade 120 ms behind on a
              shorter rise — now walked by the map's own
              clock at a constant pace along the whole road,
              head-forward on each leg: <animateMotion> is
              dead on the browsers the Tender plays on (the
              meteor pattern), so no blade rides it. */}
          {bladeFlights.map((f) => {
            const leg = (rise: number, delay: number, ox: number) => {
              const elapsed = marchNow - f.bornAt - delay;
              if (elapsed < 0) return null;
              const ax = f.fx + ox, ay = f.fy;
              const bx = ax, by = ay - rise;
              const spear = Math.hypot(f.tx - bx, f.ty - by);
              const total = rise + spear;
              const walked = total * (Math.min(elapsed, BLADE_FLIGHT_MS) / BLADE_FLIGHT_MS);
              if (walked <= rise) return { x: ax, y: ay - walked, ang: -90 };
              const k = spear > 0 ? (walked - rise) / spear : 1;
              return { x: bx + (f.tx - bx) * k, y: by + (f.ty - by) * k, ang: Math.atan2(f.ty - by, f.tx - bx) * 180 / Math.PI };
            };
            const lead = leg(92, 0, 0);
            const follower = leg(80, 120, 10);
            return (
              <g key={f.id} pointerEvents="none">
                {lead && (
                  <g transform={`translate(${lead.x} ${lead.y}) rotate(${lead.ang})`}>
                    <image href={grimGlyphBlade} x={-15} y={-15} width={30} height={30} style={{ filter: "drop-shadow(0 0 6px rgba(255,215,120,0.8))" }} />
                  </g>
                )}
                {follower && (
                  <g transform={`translate(${follower.x} ${follower.y}) rotate(${follower.ang})`}>
                    <image href={grimGlyphBlade} x={-11} y={-11} width={22} height={22} style={{ filter: "drop-shadow(0 0 6px rgba(255,215,120,0.8))" }} />
                  </g>
                )}
              </g>
            );
          })}
          {/* THE CAST FLIGHTS (Nigel, 2026-10-24 — the
              delivery): a written Blade flies straight from
              the caster's standing point to the cast target,
              head-forward on the same clock, and lands where
              the planted glyph then stands. */}
          {bladeCastFlights.map((f) => {
            const road = Math.min(Math.max(marchNow - f.bornAt, 0), BLADE_CAST_MS) / BLADE_CAST_MS;
            const x = f.fx + (f.tx - f.fx) * road;
            const y = f.fy + (f.ty - f.fy) * road;
            const heading = Math.atan2(f.ty - f.fy, f.tx - f.fx) * 180 / Math.PI;
            return (
              <g key={f.id} pointerEvents="none" transform={`translate(${x} ${y}) rotate(${heading})`}>
                <image href={grimGlyphBlade} x={-15} y={-15} width={30} height={30} style={{ filter: "drop-shadow(0 0 6px rgba(255,215,120,0.85))" }} />
              </g>
            );
          })}
          {/* THE MISSCASTS (Nigel, 2026-11-03): the glowing red
              word, standing above the target click that failed —
              it flashes twice on its CSS clock and the state
              forgets it. Nothing else is written: no box, no
              sentence, no reckoning. */}
          {miscastPops.map((p) => (
            <text key={p.id} className="miscast-pop" data-miscast-pop="" x={p.x} y={p.y - 36} fontSize={15} textAnchor="middle" pointerEvents="none">MISSCAST</text>
          ))}
          {/* THE PLACEMENT STRIKE FLIGHTS (the Token Strip,
              2026-10-23; the shot itself ruled 2026-10-24):
              what flies from the striking Awokin's standing
              point to the dark it struck is the MATTER SHARD —
              Nigel's uploaded art, its six frames playing in
              order across the flight — drawn only from the
              server's strike witness (getTerritory's strikes),
              never from a local simulation. The strip's first
              telling drew a full striker-to-target LINE for
              the flight's whole life and parked its mote at
              the mark; Nigel, playing it, named the fault
              ("projectiles are drawing weird lines instead of
              firing") — the line is gone, and the shard flies
              and is gone: no persistent line, no park. The
              shot wears the hue of the striker's dominant
              element (the element the witness record carries —
              the same element that set her reach and her
              on-hit rider), through the tint filters defined
              below: a luminance ramp through the LIVE palette
              colour (matterShard.ts), so the white-hot core
              stays white and a re-theme re-hues the shots.
              A neutral striker flies the art in its own
              colours; a witnessed miss flies faded. */}
          <defs>
            {SHARD_TINT_ELEMENTS.map(el => {
              const ramp = shardTintRamp(elementPalette[el]);
              return (
                <filter key={el} id={`shard-tint-${el}`} colorInterpolationFilters="sRGB" x="-5%" y="-5%" width="110%" height="110%">
                  <feColorMatrix type="saturate" values="0" />
                  <feComponentTransfer>
                    <feFuncR type="table" tableValues={ramp.r} />
                    <feFuncG type="table" tableValues={ramp.g} />
                    <feFuncB type="table" tableValues={ramp.b} />
                  </feComponentTransfer>
                </filter>
              );
            })}
            {Object.entries(LAUNCH_SHARD_TINTS).map(([el, col]) => {
              const ramp = shardTintRamp(col);
              return (
                <filter key={el} id={`shard-tint-${el}`} colorInterpolationFilters="sRGB" x="-5%" y="-5%" width="110%" height="110%">
                  <feColorMatrix type="saturate" values="0" />
                  <feComponentTransfer>
                    <feFuncR type="table" tableValues={ramp.r} />
                    <feFuncG type="table" tableValues={ramp.g} />
                    <feFuncB type="table" tableValues={ramp.b} />
                  </feComponentTransfer>
                </filter>
              );
            })}
            {/* THE TAIL'S TINT (Nigel, 2026-11-10): the soft
                blur the tail-wake ellipses wear — one shared
                filter; each flight's wake is an ellipse in
                its own group, filled with its element's LIVE
                palette colour, so it grows and turns with
                the shot itself. */}
            <filter id="shard-tail-soft" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
          </defs>
          {(water.moisture ?? []).filter(m => m.avg >= 35).map((m) => {
            const t = tiles.find(x => x.id === m.tileId); if (!t) return null;
            const c = tileCenterScreen(t, pan, zoom);
            const size = HEX_BASE_SIZE * zoom;
            return <ellipse key={`moist-${m.tileId}`} data-soil-moisture={m.avg}
              cx={c.cx} cy={c.cy} rx={size * 1.35} ry={size * 0.75} fill="#1d2b26"
              opacity={Math.min(0.3, (m.avg - 35) / 100 * 0.45)} pointerEvents="none" />;
          })}
          {water.cells.map((c) => {
            const t = tiles.find(x => x.id === c.tileId); if (!t) return null;
            const size = HEX_BASE_SIZE * zoom;
            const { px, py } = isoOffset(c.i / 17, c.j / 17, size);
            const cx = 250 + px + pan.x, cy = 170 + py + pan.y - tileLiftPx(t, zoom);
            // SEAMLESS WATER (Nigel, 2026-12-22): full hex
            // cells, one flat colour, no stroke - neighbours
            // merge into one body, edge only at shoreline.
            return <polygon key={`water-${c.i}-${c.j}`} data-water-cell={c.source ? "source" : c.lake ? "lake" : "flow"}
              data-purified-water={c.purified ? "" : undefined}
              points={hexCellPoints(cx, cy, size / 17, 1.16)} fill="#0a6bbd" opacity={1} pointerEvents="none" />;
          })}

          {/* LOCAL SPRING MARK, flat face (Nigel,
              2026-12-24): the source block where enough
              full water joined — bright hex on that
              column, no territory spring. */}
          {water.cells.filter((c) => c.source).slice(0, 400).map((c) => {
            const t = tiles.find((x) => x.id === c.tileId); if (!t) return null;
            const size = HEX_BASE_SIZE * zoom;
            const { px, py } = isoOffset(c.i / 17, c.j / 17, size);
            const cx = 250 + px + pan.x, cy = 170 + py + pan.y - tileLiftPx(t, zoom);
            return <g key={`spring-${c.i}-${c.j}`} data-water-spring="" pointerEvents="none">
              <polygon points={hexCellPoints(cx, cy, size / 17, 0.72)} fill="#dff4fc" opacity={0.95} />
              <circle cx={cx} cy={cy} r={Math.max(1.6, size / 17 * 0.22)} fill="#ffffff" opacity={0.95} />
            </g>;
          })}

          {/* WATERFALL MARK, flat face (Nigel, 2026-12-24):
              where a cell's surface stands over half a hex
              above its neighbour, falling streaks + foam
              read at the lip — same fall the 3D face stacks
              as full hex tiles. */}
          {(() => {
            const byKey = new Map(water.cells.map(c => [`${c.i},${c.j}`, c]));
            const dirs: [number, number][] = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
            const seen = new Set<string>(); const marks: any[] = [];
            for (const c of water.cells) {
              const surf = c.ground + Math.min(c.level, 32) / 8;
              for (const [di, dj] of dirs) {
                const n = byKey.get(`${c.i + di},${c.j + dj}`);
                if (!n || surf - (n.ground + Math.min(n.level, 32) / 8) <= 0.5) continue;
                const k = `${n.i},${n.j}`; if (seen.has(k)) continue; seen.add(k); marks.push(n);
              }
            }
            return marks.slice(0, 400).map((c: any) => {
              const t = tiles.find((x: any) => x.id === c.tileId); if (!t) return null;
              const size = HEX_BASE_SIZE * zoom;
              const { px, py } = isoOffset(c.i / 17, c.j / 17, size);
              const cx = 250 + px + pan.x, cy = 170 + py + pan.y - tileLiftPx(t, zoom);
              const u = Math.max(3, size / 17);
              const ph = (marchNow / 420 + c.i * 7 + c.j * 13) % 1;
              return <g key={`fall-${c.i}-${c.j}`} data-waterfall="" pointerEvents="none">
                <polygon points={hexCellPoints(cx, cy, size / 17, 1.3)} fill="#bdeafb" opacity={0.85} />
                {[-0.55, 0, 0.55].map((f, n) => <line key={n}
                  x1={cx + f * u * 1.4} y1={cy - u * 1.7 + ph * u * 0.7}
                  x2={cx + f * u * 1.4} y2={cy - u * 0.3 + ph * u * 0.7}
                  stroke="#eaf9ff" strokeWidth={Math.max(2, u * 0.42)} strokeLinecap="round" opacity={0.95} />)}
                {[-0.8, -0.3, 0.25, 0.8].map((f, n) => <circle key={`f${n}`}
                  cx={cx + f * u * 1.5} cy={cy + u * 0.45} r={Math.max(1.6, u * 0.34)} fill="#ffffff" opacity={0.9} />)}
              </g>;
            });
          })()}
          {/* BEND WORK on the flat face (Nigel, 2026-12-24):
              a landed bending effect drawn where it landed —
              matter streaming down into the columns/tile it
              changed, in the element's colour. No orbit pose. */}
          {bendWork.filter(e => marchNow - e.at < 2400).map((e) => {
            const size = HEX_BASE_SIZE * zoom;
            const t = Math.min(1, (marchNow - e.at) / 2400);
            const spots = e.columns.length ? e.columns.map(c => ({ q: c.i / 17, r: c.j / 17 }))
              : [{ q: e.q, r: e.r }];
            const tint = ELEMENT_FX[e.element] ?? ELEMENT_FX.neutral;
            return <g key={`bendwork-${e.id}`} data-bend-work={e.element} pointerEvents="none">
              {spots.slice(0, 24).map((s, si) => {
                const { px, py } = isoOffset(s.q, s.r, size);
                const cx = 250 + px + pan.x, cy = 170 + py + pan.y;
                return <g key={si}>
                  <ellipse cx={cx} cy={cy} rx={size * (0.1 + t * 0.16)} ry={size * (0.045 + t * 0.07)}
                    fill="none" stroke={tint} strokeWidth={2.5} opacity={0.85 * (1 - t)} />
                  {[0, 1, 2].map(k => { const ph = (t * 1.6 + k / 3 + si * 0.13) % 1;
                    return <circle key={k} cx={cx + Math.sin((si + k) * 2.4) * size * 0.05}
                      cy={cy - size * 0.34 * (1 - ph)} r={2.6} fill={tint} opacity={0.95 * (1 - t * 0.6)} />; })}
                </g>;
              })}
            </g>;
          })}

          {/* PURIFIED WATER BITES, flat face (Nigel,
              2026-12-24): served hits ring and splash where
              the water harmed a cursed being. */}
          {(water.purifiedHits ?? []).filter(h => marchNow - h.at < 1600).map((h) => {
            const size = HEX_BASE_SIZE * zoom;
            const t = Math.min(1, (marchNow - h.at) / 1600);
            const { px, py } = isoOffset(h.i / 17, h.j / 17, size);
            const cx = 250 + px + pan.x, cy = 170 + py + pan.y;
            return <g key={`purified-hit-${h.id}`} data-purified-water-hit={h.felled ? "felled" : ""} pointerEvents="none">
              <ellipse cx={cx} cy={cy} rx={size * (0.08 + t * 0.2)} ry={size * (0.04 + t * 0.09)}
                fill="none" stroke="#dff4fc" strokeWidth={2.5} opacity={0.95 * (1 - t)} />
              {[0, 1, 2, 3, 4].map(k => { const a = k / 5 * 6.28;
                return <circle key={k} cx={cx + Math.cos(a) * size * 0.12 * t}
                  cy={cy - size * 0.16 * Math.sin(Math.PI * t) + Math.sin(a) * size * 0.05 * t}
                  r={2.4} fill="#bdeafb" opacity={0.95 * (1 - t)} />; })}
            </g>;
          })}
          {/* TIDE BENDING on the flat face (Nigel, 2026-12-23;
              idle ribbons struck 2026-12-26, one game):
              orbs lifted from the pool and thrown, the wave
              wall standing and crashing. */}
          {((water as any).bending ?? []).filter((b: any) => marchNow - b.at < 2600).map((b: any) => {
            const size = HEX_BASE_SIZE * zoom;
            const at = (q: number, r: number) => { const { px, py } = isoOffset(q, r, size);
              return { cx: 250 + px + pan.x, cy: 170 + py + pan.y }; };
            const pool = at(b.poolQ, b.poolR), to = at(b.toQ, b.toR);
            const t = Math.min(1, (marchNow - b.at) / (b.kind === "orb" ? 1500 : 2600));
            if (b.kind === "orb") {
              const k = t < 0.35 ? 0 : Math.min(1, (t - 0.35) / 0.45);
              const cx = pool.cx + (to.cx - pool.cx) * k;
              const cy = pool.cy + (to.cy - pool.cy) * k - Math.sin(Math.PI * Math.min(1, t / 0.8)) * size * 0.9;
              const rad = size * 0.34 * b.size * (t < 0.35 ? 0.55 + t / 0.35 * 0.45 : 1);
              return <g key={`bend-${b.id}`} data-tide-bending="orb" pointerEvents="none">
                {t < 0.35 && [0,1,2,3,4].map(n => <line key={n}
                  x1={pool.cx + Math.cos(n / 5 * 6.28) * rad} y1={pool.cy + Math.sin(n / 5 * 6.28) * rad * 0.4}
                  x2={cx} y2={cy + rad * 0.7} stroke="#8fdcf5" strokeWidth={2} opacity={0.85} />)}
                {t <= 0.8 && <><circle cx={cx} cy={cy} r={rad} fill="#37b6dd" opacity={0.55} />
                  <circle cx={cx - rad * 0.35} cy={cy - rad * 0.35} r={rad * 0.3} fill="#eaf7fd" opacity={0.9} /></>}
                {t > 0.8 && Array.from({ length: 18 }, (_, n) => { const a = n / 18 * 6.28, d = (t - 0.8) / 0.2;
                  return <circle key={n} cx={to.cx + Math.cos(a) * rad * 2.2 * d}
                    cy={to.cy + Math.sin(a) * rad * d + d * d * rad} r={2.4} fill="#bdeafb" opacity={1 - d} />; })}
              </g>;
            }
            const W = size * 1.5 * b.size, H = size * 1.7 * b.size;
            const crash = (t < 0.45 ? t / 0.45 * 0.35 : t < 0.7 ? 0.35 + (t - 0.45) / 0.25 * 0.65 : 1 - (t - 0.7) / 0.3);
            const cx = pool.cx + (to.cx - pool.cx) * crash * 0.4, cy = pool.cy + (to.cy - pool.cy) * crash * 0.4;
            return <g key={`bend-${b.id}`} data-tide-bending="wave" pointerEvents="none" opacity={t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1}>
              <path d={`M ${cx - W} ${cy} Q ${cx - W * 0.4} ${cy - H} ${cx + W * 0.25} ${cy - H * 0.92}
                        Q ${cx + W * 0.8} ${cy - H * 0.55} ${cx + W} ${cy} Z`}
                fill="#2ea8d8" opacity={0.6} />
              {[0.25, 0.45, 0.65, 0.85].map((v, n) => <path key={n}
                d={`M ${cx - W * (1 - v * 0.25)} ${cy - H * v * 0.35} Q ${cx} ${cy - H * (0.35 + v * 0.6)} ${cx + W * (1 - v * 0.2)} ${cy - H * v * 0.3}`}
                fill="none" stroke="#c9eefb" strokeWidth={2} opacity={0.75} />)}
              {Array.from({ length: 16 }, (_, n) => <circle key={n}
                cx={cx - W + n / 15 * W * 2} cy={cy - H * (0.92 - Math.abs(n / 15 - 0.5) * 0.35) - ((marchNow / 90 + n * 37) % 14)}
                r={2.2} fill="#dff4fc" opacity={0.9} />)}
            </g>;
          })}
          {/* Ripples on standing water (Nigel, 2026-12-23):
              free and random over the whole joined
              surface, always — sampled spots spread across
              every body, denser under rain, never locked
              to each column. */}
          {water.cells.filter(c => c.level > 0.01)
            .filter((c, idx, arr) => idx % Math.max(1, Math.ceil(arr.length /
              ((mood?.mood === "storm" || water.rain.some(rn => rn.raining)) ? 96 : 48))) === 0)
            .map((c) => {
            const t = tiles.find(x => x.id === c.tileId); if (!t) return null;
            const size = HEX_BASE_SIZE * zoom;
            const { px, py } = isoOffset(c.i / 17, c.j / 17, size);
            const cx = 250 + px + pan.x, cy = 170 + py + pan.y - tileLiftPx(t, zoom);
            return <g key={`rip-${c.i}-${c.j}`} transform={`translate(${cx} ${cy})`}>
              <RainRipples tSec={marchNow / 1000} unit={Math.max(3, size / 17 * 1.6)} seed={c.i * 31 + c.j} /></g>;
          })}
          {/* Ambient storm rain is the same layered-depth
              rain as Create Water, sparse over every tile —
              the old square particles are gone (Nigel). */}
          {mood?.mood === "storm" && tiles.slice(0, 120).map((t) => {
            const c = tileCenterScreen(t, pan, zoom);
            return <g key={`storm-rain-${t.id}`} transform={`translate(${c.cx} ${c.cy})`} data-storm-rain="">
              <LayeredRain tSec={marchNow / 1000} unit={HEX_BASE_SIZE * zoom * 0.8} seed={t.id * 7} sparse /></g>;
          })}
          {water.rain.filter(rn => rn.raining).flatMap((rn) => {
            const t = tiles.find(x => x.id === rn.tileId); if (!t) return [];
            if (!rn.columns?.length) { const c = tileCenterScreen(t, pan, zoom);
              return [<g key={`rain-${rn.tileId}`} transform={`translate(${c.cx} ${c.cy})`}>
                <LayeredRain tSec={marchNow / 1000} unit={HEX_BASE_SIZE * zoom * 0.8} seed={rn.tileId} /></g>]; }
            const size = HEX_BASE_SIZE * zoom;
            return rn.columns.slice(0, 300).map((col) => {
              const { px, py } = isoOffset(col.i / 17, col.j / 17, size);
              const cx = 250 + px + pan.x, cy = 170 + py + pan.y - tileLiftPx(t, zoom);
              return <g key={`rain-${rn.tileId}-${col.i}-${col.j}`} data-rain-column="" transform={`translate(${cx} ${cy})`}>
                <LayeredRain tSec={marchNow / 1000} unit={Math.max(4, size / 17 * 1.7)} seed={col.i * 31 + col.j} sparse /></g>;
            });
          })}
          {starHexes.map((h) => {
            const t = tiles.find(x => x.id === h.tileId); if (!t) return null;
            const c = tileCenterScreen(t, pan, zoom);
            return <g key={`starhex-${h.tileId}`} transform={`translate(${c.cx} ${c.cy}) scale(1 0.55)`}>
              <GlowingHex r={HEX_BASE_SIZE * zoom * 0.95} tSec={marchNow / 1000} /></g>;
          })}
          {worldFx.filter(e => marchNow - e.at < 3600).map((e) => {
            const t = tiles.find(x => x.id === e.tileId); if (!t) return null;
            const c = tileCenterScreen(t, pan, zoom);
            return <g key={`world-${e.id}`} transform={`translate(${c.cx} ${c.cy})`}>
              <WorldEventFx kind={e.kind} elapsedMs={marchNow - e.at} unit={HEX_BASE_SIZE * zoom * 0.55}
                burst={e.burst} colour={e.colour} seed={e.id} /></g>;
          })}
          {strikeFlights.map((f) => {
            const tint = shardTintFilterId(f.element);
            // THE FLIGHT, DRAWN BY THE MAP'S CLOCK (the
            // projectile repair, 2026-10-24): where the SMIL
            // stood, the road is now reckoned at every render
            // from marchNow — the position walked from the
            // striker's point to the mark's over the flight's
            // life, the head turned onto the road, the one
            // frame of the elapsed slice shown. The tint, the
            // miss's fade and the frames themselves are
            // untouched; only the hand that moves them
            // changed, because SMIL's hand does not move on
            // iPad Safari. (The rise-hold-fade inside each
            // slice that the SMIL shaped and the 2026-10-27
            // fix kept was struck by the launched-shot fix,
            // 2026-11-10 — see THE LAUNCHED SHOT below.)
            // THE PACE AND THE SIZE (the projectile rendering
            // fix, 2026-10-27): the flight's life is its own
            // measure now — half speed for a placement's
            // shard, a third speed for a dark blow (the six
            // frames stretched evenly across it) — the shard
            // stands twice its first size (three times, until
            // the launched-shot fix lowered it), and a flight
            // whose staggered moment has not yet come is not
            // drawn at all.
            // THE FLIGHT LAW (Nigel, 2026-11-07) rides on
            // that measure now: a placement's life is her
            // firer's own march pace made time (notePlacement-
            // Strikes reckons it), her shard stands at her
            // level's size over the standing three-times
            // measure, and her road is no longer straight —
            // the shot flies the battle view's parabola,
            // rising off the chord and diving onto the mark,
            // its head turned onto the arc's tangent (the
            // arcPoint reckoning in flightLaw.ts). The dark's
            // blow keeps its ruled third speed, its standing
            // size, and its straight road, untouched.
            const elapsed = marchNow - f.startsAt;
            if (elapsed < 0) return null;
            const road = f.flightMs > 0 ? Math.min(elapsed / f.flightMs, 1) : 1;
            const chordX = f.tx - f.fx, chordY = f.ty - f.fy;
            const arc = arcPoint(chordX, chordY, road); // ARC TRACE: every projectile flies the arc, flipbook tangent to it
            const x = f.fx + (arc ? arc.x : chordX * road);
            const y = f.fy + (arc ? arc.y : chordY * road);
            const heading = arc ? arc.headingDeg : Math.atan2(f.ty - f.fy, f.tx - f.fx) * 180 / Math.PI;
            const sliceMs = f.flightMs / MATTER_SHARD_FRAMES.length;
            const slice = Math.min(MATTER_SHARD_FRAMES.length - 1, Math.floor(elapsed / sliceMs));
            // THE LAUNCHED SHOT (Nigel, 2026-11-10): the
            // per-slice rise-hold-fade is STRUCK — it swelled
            // the shard in at the firer's hand six times a
            // flight, so the shot read as growing out of her
            // rather than loosed by her. The shard now stands
            // at full presence from its first frame to its
            // last, softened only at the flight's own two
            // ends (the first and last six percent of the
            // road). And the frame is seated through its
            // painted content box (shardFrameViewBox in
            // matterShard.ts): every frame's painted width
            // fills the one drawn measure and its painted
            // centre rides this point, so the shot's width
            // never breathes with the open-close cycle.
            // THE GROWTH TO THE ZENITH (Nigel, 2026-11-10,
            // correcting the launched shot the same day —
            // "i'm ok with the shot starting small and
            // growing to its full size at the zenith; it
            // should point in the direction of flight while
            // doing so"): the morning's one-width reading
            // overshot — the drawn measure now GROWS along
            // the road, from half at the hand to the full
            // measure at the arc's zenith and mirrored down
            // (shotGrowthScale in flightLaw.ts), laid over
            // the seated content so the frames still cannot
            // breathe — the growth is a smooth function of
            // the road, never the cycle's steps. The head
            // keeps the arc's tangent the whole way (heading
            // above), so the shard points along its flight
            // while it grows. A dark blow keeps its standing
            // size and straight road, untouched, as ever.
            const fade = road < 0.06 ? road / 0.06 : road > 0.94 ? (1 - road) / 0.06 : 1;
            // MATTER EFFECTS: after the road ends the impact
            // burst, ring and death dissolve play at the mark
            if (elapsed > f.flightMs) {
              if (elapsed > f.flightMs + 1900) return null;
              return (
                <g key={f.id} pointerEvents="none" transform={`translate(${f.tx} ${f.ty})`}>
                  <ImpactFx seed={f.seed ?? 1} elapsedMs={elapsed - f.flightMs}
                    color={faceForElement(f.element)?.color ?? (f.dark ? ELEMENT_FX.dark : (ELEMENT_FX[f.element] ?? ELEMENT_FX.neutral))}
                    unit={46} felled={f.felled} meteor={f.element !== "web" && (!!f.brick || f.pfx?.style === "meteor")} burst={f.pfx?.burst} kind={f.element} />
                </g>
              );
            }
            if (fade <= 0) return null;
            const sizeScale = f.dark ? 1 : sizeScaleForLevel(f.level) * shotGrowthScale(road);
            const drawW = SHARD_DRAW_W * sizeScale, drawH = SHARD_DRAW_H * sizeScale;
            const isWeb = f.element === "web";
            const isMeteor = !isWeb && (!!f.brick || f.pfx?.style === "meteor");
            return (
              <g key={f.id} pointerEvents="none" opacity={f.hit ? 1 : 0.65}>
                {/* ARC TRACE: flipbook afterimages stand at
                    earlier fractions of the road, each on
                    the arc and turned to its tangent */}
                {!isWeb && !isMeteor && ARC_TRACE_BACK.map((back, ai) => {
                  const r2 = road - back; if (r2 <= 0) return null;
                  const a2 = arcPoint(chordX, chordY, r2);
                  const sl2 = Math.min(MATTER_SHARD_FRAMES.length - 1, Math.floor(r2 * MATTER_SHARD_FRAMES.length));
                  const w2 = drawW * (0.92 - ai * 0.1), h2 = drawH * (0.92 - ai * 0.1);
                  return (
                    <g key={`trace${ai}`} data-arc-trace={ai} transform={`translate(${f.fx + a2.x} ${f.fy + a2.y}) rotate(${a2.headingDeg})`} opacity={0.34 - ai * 0.07}>
                      <svg x={-w2 / 2} y={-h2 / 2} width={w2} height={h2} viewBox={shardFrameViewBox(sl2)} overflow="hidden">
                        <image href={MATTER_SHARD_FRAMES[sl2]} x={0} y={0} width={512} height={273} filter={tint ? `url(#${tint})` : undefined} />
                      </svg>
                    </g>
                  );
                })}
              <g transform={`translate(${x} ${y}) rotate(${heading})`}>
                {!isWeb && <OrbitShards tSec={elapsed / 1000} radius={isMeteor ? 44 : 30} count={f.pfx ? f.pfx.trail : 3} kind={f.element}
                  color={faceForElement(f.element)?.color ?? (f.dark ? ELEMENT_FX.dark : (ELEMENT_FX[f.element] ?? ELEMENT_FX.neutral))} size={7 * (faceForElement(f.element)?.ember ?? 1)} />}
                {!f.dark && tint && !isMeteor && !isWeb && (
                  <ellipse cx={-drawW * 0.30} cy={0} rx={drawW * 0.36} ry={drawH * 0.48}
                    fill={elementPalette[f.element as keyof typeof elementPalette]} fillOpacity={0.5}
                    filter="url(#shard-tail-soft)" />
                )}
                {isWeb ? (
                  <WebCluster tSec={elapsed / 1000} radius={34} count={9 + (f.pfx?.trail ?? 0)} />
                ) : isMeteor ? (
                  <HexBrick r={drawW * 0.34} tumble={road * 5.5} opacity={fade}
                    color={faceForElement(f.element)?.color ?? ELEMENT_FX[f.element] ?? ELEMENT_FX.stone} />
                ) : (
                <svg data-shard-frame="" x={-drawW / 2} y={-drawH / 2} width={drawW} height={drawH} viewBox={shardFrameViewBox(slice)} overflow="hidden">
                  <image href={MATTER_SHARD_FRAMES[slice]} x={0} y={0} width={512} height={273} opacity={fade}
                    filter={tint ? `url(#${tint})` : undefined} />
                </svg>
                )}
              </g>
              </g>
            );
          })}
          {/* BUILD MODE'S OWN CLICK SCAFFOLDING (the Hex Building
              System, slice 1): while the mode stands, this plain
              sheet takes the map's presses for the construction —
              a drag pans the land as ever, a tap lays or takes
              away, the hand's hover raises the ghost. The click
              law's other business does not run under it; leaving
              the mode lifts the sheet whole. */}
          {/* THE BEACON SHADOW (Nigel, 2026-12-24): thickest
              at the screen edge, fading only at the purified
              border — the same law the 3D seat wears. */}
          {(() => {
            const pts = tiles.filter((t: any) => !t.cursed && ((t.z ?? 0) < 2))
              .map((t: any) => { const c = tileCenterScreen(t, pan, zoom); return { x: c.cx, y: c.cy }; });
            const b = purifiedShadowBounds(pts, HEX_BASE_SIZE * zoom * 0.62, HEX_BASE_SIZE * zoom * 0.45);
            return b ? <BeaconShadowSvg id="beaconShadowFlat" bounds={b} x={0} y={0} width={500} height={340} /> : null;
          })()}
          {buildMode && (
            <rect data-build-capture="1" x={0} y={0} width={500} height={340} fill="rgba(0,0,0,0)" style={{ cursor: "crosshair", touchAction: "none" }}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.stopPropagation()}
              onPointerDown={(e) => {
                e.stopPropagation();
                buildDragRef.current = { cx: e.clientX, cy: e.clientY, panX: pan.x, panY: pan.y, moved: false };
                try { (e.currentTarget as unknown as { setPointerCapture: (id: number) => void }).setPointerCapture(e.pointerId); } catch { /* the drag still reads without it */ }
              }}
              onPointerMove={(e) => {
                const d = buildDragRef.current;
                if (d) {
                  const dx = e.clientX - d.cx, dy = e.clientY - d.cy;
                  if (Math.hypot(dx, dy) > 4) d.moved = true;
                  if (d.moved) setPan({ x: d.panX + dx, y: d.panY + dy });
                  return;
                }
                const p = svgPoint(e.clientX, e.clientY);
                if (!p) return;
                const axial = screenToAxial(p.x, p.y, pan, zoom);
                setBuildGhost(pickBuildTarget(axialToPlate(axial.q, axial.r)));
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                const d = buildDragRef.current;
                buildDragRef.current = null;
                if (d && !d.moved) {
                  const p = svgPoint(e.clientX, e.clientY);
                  if (p) void buildTap(p);
                }
              }}
              onPointerLeave={() => { if (!buildDragRef.current) setBuildGhost(null); }}
            />
          )}
        </svg>
        )}
        {/* THE TENDER CONTROLLER (Nigel, 2026-10-19): popped by
            tapping the Tender himself on a touch hand — the
            glide pad on the left driving the stride engine's
            own held-keys, the wheel's button beside it. A
            separate overlay, so the compass zoom and the map
            stay live under the other hand while he walks. */}
        {portraitGround && (
          <div className="rotate-prompt" role="dialog" aria-label="Turn your phone sideways">
            <div className="rotate-prompt-card">
              <div className="rotate-prompt-glyph" aria-hidden="true">⟳</div>
              <p>Awokin plays sideways. Turn your phone to landscape.</p>
              <button type="button" className="abtn gold" onClick={async () => {
                try { await document.documentElement.requestFullscreen?.(); } catch { /* the prompt stands */ }
                try { await (screen.orientation as any)?.lock?.("landscape"); } catch { /* unsupported: turning by hand still works */ }
              }}>Turn landscape</button>
            </div>
          </div>
        )}
        {joyGround && tenderStand && (
          <div className="tender-joystick" role="group" aria-label="Move your Tender"
            onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* courtesy */ } onJoyVec(e); }}
            onPointerMove={(e) => { if (e.buttons & 1) onJoyVec(e); }}
            onPointerUp={(e) => { e.stopPropagation(); joyClear(); }}
            onPointerCancel={joyClear}>
            <div className="tender-joystick-knob" style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }} />
          </div>
        )}
        {tenderCtl && joyGround && tenderStand && (
          <div className="tender-controller" role="group" aria-label="Tender controller">
            <div className="tender-pad"
              onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture is a courtesy */ } onPadVec(e); }}
              onPointerMove={(e) => { if (e.buttons & 1) onPadVec(e); }}
              onPointerUp={padClear}
              onPointerCancel={padClear}>
              <div className="tender-pad-knob" style={{ transform: `translate(${padKnob.x}px, ${padKnob.y}px)` }} />
            </div>
            <div className="tender-ctl-side">
              <button type="button" className="tender-ctl-btn" aria-label="Open the Tender's wheel"
                onClick={() => {
                  // In 3D the radial's point is a CLIENT point
                  // (wheelClientPoint); tenderFig is flat-map
                  // measure and bloomed the wheel at the wrong
                  // place. Use where he was touched.
                  if (face3d && tenderTouchRef.current) setTenderRadial({ ...tenderTouchRef.current });
                  else if (tenderFig) setTenderRadial({ x: tenderFig.x, y: tenderFig.y });
                }}>✦</button>
              <button type="button" className="tender-ctl-btn" aria-label="Leap — Space's own verb, under the thumb"
                onClick={() => pressTenderJump()}>⤒</button>
              <button type="button" className="tender-ctl-btn small" aria-label="Put the controller away"
                onClick={() => { padClear(); setTenderCtl(false); }}>✕</button>
            </div>
          </div>
        )}
        {/* THE WHEEL, RESTORED (Nigel, 2026-10-20): the
            Proving Ground's radial itself — six branches on
            the outer ring, the open branch's entries fanned
            on the inner, the Weapon a sub-ring under the
            Ability — drawn as a screen overlay at the bloom
            point, in the Ground's own geometry and dress.
            Its entries run this ground's own acts; nothing
            here casts, wields or orders of its own. */}
        {tenderRadial && tenderStand && (() => {
          const pt = wheelClientPoint();
          if (!pt) return null;
          return (
            <GroundWheel cx={pt.x} cy={pt.y} tab={wheelTab} onTab={(t) => { setWheelTab(t); setSpellPage(0); }}
              entries={buildWheelEntries()} caption={wheelCaption()}
              pinnedKeys={hotbarKeys} onTogglePin={toggleHotbar} onDropKey={dropToHotbar}
              onClose={() => setTenderRadial(null)} evenFan={wheelTab === "awoken"} />
          );
        })()}
        {/* THE ORDERS WHEEL (Nigel, 2026-10-22): one Awokin's
            own wheel on its click, the company's wheel on a
            drag-chosen band's release — the orders bar and
            the under-figure picker are retired behind it. */}
        {ordersWheel && (() => {
          const entries = buildOrdersEntries(ordersWheel.ids);
          if (!entries.length) return null;
          const single = ordersWheel.ids.length === 1
            ? placements.find(p => p.awakenedId === ordersWheel.ids[0])
            : null;
          return (
            <GroundWheel cx={ordersWheel.x} cy={ordersWheel.y} tab="awoken" onTab={() => {}}
              entries={entries}
              caption={single
                ? `${single.name} — its orders: pick one and it is obeyed; March arms the tap on the land`
                : `The company — ${ordersWheel.ids.length} chosen: March · Attack · Defend · Follow, obeyed at once`}
              pinnedKeys={[]} onTogglePin={() => {}} onDropKey={() => {}}
              onClose={() => setOrdersWheel(null)} ordersMode />
          );
        })()}
        {/* THE HOTBAR: the wheel's live entries, locked. A tap
            runs the entry's own act (the wield, the toggle,
            the locator); a right-click looses the slot. While
            the wheel stands open the belt shows itself (with
            a dashed landing slot) so an entry can be dragged
            onto it, as the Ground teaches. */}
        {tenderStand && (hotbarKeys.length > 0 || tenderRadial) && (
          <div className={`tender-hotbar${touchForm ? " touch" : ""}`} role="toolbar" aria-label="Your hotbar" data-groundwheel-hotbar="territory">
            {hotbarKeys.map(key => {
              if (key.startsWith("wp-") && WEAPONS[key.slice(3) as WeaponKey]) {
                const wk = key.slice(3) as WeaponKey;
                const wielded = tenderStand.weaponKey === wk;
                return (
                  <button type="button" key={key} className={`tender-slot${wielded ? " lit" : ""}`}
                    title={`${WEAPONS[wk].name} — tap to wield (right-click to loose the slot)`}
                    onClick={() => actTerritorySlot(key)}
                    onContextMenu={(e) => { e.preventDefault(); toggleHotbar(key); }}>
                    <img src={weaponImg(wk)} alt="" />
                    <span className="tender-slot-label">{WEAPONS[wk].name.split(" ")[0]}</span>
                  </button>
                );
              }
              if (key === "findme") {
                return (
                  <button type="button" key={key} className="tender-slot"
                    title="Find me — the camera swings to your Tender (right-click to loose the slot)"
                    onClick={() => actTerritorySlot(key)}
                    onContextMenu={(e) => { e.preventDefault(); toggleHotbar(key); }}>
                    <span className="tender-slot-emoji">🧭</span>
                    <span className="tender-slot-label">Find me</span>
                  </button>
                );
              }
              if (key.startsWith("follow-")) {
                const pid = Number(key.slice(7));
                const p = placements.find(x => x.id === pid) ?? null;
                return (
                  <button type="button" key={key} className={`tender-slot${!p ? " dim" : ""}${p?.follow ? " lit" : ""}`}
                    title={p ? `${p.name} — ${p.follow ? "following you; tap to loose them" : "tap to call them to follow"} (right-click to loose the slot)` : "That Awokin no longer stands — tap to loose the slot"}
                    onClick={() => actTerritorySlot(key)}
                    onContextMenu={(e) => { e.preventDefault(); toggleHotbar(key); }}>
                    <span className="tender-slot-emoji">👣</span>
                    <span className="tender-slot-label">{p ? p.name.split(" ")[0] : "gone"}</span>
                  </button>
                );
              }
              if (key.startsWith("sum-")) {
                // A keyed summon (the summoning fix): the tap
                // IS the cast — the Awokin stands at the
                // Tender's side, or the call falters and the
                // price is spent.
                const c = summoning.company.find(x => x.awakenedId === Number(key.slice(4))) ?? null;
                return (
                  <button type="button" key={key} className={`tender-slot${!c ? " dim" : ""}`}
                    title={c ? `${c.name} — ✦${c.cost}; tap to cast the summon: it stands at your side (right-click to loose the slot)` : "That Awokin cannot be called now — tap to loose the slot"}
                    onClick={() => actTerritorySlot(key)}
                    onContextMenu={(e) => { e.preventDefault(); toggleHotbar(key); }}>
                    {c?.imageUrl ? <img src={c.imageUrl} alt="" /> : <span className="tender-slot-emoji">✦</span>}
                    <span className="tender-slot-label">{c ? c.name.split(" ")[0] : "gone"}</span>
                  </button>
                );
              }
              if (key.startsWith("reinf-")) {
                // A keyed deck entry (the window's key, kept
                // from Recovery R6): the tap casts the summon
                // itself now (Nigel, 2026-10-24) — the Awoken
                // stands at the Tender's side as a follower.
                const c = (summoning.reinforcements ?? []).find(x => x.awakenedId === Number(key.slice(6))) ?? null;
                return (
                  <button type="button" key={key} className={`tender-slot${!c ? " dim" : ""}`}
                    title={c ? `${c.name} — tap to cast the summon: it stands at your side as a follower (right-click to loose the slot)` : "That Awokin cannot be called now — tap to loose the slot"}
                    onClick={() => actTerritorySlot(key)}
                    onContextMenu={(e) => { e.preventDefault(); toggleHotbar(key); }}>
                    {c?.imageUrl ? <img src={c.imageUrl} alt="" /> : <span className="tender-slot-emoji">🚶</span>}
                    <span className="tender-slot-label">{c ? c.name.split(" ")[0] : "gone"}</span>
                  </button>
                );
              }
              if (key.startsWith("cast-")) {
                // A pinned working (Homeland Casting): the tap
                // readies the spell in the hand's cast mode —
                // the same door the wheel and the book open —
                // and the placing is tapped out on the land.
                const spellKey = key.slice(5);
                const sp = grim?.spells.find(x => x.key === spellKey) ?? null;
                const readied = !!sp && castSpellKey === sp.key && castMode;
                return (
                  <button type="button" key={key} className={`tender-slot${!sp ? " dim" : ""}${readied ? " lit" : ""}`}
                    title={sp ? `${sp.forms[castHueFor(sp)] ?? sp.name} — ✦${sp.cost}; ${readied ? "readied; tap the land to cast, or tap here to unready" : "tap to ready, then tap the land to cast"} (right-click to loose the slot)` : "That page is no longer in the book — tap to loose the slot"}
                    onClick={() => actTerritorySlot(key)}
                    onContextMenu={(e) => { e.preventDefault(); toggleHotbar(key); }}>
                    <span className="tender-slot-emoji">✦</span>
                    <span className="tender-slot-label">{sp ? (sp.forms[castHueFor(sp)] ?? sp.name).split(" ")[0] : "loose"}</span>
                  </button>
                );
              }
              return (
                <button type="button" key={key} className="tender-slot dim" title="A locked thing this land no longer knows — tap to loose the slot"
                  onClick={() => actTerritorySlot(key)}>
                  <span className="tender-slot-emoji">✦</span>
                  <span className="tender-slot-label">loose</span>
                </button>
              );
            })}
            {tenderRadial && hotbarKeys.length < HOTBAR_MAX && <span className="gw-drop-slot" aria-hidden="true">＋</span>}
          </div>
        )}
      </div>
      {hexNotice && (
        <div className="hex-notice" role="alert" aria-live="polite">
          <p>{hexNotice}</p>
        </div>
      )}
      {hexConfirm && (() => {
        // The touch confirm (fix list #13 refined): the misted hex is
        // only a promise until the Tender speaks here.
        const tile = tiles.find(t => t.id === hexConfirm.tileId);
        const actor = selectedAwoken !== null ? tenderItems.find(a => a.id === selectedAwoken) : undefined;
        // Strike and move are a STANDING Awokin's acts: its name
        // rides its placement (served at the source); the studio
        // card is only the fallback read, for its power.
        const actorName = (selectedAwoken !== null ? placements.find(p => p.awakenedId === selectedAwoken)?.name : undefined) ?? actor?.name;
        let text = "";
        let confirmLabel = "Confirm";
        if (hexConfirm.kind === "purify") {
          // PURIFY (Nigel, 2026-11-15): the confirm speaks
          // the purify, not the old strike — the curse wears
          // down slowly, and the dark comes to defend it.
          text = `${actorName} will purify this cursed hex — the curse wears down slowly, and the dark will come to defend it.`;
          confirmLabel = "Purify";
        } else if (hexConfirm.kind === "move") {
          text = `${actorName} will move to this hex — ${actor ? moveCost(actor.power) : 1}✦.`;
          confirmLabel = "Move";
        }
        return (
          <div className="hex-confirm" role="dialog" aria-live="polite">
            <p>{text}</p>
            <div className="hex-confirm-actions">
              <button type="button" className="abtn" onClick={runHexConfirm}>{confirmLabel}</button>
              <button type="button" className="abtn ghost" onClick={clearHexConfirm}>Not yet</button>
            </div>
          </div>
        );
      })()}
      {/* CLICK INFORMATION OVER THE ENERGY ORB (Nigel, 2026-11-12):
          the one spot the map's click facts live now. A hex tap
          stands its tile card here — the tile's attunement levels,
          and for cursed ground its curse health and thorns, the
          very numbers that came off the tile faces. An Awoken tap
          stands that Awoken's card here, its living facts beneath
          the face — the health, shield and level that came off
          from under its feet. It sits over the orb at the
          bottom-left, never over the map's middle, and closes
          with the choosing on an empty-map tap. */}
      {orbInfo && (() => {
        if (orbInfo.kind === "tile") {
          const t = tiles.find(x => x.id === orbInfo.tileId);
          if (!t) return null;
          const mix = (t as any).mix as TileMix | null | undefined;
          const mixLabels: Record<string, string> = { sky: "Air", stone: "Rock", tide: "Water", root: "Root" };
          const rows = TERRAIN_LAYER_ORDER
            .map(el => ({ el, pts: mix?.[el] ?? 0 }))
            .filter(r => r.pts > 0);
          let curse: { hp: number; maxHp: number; thorns: number } | null = null;
          if (t.cursed) {
            const ring = Math.max(Math.abs(t.q), Math.abs(t.r), Math.abs(t.q + t.r));
            const maxHp = (t as any).curseMaxHp ?? (4 + ring * 6);
            curse = { hp: (t as any).curseHp ?? maxHp, maxHp, thorns: Math.pow(2, Math.max(0, ring - 1)) };
          }
          // THE GRASS PASSIVE (Nigel, 2026-11-10): where
          // grass stands, the card speaks it — the sprig
          // count and the tile's health, which already
          // carries the grass's gift (the server adds every
          // ten sprigs' +1 into the tile's own pool). This
          // card is where tile numbers live (Push 85); the
          // tile's face carries none.
          const grassSprigs = Math.floor((t as any).sprigs ?? 0);
          const grass = !t.cursed && grassSprigs >= 1
            ? { sprigs: grassSprigs, hp: (t as any).hp ?? 10, gift: Math.floor(grassSprigs / 10) }
            : null;
          return (
            <div className="orb-info-popup orb-info-tilebox" role="status" aria-label="Tile attunement" style={{ top: terraformMode ? 336 : 200 }}>
              <div className="orb-info-title">Tile attunement</div>
              {rows.length > 0 ? rows.map(r => (
                <div key={r.el} className="orb-info-row"><span>{mixLabels[r.el]}</span><span>{r.pts}</span></div>
              )) : (
                <div className="orb-info-note">No attunement stands on this tile.</div>
              )}
              {curse && (
                <div className="orb-info-more">
                  <div className="orb-info-row"><span>Curse health</span><span>{Math.ceil(curse.hp)} of {Math.ceil(curse.maxHp)}</span></div>
                  <div className="orb-info-row"><span>Thorns</span><span>{curse.thorns}</span></div>
                </div>
              )}
              {(() => {
                const complete = !t.cursed && !t.baked && !((t.buildStage ?? 0) >= 1 && (t.buildStage ?? 0) <= 4);
                if (!complete) return null;
                const col = orbInfo.colI != null && orbInfo.colJ != null
                  ? (t.columns ?? []).find((c) => c.i === orbInfo.colI && c.j === orbInfo.colJ && c.ready)
                  : undefined;
                const bank = t.riseBank;
                const tileReady = !!bank && [bank.root, bank.tide, bank.sky, bank.stone].every((n) => n >= 10);
                if (!col && !tileReady) return null;
                return (
                  <div className="orb-info-more">
                    {col && (<>
                      <div className="orb-info-row"><span>Column</span><span>ready</span></div>
                      <button type="button" className="abtn gold" onClick={() => { void (async () => {
                        try { await api.raiseColumn({ tileId: t.id, colI: col.i, colJ: col.j }); await refreshTerritory(); showHexNotice("The column rises one hex cube."); }
                        catch (err) { showHexNotice(err instanceof Error ? err.message : "The rise was refused."); }
                      })(); }}>Raise column</button>
                      <button type="button" className="abtn gold" onClick={() => { void (async () => {
                        try { const r = await api.bankColumnAttunement({ tileId: t.id, colI: col.i, colJ: col.j }); await refreshTerritory(); showHexNotice(r.tileReady ? "The attunement is banked — the whole hex is ready." : "The attunement is banked into the whole hex."); }
                        catch (err) { showHexNotice(err instanceof Error ? err.message : "The banking was refused."); }
                      })(); }}>Bank attunement</button>
                    </>)}
                    {tileReady && (<>
                      <div className="orb-info-row"><span>Hex</span><span>ready</span></div>
                      <button type="button" className="abtn gold" onClick={() => { void (async () => {
                        try { await api.raiseHexFromBank({ tileId: t.id }); await refreshTerritory(); showHexNotice("The whole hex rises, carrying every column with it."); }
                        catch (err) { showHexNotice(err instanceof Error ? err.message : "The rise was refused."); }
                      })(); }}>Raise hex</button>
                    </>)}
                  </div>
                );
              })()}
              {/* PURIFY (Nigel, 2026-11-15): while a purify
                  runs on this tile, the card names it and the
                  Awoken holding it — a living readout, the
                  play itself; the falling thickness stands in
                  the curse health above. */}
              {(() => {
                const pf = purifies.find(p => p.tileId === t.id);
                if (!pf || pf.purifiers.length === 0) return null;
                const names = pf.purifiers
                  .map(id => placements.find(p => p.awakenedId === id)?.name ?? tenderItems.find(a => a.id === id)?.name)
                  .filter(Boolean) as string[];
                return (
                  <div className="orb-info-more">
                    <div className="orb-info-row"><span>Purifying</span><span>{names.length > 0 ? names.join(", ") : `${pf.purifiers.length} Awoken`}</span></div>
                  </div>
                );
              })()}
              {/* THE MOON SHROOM (Nigel, 2026-11-10): its numbers
                  live here, on the tile's card, as Push 85's law
                  keeps them — the growth it stands at, the
                  channels running on it, and the cutting: one
                  button, the yield spoken on it, no confirmation
                  standing in the core flow. */}
              {(() => {
                const ms = moonShrooms.find(s => s.tileId === t.id);
                if (!ms) return null;
                return (
                  <div className="orb-info-more">
                    <div className="orb-info-row"><span>Moon Shroom</span><span>{ms.fullGrown ? "full-grown" : `grown ${Math.floor(ms.growth * 100)}%`}</span></div>
                    {ms.channelers.length > 0 && (
                      <div className="orb-info-row"><span>Channelling</span><span>{ms.channelers.length === 1 ? "1 Awoken" : `${ms.channelers.length} Awoken`}</span></div>
                    )}
                    <button type="button" className="abtn" onClick={() => { void (async () => {
                      try {
                        const r = await api.harvestMoonShroom({ shroomId: ms.id });
                        await refreshMarching();
                        showHexNotice(r.yield > 0 ? `The Moon Shroom is cut — ✦${r.yield} returns to your purse.` : "The Moon Shroom is cut — too young to give anything back.");
                      } catch (err) { showHexNotice(err instanceof Error ? err.message : "The cutting was refused."); }
                    })(); }}>Cut for energy · ✦{ms.harvestYield}</button>
                  </div>
                );
              })()}
              {/* THE RUNE (Nigel, 2026-11-10): its numbers live
                  here, on the tile's card, as Push 85's law
                  keeps them — how far its rising stands, the
                  channels running on it, and its blessing
                  once it stands complete. */}
              {(() => {
                const rn = runes.find(r => r.tileId === t.id);
                if (!rn) return null;
                return (
                  <div className="orb-info-more">
                    <div className="orb-info-row"><span>The Rune</span><span>{rn.complete ? "standing complete" : `risen ${Math.floor(rn.progress * 100)}%`}</span></div>
                    {rn.channelers.length > 0 && (
                      <div className="orb-info-row"><span>Channelling</span><span>{rn.channelers.length === 1 ? "1 Awoken" : `${rn.channelers.length} Awoken`}</span></div>
                    )}
                    {rn.complete && (
                      <div className="orb-info-row"><span>Its blessing</span><span>Shadow Matter falls richer here</span></div>
                    )}
                  </div>
                );
              })()}
              {(() => {
                // THE SHRUB on this tile (Nigel, 2026-11-10):
                // its facts live here, on the click card, as
                // every number on this face does.
                const sh = shrubs.find(x => x.tileId === t.id);
                if (!sh) return null;
                return (
                  <div className="orb-info-more">
                    <div className="orb-info-row"><span>The Shrub</span><span>{sh.fullGrown ? "full-grown" : `${Math.round(sh.growth * 100)}% grown`}</span></div>
                    <div className="orb-info-row"><span>Health</span><span>{Math.ceil(sh.hp)} of {Math.ceil(sh.maxHp)}</span></div>
                    {sh.nodes > 0 && <div className="orb-info-row"><span>Bramble nodes</span><span>{sh.nodes}</span></div>}
                    {sh.watered && <div className="orb-info-row"><span>Watered</span><span>drinking</span></div>}
                    {sh.channelers.length > 0 && <div className="orb-info-row"><span>Channelling</span><span>{sh.channelers.map(id => placements.find(p => p.awakenedId === id)?.name ?? "an Awoken").join(", ")}</span></div>}
                  </div>
                );
              })()}
              {(() => {
                // THE ROOT AND ITS TENDRILS on this tile
                // (Dark Builds, Nigel, 2026-11-20): their
                // facts live here, on the click card, in
                // plain words, as every number on this face
                // does — the surface itself carries none.
                const rt = darkGrowth.root && darkGrowth.root.tileId === t.id ? darkGrowth.root : null;
                const tn = darkGrowth.tendrils.find(x => x.tileId === t.id) ?? null;
                if (!rt && !tn) return null;
                return (
                  <div className="orb-info-more">
                    {rt && (<>
                      <div className="orb-info-row"><span>The Root</span><span>standing</span></div>
                      <div className="orb-info-row"><span>Health</span><span>{Math.ceil(rt.hp)} of {Math.ceil(rt.maxHp)}</span></div>
                      <div className="orb-info-note">The dark's building. While it stands it calls dark ones down its tendrils. Break it and the tendrils die.</div>
                    </>)}
                    {tn && (<>
                      <div className="orb-info-row"><span>Cursed tendril</span><span>{tn.withering ? "withering" : "growing"}</span></div>
                      <div className="orb-info-row"><span>Health</span><span>{Math.ceil(tn.hp)} of {Math.ceil(tn.maxHp)}</span></div>
                      <div className="orb-info-note">{tn.withering ? "Cut off from the Root — withering away." : "It grows from the Root toward your lands. Cut it and everything beyond the cut withers."}</div>
                    </>)}
                  </div>
                );
              })()}
              {grass && (
                <div className="orb-info-more">
                  <div className="orb-info-row"><span>Thickness of grass</span><span>{grass.sprigs}</span></div>
                  <div className="orb-info-row"><span>Tile health</span><span>{grass.hp}</span></div>
                  {grass.gift > 0 && (
                    <div className="orb-info-note">The grass lends this ground +{grass.gift} health — it stands while the grass stands.</div>
                  )}
                </div>
              )}
            </div>
          );
        }
        const a = tenderItems.find(x => x.id === orbInfo.awakenedId);
        if (!a) return null;
        const placement = placements.find(p => p.awakenedId === a.id);
        const hpNow = placement?.hp ?? a.toughness ?? 0;
        const hpMax = a.toughness ?? hpNow;
        const shieldNow = (placement as any)?.shield as number | undefined;
        const level = Math.max(1, (a as any).level ?? Math.floor(Math.sqrt(((a as any).experience ?? 0) / 100)));
        const aspects = (a.layers ?? []).filter((l: any) => l.category === "aspect");
        const inHand = hand.some(h => h.id === a.id);
        return (
          <div className="orb-info-popup orb-info-awoken">
            <div className="orb-info-cardrow">
              <TradingCard item={a} />
              {inHand && !placement && (
                <button type="button" className="abtn gold orb-info-summon" data-deck-summon={a.id}
                  onClick={() => { setOrbInfo(null); void castDeckSummon({ awakenedId: a.id, name: a.name }); }}>
                  Summon
                </button>
              )}
            </div>
            <div className="orb-info-stats">
              <div className="orb-info-name">{a.name}</div>
              <div className="orb-info-row"><span>Health</span><span>{Math.ceil(hpNow)} of {Math.ceil(hpMax)}</span></div>
              {shieldNow != null && Number(shieldNow) > 0 && (
                <div className="orb-info-row"><span>Shield</span><span>{Math.ceil(Number(shieldNow))}</span></div>
              )}
              <div className="orb-info-row"><span>Level</span><span>{level}</span></div>
              <div className="orb-info-row"><span>Experience</span><span>{(a as any).experience ?? 0} XP</span></div>
              {aspects.length > 0 && (
                <div className="orb-info-more">
                  {aspects.map((asp: any, i: number) => (
                    <div key={i} className="orb-info-row"><span>{asp.name}</span><span>Lv {asp.aspectLevel ?? 1}</span></div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}
      {/* Bottom dock: energy orb + hand. The orb houses feeding
          now (Nigel, 2026-10-18): while a warden is chosen it wears
          the lit feed-ready face and tapping it — or its caption —
          feeds that warden 10✦. Unchosen, it is its present self. */}
      <div className="energy-orb-fixed">
        <EnergyTimer feedName={feedTarget?.name ?? null} onFeed={handleGlobeFeed} refreshBump={orbBump} />
        {feedTarget && (
          <button type="button" className="energy-orb-feed-caption" onClick={() => void handleGlobeFeed()}
            title={`Feed ${feedTarget.name} 10✦ — energy becomes XP (×1 in the field)`}>
            Feed {feedTarget.name} · 10<span className="spark-glow">✦</span>
          </button>
        )}
        {/* THE WARDING (Dark Builds, Build 2): one tap raises
            it, one tap drops it — the purse pays its drain
            while the company stands in the curse, and it
            falls on its own when the purse empties. It stands
            beside the purse it spends from. */}
        <button type="button" className={`warding-btn${warding.raised ? " raised" : ""}`}
          onClick={async () => {
            try {
              const r = await api.setWarding({ raised: !warding.raised });
              setWarding(r.warding);
              showHexNotice(r.raised ? "The Warding rises — the company may cross the cursed ground, and the purse pays for the standing." : "The Warding falls.");
              await refreshTerritory();
            } catch (err) {
              showHexNotice(refusalText(err, "The Warding would not answer."));
            }
          }}
          title={warding.raised ? "Drop the Warding" : "Raise the Warding — cross cursed ground under its shelter"}>
          {warding.raised ? "Drop the Warding" : "Raise the Warding"}
        </button>
      </div>
      <div className="bottom-dock">
        <div className="hand-label">Your Awokin. Tap a card to see it whole and summon them to your side — or right-click for the zodiac wheel.</div>
        <div className="dock-row">
        <div className="dock-hand">
          {hand.map((a, i) => {
            const el = dominantElement(a);
            const level = a.level ?? 0;
            const xp = a.experience ?? 0;
            const progress = a.xp_progress ?? 0;
            return (
            <button key={a.id} className={`dock-card ${applyingAspect ? "apply-target" : ""} ${courtMarks.championId === a.id ? "dock-court-champion" : courtMarks.housedIds.has(a.id) ? "dock-court-housed" : ""}`}
              title={courtMarks.championId === a.id ? "Your champion — the court stays in hand for battles" : courtMarks.housedIds.has(a.id) ? "Housed in the Hall — the court stays in hand for battles" : undefined}
              onClick={async () => {
                if (applyingAspect) {
                  try {
                    const oldP = a.power ?? 0, oldT = a.toughness ?? 0;
                    const result: any = await api.call("applyAspect", { awakenedId: a.id, inventoryAspectId: applyingAspect.id });
                          refreshAspects();
                    setApplyingAspect(null);
                    await onUpdate();
                    setCelebration({
                      awoken: a,
                      aspect: result.upgraded ? { name: result.targetName, imageUrl: result.imageUrl } : applyingAspect,
                      element: result.element,
                      newLevel: result.newLevel,
                      oldPower: oldP, oldToughness: oldT,
                      newPower: oldP + 1, newToughness: oldT + 1,
                    });
                  } catch (err) {
                    alert(err instanceof Error ? err.message : "Failed to apply");
                  }
                  return;
                }
                // Deck hand tap: the full card, as a field tap
                // shows it, with Summon beside it (Nigel, 2026-12-22).
                setOrbInfo({ kind: "awoken", awakenedId: a.id });
              }}>
              <Corner element={el} className="hcorner tl" />
              <Corner element={el} className="hcorner br" />
              <img src={a.image_url} alt={a.name} />
              <div className="dock-card-name">{a.name}</div>
              <div className="dock-card-stats">{a.power}/{a.toughness}</div>
              <div className="dock-xp" title={`Level ${level} — ${xp} XP`}>
                <div className="dock-xp-bar" style={{ width: `${progress * 100}%` }} />
                <span className="dock-xp-text">Lv {level}</span>
              </div>
              {(a.stat_points ?? 0) > 0 && (
                spendOpenId === a.id ? (
                  <div className="dock-stat-points dock-spend-open" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => { api.assignStatPoint({ awakenedId: a.id, stat: "power" }).then(() => { setSpendOpenId(null); onUpdate(); }).catch(console.error); }}>⚔ +1</button>
                    <button onClick={() => { api.assignStatPoint({ awakenedId: a.id, stat: "toughness" }).then(() => { setSpendOpenId(null); onUpdate(); }).catch(console.error); }}>♥ +1</button>
                  </div>
                ) : (
                  <div className="dock-stat-points" onClick={(e) => { e.stopPropagation(); setSpendOpenId(a.id); }}>
                    +{a.stat_points} point!
                  </div>
                )
              )}
            </button>
            );
          })}
          {hand.length === 0 && <div className="dock-empty">All Awokin stand on the field.</div>}
        </div>
        </div>
        {elsewhere.length > 0 && (
          <div className="hand-elsewhere">
            <p className="quiet small">Not in hand — one body stands in one place, so these keep their posts:</p>
            <div className="elsewhere-row">
              {elsewhere.map((e, i) => (
                <span key={`${e.name}-${i}`} className="elsewhere-chip" data-element={e.element}
                  title={e.where === "staged"
                    ? `${e.name} waits staged at your bastion — it stands ready there. Muster it from the bastion's hex, or unstage it, before it can deploy from hand.`
                    : `${e.name} stands on your homeland field — it is deployed already. Recall it there to bring it back to hand.`}>
                  {e.name} · {e.where === "staged" ? "🏯 staged at your bastion" : "🏠 on your homeland field"}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      {face3d && (
        <div style={{ position: "absolute", left: 12, top: 64, zIndex: 95, display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
          {/* ONE MODE (Nigel, 2026-12-22): terraform and the
              build palette are the same mode. Selections and
              order indicators show only inside it; outside,
              the land is clear of them. */}
          <button className="abtn small" aria-pressed={terraformMode} data-palette-open={terraformMode ? "1" : "0"}
            style={terraformMode ? { background: "#6b5410", color: "#ffeebb" } : undefined}
            onClick={() => {
              const next = !terraformMode;
              setTerraformMode(next); setPaletteOpen(next); setTenderTerraformArmed(false); setTfHeld(null);
              if (!next) setTfSelection([]);
              else showHexNotice("Terraform — lasso columns to choose them, or pick a palette tool and paint. Order marks show only in this mode.");
            }}>
            ⛏ Terraform
          </button>
          {terraformMode && (
            <div style={{ background: "rgba(12,10,24,0.88)", border: "1px solid #b89b5e", borderRadius: 10, padding: 8, color: "#ffeebb", maxWidth: 240 }}>
              <div style={{ fontSize: 13, marginBottom: 6 }}>
                {tfHeld ? "Hex lifted — tap a column to place it."
                  : `${tfSelection.length} column${tfSelection.length === 1 ? "" : "s"} chosen. Draw a lasso round the hex tops; Shift adds, Ctrl toggles.`}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button className="abtn small" style={{color:"#0d2b12",background:"#7de08f"}} onClick={() => void tfMark("raise")}>▲ Raise</button>
                <button className="abtn small" style={{color:"#2b1206",background:"#ff9a55"}} onClick={() => void tfMark("mine")}>⛏ Mine</button>
                <button className="abtn small" style={{color:"#0d2b12",background:"#54DCEC"}} onClick={() => void tfMark("purify")}>✦ Purify</button>
                <button className="abtn small" style={{color:"#221a08",background:"#e8dcc0"}} onClick={() => void tfMark(null)}>Clear mark</button>
                <button className="abtn small" style={{color:"#221a08",background:"#ffd700"}} disabled={tfSelection.length !== 1 && !tfHeld}
                  onClick={() => {
                    if (tfHeld) { setTfHeld(null); return; }
                    if (tfSelection.length !== 1) { showHexNotice("Choose one column to lift its top hex."); return; }
                    setTfHeld(tfSelection[0]);
                  }}>
                  {tfHeld ? "Set it back" : "Lift top hex"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {face3d && terraformMode && (
        <div data-build-palette="1" style={{
          position: "absolute", left: "50%", transform: "translateX(-50%)", bottom: 150, zIndex: 96,
          display: "flex", alignItems: "flex-end", gap: 4, padding: "8px 10px",
          background: "rgba(12,10,24,0.88)", border: "1px solid #b89b5e", borderRadius: 14,
          maxWidth: "96vw", overflowX: "auto",
        }}>
          {([
            { tool: "lasso", label: "Lasso", glyph: "◌" },
            { tool: "root", label: "Root", img: rootImg },
            { tool: "sky", label: "Air", img: skyImg },
            { tool: "tide", label: "Tide", img: tideImg },
            { tool: "stone", label: "Rock", img: stoneImg },
            { tool: "fire", label: "Fire", glyph: "🔥" },
            { tool: "mine", label: "Mine", glyph: "⛏" },
            { tool: "purify", label: "Purify", glyph: "✦" },
            { tool: "sprig", label: "Sprig", glyph: "🌿" },
            { tool: "tree", label: "Tree", img: buildingImage("tree") },
            { tool: "light", label: "Light", img: buildingImage("dream-wheat") },
            { tool: "water", label: "Create Water", glyph: "🌧" },
            { tool: "spring", label: "Spring Brick", glyph: "⛲" },
            { tool: "waterlogged", label: "Waterlogged", glyph: "💧" },
            { tool: "outlet", label: "Outlet Brick", glyph: "🚰" },
            { tool: "clear", label: "Clear", glyph: "⌫" },
          ] as { tool: PaletteTool; label: string; img?: string; glyph?: string }[]).map((t) => (
            <button key={t.tool} data-palette-tool={t.tool} aria-pressed={paletteTool === t.tool}
              title={t.label}
              onClick={() => setPaletteTool(t.tool)}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
                minWidth: 52, padding: "5px 4px 4px", borderRadius: 10, cursor: "pointer",
                border: paletteTool === t.tool ? "2px solid #ffd700" : "1px solid rgba(184,155,94,0.45)",
                background: paletteTool === t.tool ? "rgba(107,84,16,0.85)" : "rgba(255,238,187,0.06)",
                color: "#ffeebb", fontSize: 11, lineHeight: 1.1,
              }}>
              {t.img
                ? <img src={t.img} alt="" style={{ width: 34, height: 30, objectFit: "contain", pointerEvents: "none" }} />
                : <span style={{ fontSize: 24, height: 30, lineHeight: "30px", pointerEvents: "none" }}>{t.glyph}</span>}
              {t.label}
            </button>
          ))}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, padding: "0 2px" }}>
            <div style={{ display: "flex", gap: 4 }}>
              <button aria-label="Smaller brush" data-palette-brush="-"
                style={{ background: "rgba(255,238,187,0.12)", color: "#ffeebb", border: "1px solid rgba(184,155,94,0.6)", borderRadius: 8, minWidth: 34, height: 30, cursor: "pointer", fontSize: 16 }}
                onClick={() => setPaletteBrush((b) => Math.max(0, b - 1))}>−</button>
              <button aria-label="Bigger brush" data-palette-brush="+"
                style={{ background: "rgba(255,238,187,0.12)", color: "#ffeebb", border: "1px solid rgba(184,155,94,0.6)", borderRadius: 8, minWidth: 34, height: 30, cursor: "pointer", fontSize: 16 }}
                onClick={() => setPaletteBrush((b) => Math.min(4, b + 1))}>＋</button>
            </div>
            <div aria-label="Brush size" style={{ color: "#ffeebb", fontSize: 11, letterSpacing: 2 }}>
              {"●".repeat(paletteBrush + 1)}{"○".repeat(4 - paletteBrush)}
            </div>
            <div style={{ color: "#ffeebb", fontSize: 11 }}>Brush</div>
          </div>
          <button aria-label="Put the palette down" title="Put the palette down"
            style={{ background: "rgba(255,238,187,0.12)", color: "#ffeebb", border: "1px solid rgba(184,155,94,0.6)", borderRadius: 8, minWidth: 34, height: 34, cursor: "pointer", fontSize: 15, alignSelf: "center" }}
            onClick={() => { setTerraformMode(false); setPaletteOpen(false); setTfSelection([]); }}>✕</button>
        </div>
      )}
      {/* SAVED COMPANIES + PARTY (Nigel, 2026-12-26): the
          party panel above the Companies button, right side;
          the ledger panel opens over it. */}
      <CompaniesPanel
        party={partyQ.data}
        fieldedIds={placements.map(pl => pl.awakenedId)}
        selectedCompanyId={selectedCompany?.id ?? null}
        onSelectCompany={selectCompanyForOrders}
        onSummonCompany={armSummonCompany}
        onStats={(id) => setOrbInfo({ kind: "awoken", awakenedId: id })}
        onNotice={showHexNotice}
        onPartyChange={async () => { await partyQ.refetch(); }}
        onWorldChange={async () => { await refreshTerritory(); await refreshEnergy(); }}
      />
      <div className="nav-compass">
        <button className="compass-btn north" onClick={() => face3d ? camera3dCtlRef.current?.("north") : setPan(p => ({ ...p, y: p.y + 40 }))} aria-label="Pan up">▲</button>
        <button className="compass-btn west" onClick={() => face3d ? camera3dCtlRef.current?.("west") : setPan(p => ({ ...p, x: p.x + 40 }))} aria-label="Pan left">◀</button>
        <button className="compass-btn east" onClick={() => face3d ? camera3dCtlRef.current?.("east") : setPan(p => ({ ...p, x: p.x - 40 }))} aria-label="Pan right">▶</button>
        <button className="compass-btn south" onClick={() => face3d ? camera3dCtlRef.current?.("south") : setPan(p => ({ ...p, y: p.y - 40 }))} aria-label="Pan down">▼</button>
        <button className="compass-btn zoom-in" onClick={() => face3d ? camera3dCtlRef.current?.("zoom-in") : setZoom(z => Math.min(z + 0.2, 3))} aria-label="Zoom in">＋</button>
        <button className="compass-btn zoom-out" onClick={() => face3d ? camera3dCtlRef.current?.("zoom-out") : setZoom(z => Math.max(z - 0.2, 0.3))} aria-label="Zoom out">－</button>
        {tenderStand && (
          <button className="compass-btn find-tender" aria-label="Find my Tender"
            onClick={() => { if (face3d) camera3dCtlRef.current?.("find"); else findMyTender(); pingRoadNav("find", roadQueryClient); }}>🧭</button>
        )}
        <button className="compass-btn" onClick={() => {
          if (!tracksRef.current.length) {
            tracksRef.current = [{ name: "Aurora", url: "/music/aurora.mp3" }];
            setLibraryTracks(tracksRef.current);
          }
          const sounding = !!audioRef.current && !audioRef.current.paused;
          if (musicOn && sounding) {
            audioRef.current!.pause();
            setMusicOn(false);
          } else {
            // First tap (or resume): start the mood's playlist.
            if (audioRef.current && audioRef.current.src) {
              audioRef.current.play().catch(() => {});
            } else {
              playSongAt(trackIdxRef.current);
            }
            setMusicOn(true);
          }
        }} aria-label="Toggle music" title={(libraryTracks[trackIdx]?.name) ?? "Music"}>
          {musicOn ? "🎶" : "🎵"}
        </button>
      </div>
      {showTargetMap && waveTarget && wave && (
        <div className="target-map-overlay">
          <div className="target-map-modal">
            <h2 style={{ color: "#ff6666", fontFamily: "Georgia, serif" }}>⚠ The Unraveling Comes</h2>
            <p style={{ color: "#aaa" }}>Wave {wave.waveNumber} targets this territory:</p>
            <div className="target-minimap" style={{ position: "relative", width: "280px", height: "200px", margin: "16px auto" }}>
              {(() => {
                // Find bounds to center the territory
                const qs = tiles.map(t => t.q);
                const rs = tiles.map(t => t.r);
                const minQ = Math.min(...qs), maxQ = Math.max(...qs);
                const minR = Math.min(...rs), maxR = Math.max(...rs);
                const centerQ = (minQ + maxQ) / 2;
                const centerR = (minR + maxR) / 2;
                const scale = 22; // hex size
                return tiles.map(t => {
                  const isTarget = waveTarget.tile ? t.id === waveTarget.tile.id : false;
                  // Hex positioning from the shared iso basis, scaled down
                  const { px, py } = isoOffset(t.q - centerQ, t.r - centerR, scale);
                  return (
                    <div
                      key={t.id}
                      className={`target-hex ${isTarget ? "targeted" : ""} ${t.cursed ? "cursed" : ""}`}
                      title={isTarget ? "Under attack!" : t.cursed ? "Cursed wilds" : "Purified"}
                      style={{
                        position: "absolute",
                        left: `calc(50% + ${px}px)`,
                        top: `calc(50% + ${py}px)`,
                        transform: "translate(-50%, -50%)",
                      }}
                    />
                  );
                });
              })()}
            </div>
            <p style={{ color: waveTarget.defenderIds.length > 0 ? "#8f8" : "#fa0", fontSize: 14 }}>
              {waveTarget.defenderIds.length > 0
                ? `${waveTarget.defenderIds.length} defender(s) hold this land.`
                : "No defenders! You must play Awokin from hand (costs energy)."}
            </p>
            <button className="abtn battle-cta" onClick={handleTargetConfirmed}>
              ⚔ Defend
            </button>
            <button className="abtn small" onClick={() => setShowTargetMap(false)} style={{ marginLeft: 8, color: "#ffeebb", borderColor: "#b89b5e" }}>
              Retreat
            </button>
          </div>
        </div>
      )}
      {showBattleground && wave && (() => {
        // Use waveTarget tile if available, else pick any non-bastion purified tile.
        // Bastion (center) is the last resort — only if no other targets exist.
        const fallbackTile = (() => {
          const nonBastion = tiles.filter(t => !(t.q === 0 && t.r === 0) && !t.cursed);
          if (nonBastion.length > 0) {
            return nonBastion[Math.floor(Math.random() * nonBastion.length)];
          }
          return tiles.find(t => t.q === 0 && t.r === 0);
        })();
        const targetTileId = waveTarget?.tile?.id ?? fallbackTile?.id;
        const defs = placements
          .filter(p => p.tileId === targetTileId)
          .map(p => {
            const aw = tenderItems.find(a => a.id === p.awakenedId);
            return aw ? { placementId: p.id, awoken: aw, stance: p.stance, tileId: p.tileId } : null;
          })
          .filter(Boolean) as { placementId: number; awoken: Awakened; stance: string }[];
        return (
          <Battleground
            defenders={defs}
            thornWallTiles={buildings.filter(b => b.buildingType === "thorn-wall" && b.status === "active").map(b => b.tileId)}
            watchtowerTiles={buildings.filter(b => b.buildingType === "watchtower" && b.status === "active").map(b => b.tileId)}
            towerDamage={gameConfig?.buildings?.["watchtower"]?.damage ?? 3}
            thornDamage={gameConfig?.buildings?.["thorn-wall"]?.damage ?? 1}
            towerPowerBonus={gameConfig?.buildings?.["watchtower"]?.powerBonus ?? 2}
            enemyConfig={gameConfig?.enemies}
            towerAuraTiles={(() => {
              const towers = buildings.filter(b => b.buildingType === "watchtower" && b.status === "active");
              const aura = new Set<number>();
              const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1]];
              for (const t of towers) {
                aura.add(t.tileId);
                const tile = tiles.find(tl => tl.id === t.tileId);
                if (!tile) continue;
                for (const [dq, dr] of dirs) {
                  const adj = tiles.find(tl => tl.q === tile.q + dq && tl.r === tile.r + dr);
                  if (adj) aura.add(adj.id);
                }
              }
              return [...aura];
            })()}
            wave={wave}
            hand={hand}
            assets={assets}
            energy={energy}
            maxEnergy={maxEnergy}
            onBattleEnd={handleBattleEnd}
            onClose={() => { setShowBattleground(false); }}
            bonusTiles={bonusTiles}
            onVictoryDetected={handleVictoryDetected}
            mood={mood?.mood ?? null}
            grimWorkings={workings}
            grimRunesByTile={Object.fromEntries(workings.filter(w => (w.kind === "rune" || w.kind === "spell") && w.tileId != null).map(w => [w.tileId!, w]))}
            grimWardsByTile={grimBattleProps().wardsByTile}
            grimWardTiles={grimBattleProps().wardTiles}
            grimStdTiles={grimBattleProps().stdTiles}
            grimBcnTiles={grimBattleProps().bcnTiles}
            grimCoilTiles={tiles.filter(t => !t.cursed).map(t => t.id)}
            grimNames={grimBattleProps().names}
            grimTileAxial={Object.fromEntries(tiles.map(t => [t.id, { q: t.q, r: t.r }]))}
          />
        );
      })()}
      {/* Castle button - toggles building menu. (It stood
          disabled while the retired mirror battle ran; the
          living battle shuts nothing — the Token Strip,
          2026-10-23.) */}
      {/* NO OLD BUILD SYSTEM IN 3D (Nigel, 2026-12-08): the
          castle/BuildingMenu road does not stand in the 3D
          seat. The flat homeland keeps it whole. */}
      {!face3d && (
      <button
        className={`castle-toggle ${showBuildingMenu ? "open" : ""}`}
        onClick={() => { setShowBuildingMenu(v => !v); }}
        title="Buildings"
      >
        <svg viewBox="0 0 32 32"><path d="M7 26 V13 L10.5 13 V9 H14 V13 H18 V9 H21.5 V13 L25 13 V26 Z"/><path d="M13.5 26 V21 C13.5 18.8 18.5 18.8 18.5 21 V26"/><path d="M16 9 V5"/><path d="M16 5 L20 6.2 L16 7.4"/></svg>
      </button>
      )}

      {/* War-Grounds button — the fine-edit panel from the map screen
          itself (Nigel, 2026-10-16): one tap opens the panel on the
          selected Awoken's hex (or the first stationed Awoken's), the
          same panel the stance picker opens. (It stood shut while
          the retired mirror battle ran; the living battle shuts
          nothing — the Token Strip, 2026-10-23.) */}
      <button
        className={`wg-toggle ${wgTileId !== null ? "open" : ""}`}
        onClick={() => {
          if (wgTileId !== null) { setWgTileId(null); return; }
          const sel = selectedAwoken !== null ? placements.find(p => p.awakenedId === selectedAwoken) : undefined;
          const target = sel ?? placements[0];
          if (!target) { showHexNotice("Station an Awokin on the field first — the War-Grounds open on the hex an Awokin stands on."); return; }
          setWgTileId(target.tileId);
          showHexNotice("The War-Grounds are open.");
        }}
        title="War-Grounds — fine work on one hex: buildings, readings"
      >
        <svg viewBox="0 0 32 32"><path d="M10 27 V5"/><path d="M10 6 C13.5 4.6 16.5 7 21.5 5.4 V12.4 C16.5 14 13.5 11.4 10 12.8"/><path d="M6 27 H14"/></svg>
      </button>

      {/* THE CONSTRUCTION'S DOOR IS THE BUILDING MENU NOW
          (2026-10-28, Nigel: "give it one door and but keep the
          pieces menu but use my artwork for the pieces ui" —
          and of the toggle and bar that stood here: "i also
          never asked for the triangle and square button,, we
          allready ahda build menue..."): the construction toggle
          and the build bar are STRUCK, whole — the pieces are
          chosen in the building panel's pieces menu below (the
          PiecesMenu component), each choice a button made from
          the piece's own drawn face. See the stripped ledger. */}

      {/* Right-side building panel. THE OLD TUTORIAL STOOD
          HERE (the tutorial redo, 2026-10-23 23:23 + shape
          law 23:37): the auto-shown twelve-step walkthrough
          card, its "?" reopen button and its training-complete
          banner are REMOVED, whole — the homeland's teaching
          is the first-touch lessons now (homelandLessons.ts),
          and no walkthrough dump stands over this ground
          again. */}
      {!face3d && showBuildingMenu && (
        <div className="building-side-panel">
          <button
            className={`abtn small demo-toggle ${demoMode ? "active" : ""}`}
            onClick={() => setDemoMode(v => !v)}
            style={demoMode ? { background: "#aa3333", borderColor: "#ff6666" } : {}}
            title="Demolish mode: tap buildings to remove them"
          >
            {demoMode ? "🔨 Demolishing… (tap to exit)" : "🔨 Demolish"}
          </button>
          <BuildingMenu
            onSelect={(b) => { setSelectedBuilding(b); }}
            selected={selectedBuilding}
            energy={energy}
            alwaysOpen
          />
          {/* THE PIECES MENU'S OLD SEAT, CLOSED (THE STONE
              CAST, 2026-10-28): the construction's choosing
              seat stood here this morning — it stands now in
              the building ability tab on a Stone Awoken's
              wheel, and this free-standing seat is closed.
              One door, and the door is the Awoken. Buildings
              (the list above) are not the Stone Awoken's and
              keep this road, untouched. */}
          <p className="pieces-seat-closed">
            The construction's pieces are raised from a Stone Awoken's ability tab — open the wheel of a fielded Awoken holding at least 2 Rock.
          </p>
        </div>
      )}

      {/* THE ABILITY TAB (THE ABILITIES SECTION, 2026-10-29):
          the tab stands on the Awoken whose wheel door opened
          it, and its list is the registry's pull for that
          Awoken — the abilities its element sums qualify it
          for, each row naming the ability and what it asks.
          Tapping a row begins its cast (beginAbility). The
          registry's first ability is BUILDING, the Stone
          Cast: begun, its surface stands under the list — the
          masonry kit in the PiecesMenu, unchanged, every cast
          naming this Awoken as the lead builder; the crew
          line speaking the anchor's law (pace from the crew's
          Stone, energy per builder per minute); the strike
          (a Stone hand mends the work, another hand breaks
          it); and the work in progress — each rise with its
          height and its Stop. */}
      {abilityLeadId != null && (() => {
        const lead = placements.find(p => p.awakenedId === abilityLeadId);
        if (!lead) return null;
        const leadQualified = qualifiedForWheel(lead);
        const buildingDef = abilityByKey("building");
        const crew = buildingDef ? placements.filter(p => abilityQualifies(buildingDef.requires, elementSumsOfPlacement(p))) : [];
        const crewPower = crew.reduce((s, p) => s + elementSumsOfPlacement(p).stone, 0);
        const riseMinutes = crewPower > 0 ? Math.max(1, Math.round(36 / crewPower)) : 0;
        const workRows = buildPieces.filter(p => p.state === "rising" || p.state === "settling" || (p.hp ?? 100) < 100);
        const striker = placements.find(p => p.awakenedId === (strikeStrikerId ?? abilityLeadId));
        return (
          <div className="ability-side-panel" data-lead={lead.awakenedId}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <h3 style={{ margin: 0, color: "#e8c766", fontSize: 16 }}>Abilities — {lead.name}</h3>
              <button type="button" className="abtn small" onClick={() => { setAbilityLeadId(null); setAbilityActiveKey(null); setBuildMode(false); setBuildGhost(null); setStrikeArmed(false); }}>✕</button>
            </div>
            <div className="ability-list">
              {leadQualified.map(def => (
                <button key={def.key} type="button" data-ability={def.key}
                  className={`ability-entry${abilityActiveKey === def.key ? " active" : ""}`}
                  onClick={() => beginAbility(def.key, lead.awakenedId)}>
                  {def.mark} {def.name} — {requirementText(def)} · {def.blurb}
                </button>
              ))}
            </div>
            {abilityActiveKey === "building" && (<>
            <p className="ability-crew">
              Crew: {crew.map(p => `${p.name} (${elementSumsOfPlacement(p).stone} Rock)`).join(" · ") || "—"}<br />
              Together {crewPower} Stone — a piece rises in about {riseMinutes} minutes, and each builder draws 1 energy a minute while it rises.
            </p>
            <PiecesMenu
              tool={buildTool}
              placeMode={buildPlaceMode}
              note={buildNote}
              active={buildMode}
              onPick={(tool) => {
                setBuildTool(tool);
                setBuildGhost(null);
                setStrikeArmed(false);
                setBuildMode(true);
                setBuildSel(null);
              }}
              onPlaceMode={(mode) => { setBuildPlaceMode(mode); setBuildGhost(null); }}
              onDone={() => { setBuildMode(false); setBuildGhost(null); }}
            />
            <div className="ability-strike">
              <label>
                Strike the work with{" "}
                <select value={strikeStrikerId ?? abilityLeadId ?? ""}
                  onChange={(e) => setStrikeStrikerId(Number(e.target.value))}>
                  {placements.map(p => (
                    <option key={p.awakenedId} value={p.awakenedId}>{p.name}{((p as any).stone ?? 0) >= 1 ? " — Stone hand (mends)" : ""}</option>
                  ))}
                </select>
              </label>
              <button type="button" className={`abtn small ${strikeArmed ? "active" : ""}`}
                onClick={() => setStrikeArmed(v => !v)}>
                {strikeArmed ? "⚒ Striking — tap a piece (tap to rest)" : "⚒ Strike the work"}
              </button>
              <span className="ability-strike-note">{striker
                ? (((striker as any).stone ?? 0) >= 1
                  ? `${striker.name}'s Stone hand mends what it strikes.`
                  : `${striker.name}'s blows damage the work — at 0 HP a piece falls.`)
                : ""}</span>
            </div>
            {workRows.length > 0 && (
              <div className="ability-work">
                <h4>The work</h4>
                {workRows.map(p => (
                  <div key={p.id} className="ability-work-row" data-piece={p.id} data-state={p.state}>
                    <span>
                      {p.kind === "triangle" ? "Triangle floor" : p.kind === "square" ? "Square foundation" : p.kind === "door" ? "Door wall" : p.kind === "halfwall" ? "Half wall" : p.kind === "narrow" ? "Narrow wall" : "Wall"}
                      {" — "}
                      {p.state === "rising" ? `rising, ${Math.round((p.frac ?? 0) * 100)}% up`
                        : p.state === "settling" ? `settling, ${Math.round((p.frac ?? 0) * 100)}% left`
                        : p.state === "cemented" ? `cemented at ${Math.round((p.frac ?? 1) * 100)}%`
                        : "standing"}
                      {` · ${Math.round(p.hp ?? 100)}/100 HP`}
                    </span>
                    {p.state === "rising" && (
                      <button type="button" className="abtn small" onClick={() => { void (async () => {
                        try {
                          const r = await api.stopBuildPiece({ id: p.id });
                          setBuildPieces(prev => prev.map(x => x.id === p.id ? r.piece : x));
                          setBuildNote(r.cemented
                            ? `The ${p.kind} is cemented at ${Math.round((r.piece.frac ?? 0) * 100)}% — final. It keeps that height.`
                            : `The ${p.kind} has nothing to cement to — it is not kept; it settles back into the ground.`);
                        } catch (e) {
                          const msg = e instanceof Error ? e.message : "The stop was refused.";
                          setBuildNote(msg);
                          showHexNotice(msg);
                        }
                      })(); }}>Stop the rise</button>
                    )}
                  </div>
                ))}
              </div>
            )}
            </>)}
            {abilityActiveKey === "brick" && (() => {
              // BRICK's bar (Nigel, 2026-10-27 / 2026-11-10):
              // the lead's stand, spoken plain — how many
              // bricks hang above it, how many its Rock holds,
              // and whether another is rising now. The raise
              // runs on the server's settle; this bar only
              // reads the served stand and can ask for more.
              const stand = brickStands.find(s => s.awakenedId === lead.awakenedId);
              const hovering = stand?.hovering ?? 0;
              const capacity = stand?.capacity ?? elementSumsOfPlacement(lead).stone;
              const raising = !!stand?.raising;
              return (<>
                <p className="ability-crew" data-brick-stand={lead.awakenedId}>
                  {hovering} of {capacity} bricks hang above {lead.name}
                  {raising ? " — another is rising (three seconds, one energy)" : hovering >= capacity ? " — its stand is full" : ""}.<br />
                  Tap an enemy within four tiles and every raised brick flies at the ground around it. In battle, a raised brick is {lead.name}'s first answer.
                </p>
                <button type="button" className="abtn small" data-raise-bricks={lead.awakenedId}
                  disabled={raising || hovering >= capacity}
                  onClick={() => beginAbility("brick", lead.awakenedId)}>
                  {hovering >= capacity ? "🧱 The stand is full" : raising ? "🧱 A brick is rising…" : hovering > 0 ? "🧱 Raise more bricks" : "🧱 Raise bricks"}
                </button>
              </>);
            })()}
          </div>
        );
      })()}

      {/* THE BUILD CARD (the Building System, 2026-10-19): the
          work's own face — its stage, its fill, the pool it
          drinks from, and the pour. The terrain bank rides the
          header: every stage the land completes is a point in
          the vessel, and the vessel lifts the energy cap. */}
      {buildSel && (() => {
        const cardStyle: React.CSSProperties = {
          position: "absolute", left: "50%", bottom: 86, transform: "translateX(-50%)",
          width: "min(430px, calc(100vw - 24px))", zIndex: 95,
          background: "rgba(10,8,16,0.96)", border: "1px solid #c9a227", borderRadius: 12,
          padding: "12px 14px", color: "#f0e6cc", boxShadow: "0 10px 34px rgba(0,0,0,0.6)",
        };
        const pourBtn = (label: string, el: string, act: () => void) => {
          const pool = buildPools?.[el] ?? 0;
          const short = pool < 10;
          return (
            <button className="abtn" disabled={short} onClick={act}
              style={{ marginTop: 8, marginRight: 8, ...(short ? { opacity: 0.45 } : {}) }}>
              {label}{short ? ` — the ${el} pool holds ${Math.floor(pool)}` : ` · pool ${Math.floor(pool)}`}
            </button>
          );
        };
        if (buildSel.kind === "ghost") {
          return (
            <div style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <strong>Unmade ground</strong>
                <span style={{ fontSize: 12, opacity: 0.8 }}>terrain bank {terrainBank} · the vessel lifts your energy cap</span>
              </div>
              <p style={{ margin: "8px 0 0", fontSize: 13.5, lineHeight: 1.45 }}>
                Found a new hex here, at your land's edge. Stone will gather first, piece by piece, until the
                ground holds; then root weaves it, tide or sky crowns it, and fire finishes it. Every stage
                the land completes pays a point into your terrain bank.
              </p>
              <button className="abtn" style={{ marginTop: 10 }} onClick={() => void handleBeginBuild(buildSel.q, buildSel.r)}>🪨 Found the work — let stone gather</button>
              <button className="abtn small" style={{ marginLeft: 8 }} onClick={() => setBuildSel(null)}>✕</button>
            </div>
          );
        }
        const t = tiles.find(t => t.id === buildSel.tileId);
        if (!t) return null;
        const stage = (t as any).buildStage ?? 0;
        const pts = Math.floor((t as any).buildPoints ?? 0);
        const stageName = stage === 1 ? "I · Stone coalesces" : stage === 2 ? "II · Root weaves" : stage === 3 ? "III · The branch" : stage === 4 ? "IV · Fire finishes" : "Finished";
        const wanted = stage === 1 ? "stone" : stage === 2 ? "root" : stage === 3 ? ((t as any).buildBranch ?? null) : stage === 4 ? "fire" : null;
        return (
          <div style={cardStyle}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <strong>{tileFloats(t as any) ? "A floating isle" : "A work rising"} — {stageName}</strong>
              <span style={{ fontSize: 12, opacity: 0.8 }}>terrain bank {terrainBank}</span>
            </div>
            {stage >= 1 && stage <= 4 && (
              <>
                <div style={{ marginTop: 8, height: 8, borderRadius: 4, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${(pts / 30) * 100}%`, background: "#c9a227" }} />
                </div>
                <p style={{ margin: "8px 0 0", fontSize: 13.5, lineHeight: 1.45 }}>
                  {stage === 1 && "Stone gathers piece by piece. When the fill seals, the ground will hold a walker."}
                  {stage === 2 && "Root weaves the stone together and greens the hex over."}
                  {stage === 3 && !(t as any).buildBranch && "The branch is chosen by the first pour: tide comes in as a lake — or sky lifts the tile into an isle, and a new neutral hex is born beneath it."}
                  {stage === 3 && (t as any).buildBranch === "tide" && "Tide fills the hex — a lake takes the land."}
                  {stage === 3 && (t as any).buildBranch === "sky" && "The tile has risen. A new neutral hex lies beneath it, born of its rising."}
                  {stage === 4 && "Fire finishes the work: bake it sealed — a cell that holds its charge and cannot be unmade by pressure —" + ((t as any).buildBranch === "tide" ? " or lower it deep, and the sunken land pays tide back into your pools and double into the bank." : ".")}
                  {" "}Fill {pts}/30. Awokin standing on the work build it slowly by their press, for free.
                </p>
                {stage === 3 && !(t as any).buildBranch ? (
                  <>
                    {pourBtn("🌊 Attune 10 tide — a lake", "tide", () => void handlePourBuild(t.id, { branch: "tide" }))}
                    {pourBtn("☁ Attune 10 sky — an isle", "sky", () => void handlePourBuild(t.id, { branch: "sky" }))}
                  </>
                ) : stage === 4 && !(t as any).buildFinish ? (
                  <>
                    {pourBtn("🔥 Attune 10 fire — bake it sealed", "fire", () => void handlePourBuild(t.id, { finish: "bake" }))}
                    {(t as any).buildBranch === "tide" && pourBtn("▽ Attune 10 fire — lower it deep", "fire", () => void handlePourBuild(t.id, { finish: "lower" }))}
                  </>
                ) : wanted ? (
                  pourBtn(`Attune 10 ${wanted}`, wanted, () => void handlePourBuild(t.id))
                ) : null}
              </>
            )}
            {stage >= 5 && (
              <p style={{ margin: "8px 0 0", fontSize: 13.5, lineHeight: 1.45 }}>
                {(t as any).lowered ? "Lowered deep by fire: its yield is paid, and it counts double in the vessel." : (t as any).baked ? `Baked sealed by fire: it holds a charge of ${Math.round((t as any).buildCharge ?? 0)}, turns for no pressure, and grows its own stack the faster for the charge it keeps.` : "The work stands finished."}
              </p>
            )}
            <button className="abtn small" style={{ marginTop: 10 }} onClick={() => setBuildSel(null)}>✕ Close</button>
          </div>
        );
      })()}

      {/* Builder selection popup */}
      {pendingTile !== null && selectedBuilding && (() => {
        const tileAwoken = placements
          .filter(p => p.tileId === pendingTile)
          .map(p => {
            const aw = tenderItems.find(a => a.id === p.awakenedId);
            return aw ? { ...aw, placement: p } : null;
          })
          .filter(Boolean);
        const helperCount = selectedBuilders.length;
        const timeDivisor = Math.pow(2, helperCount);
        const baseMinutes = selectedBuilding.buildMinutes;
        const actualMinutes = Math.max(1, Math.floor(baseMinutes / timeDivisor));
        // The Dream Shroom's wedges (Nigel, 2026-10-18): planting
        // the crop chooses a wedge of the hex, not a building seat.
        const isShroomPlant = selectedBuilding.type === "dream-wheat";
        const tileShrooms = isShroomPlant
          ? buildings.filter(b => b.tileId === pendingTile && b.buildingType === "dream-wheat").sort((a, b) => a.id - b.id)
          : [];
        const takenWedges = new Set(tileShrooms.map(b => shroomWedgeOf(b, tileShrooms)));
        const chosenWedge = isShroomPlant
          ? (pendingWedge !== null && !takenWedges.has(pendingWedge) ? pendingWedge : [0, 1, 2, 3, 4, 5].find(w => !takenWedges.has(w)) ?? null)
          : null;
        return (
          <div className="admin-popup" onClick={() => { setPendingTile(null); setSelectedBuilders([]); setPendingWedge(null); }}>
            <div className="admin-popup-inner" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
              <h3>{selectedBuilding.icon ?? "🗼"} {selectedBuilding.name}</h3>
              <p className="quiet">Tap Awokin on this tile to assign as builders. Each halves the build time.</p>
              {isShroomPlant && (() => {
                const verts = hexCellVertices(130, 118, 92);
                return (
                  <div className="wedge-picker">
                    <p className="quiet">Choose its wedge — six plots to a hex, each growing on its own clock. {tileShrooms.length}/6 planted.</p>
                    <svg viewBox="0 0 260 236" width="220" height="200" role="img" aria-label="Wedge picker">
                      {[0, 1, 2, 3, 4, 5].map(w => {
                        const a = verts[w], b = verts[(w + 1) % 6];
                        const c = hexWedgePoint(130, 118, 92, w);
                        const taken = takenWedges.has(w);
                        const shroom = tileShrooms.find(x => shroomWedgeOf(x, tileShrooms) === w);
                        const chosen = chosenWedge === w;
                        return (
                          <g key={w}>
                            <polygon points={`130,118 ${a[0]},${a[1]} ${b[0]},${b[1]}`}
                              fill={taken ? "rgba(120,90,40,0.35)" : chosen ? "rgba(255,215,0,0.30)" : "rgba(255,255,255,0.06)"}
                              stroke={chosen ? "#ffd700" : "rgba(255,215,0,0.5)"} strokeWidth={chosen ? 2.5 : 1.2}
                              style={{ cursor: taken ? "default" : "pointer" }}
                              onClick={() => { if (!taken) setPendingWedge(w); }} />
                            {shroom
                              ? <g transform={`translate(${c.x},${c.y + 11})`}><DreamshroomArraySvg seed={shroom.id} growth={dreamshroomGrowth(shroom)} size={34} /></g>
                              : <text x={c.x} y={c.y + 5} textAnchor="middle" fontSize={15} fill={chosen ? "#ffd700" : "rgba(255,215,0,0.75)"} pointerEvents="none">＋</text>}
                          </g>
                        );
                      })}
                    </svg>
                    {chosenWedge === null && <p className="notice error">Every wedge of this hex is planted.</p>}
                  </div>
                );
              })()}
              <div className="builder-grid">
                {tileAwoken.map((aw: any) => {
                  const isSelected = selectedBuilders.includes(aw.id);
                  const isBuilding = aw.placement.stance === "building";
                  return (
                    <button
                      key={aw.id}
                      className={`builder-card ${isSelected ? "selected" : ""}`}
                      disabled={isBuilding}
                      onClick={() => {
                        setSelectedBuilders(prev =>
                          isSelected ? prev.filter(id => id !== aw.id) : [...prev, aw.id]
                        );
                      }}
                    >
                      <span className="builder-name">{aw.name}</span>
                      <span className="builder-stance">{isBuilding ? "🔨 building" : aw.placement.stance}</span>
                      {isSelected && <span className="builder-check">✓</span>}
                    </button>
                  );
                })}
                {tileAwoken.length === 0 && <p className="quiet">No Awokin on this tile. The build will take full time.</p>}
              </div>
              <div className="builder-summary">
                <span>⏱ {baseMinutes >= 60 ? `${baseMinutes/60}h` : `${baseMinutes}m`} → <strong>{actualMinutes >= 60 ? `${(actualMinutes/60).toFixed(1)}h` : `${actualMinutes}m`}</strong></span>
                <span>🂠 {helperCount} helper{helperCount === 1 ? "" : "s"}</span>
              </div>
              {buildError && <p className="notice error">{buildError}</p>}
              <div className="wave-edit-actions">
                <button className="abtn" disabled={isShroomPlant && chosenWedge === null} onClick={async () => {
                  try {
                    setBuildError(null);
                    await api.placeBuilding({
                      tileId: pendingTile,
                      buildingType: selectedBuilding.type,
                      builderIds: selectedBuilders,
                      wedge: isShroomPlant ? chosenWedge ?? undefined : undefined,
                    });
                    setPendingTile(null);
                    setSelectedBuilders([]);
                    setPendingWedge(null);
                    setSelectedBuilding(null);
                    const r = await api.getBuildings();
                    setBuildings(r.buildings);
                    onUpdate();
                  } catch (e) {
                    setBuildError((e as Error).message || "Build failed");
                  }
                }}>Begin Build</button>
                <button className="abtn small" onClick={() => { setPendingTile(null); setSelectedBuilders([]); setPendingWedge(null); }}>Cancel</button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* War-Grounds fine-edit panel (War-Ground, Nigel 2026-10-15):
          one hex enlarged — the building seat, the seed missions,
          the tile's readings. All actions ride existing server law. */}
      {wgTileId !== null && (() => {
        const tile = tiles.find(t => t.id === wgTileId);
        if (!tile) return null;
        const standing = placements
          .filter(p => p.tileId === tile.id)
          .map(p => {
            const a = tenderItems.find(x => x.id === p.awakenedId);
            return a ? {
              id: a.id, name: a.name, power: a.power, stance: p.stance, level: a.level,
            } : null;
          })
          .filter(Boolean) as { id: number; name: string; power: number; stance: string; level?: number }[];
        return (
          <WarGrounds
            seed={seedsQ.data?.seeds.find(sd => sd.tileId === tile.id) ?? null}
            fieldParty={placements.map(p => {
              const a = tenderItems.find(x => x.id === p.awakenedId);
              return a ? { awakenedId: a.id, name: a.name, marching: !!(p as any).marchPath } : null;
            }).filter(Boolean) as { awakenedId: number; name: string; marching: boolean }[]}
            onFetchSeed={handleFetchSeed}
            onHoldSeed={handleHoldSeed}
            tile={tile}
            standing={standing}
            tileBuildings={buildings.filter(b => b.tileId === tile.id)}
            energy={energy}
            onClose={() => { setWgTileId(null); }}
            onChooseBuilding={(def) => {
              setSelectedBuilding(def);
              setPendingTile(tile.id);
              setSelectedBuilders([]);
              setWgTileId(null);
            }}
            onDemolish={async (buildingId) => {
              try {
                await api.demolishBuilding({ buildingId });
                const rb = await api.getBuildings();
                setBuildings(rb.buildings);
                onUpdate();
                showHexNotice("The building comes down. The hex keeps the ground it stood on.");
              } catch (e) {
                showHexNotice(e instanceof Error ? e.message : "The building would not come down.");
              }
            }}
            onClaimSpark={tile.spark ? () => { setWgTileId(null); void handleSparkClick(tile.id); } : undefined}
          />
        );
      })()}
      {/* The patrol bar — while a road is being laid (War-Ground,
          2026-10-16): the road's state and its settling controls,
          thumb-reachable at the screen's foot. */}
      {patrolSettingFor !== null && (() => {
        const who = tenderItems.find(a => a.id === patrolSettingFor);
        const existing = placements.find(p => p.awakenedId === patrolSettingFor);
        const settle = async (tileIds: number[], msg: string) => {
          try {
            await api.setPatrol({ awakenedId: patrolSettingFor, tileIds });
            setPatrolSettingFor(null);
            setPatrolDraft([]);
            await refreshMarching();
            showHexNotice(msg);
          } catch (e) {
            showHexNotice(e instanceof Error ? e.message : "The patrol could not be set.");
          }
        };
        return (
          <div className="patrol-bar" ref={patrolAnchor.ref}
            style={{ left: `${patrolAnchor.xPct ?? 50}%`, top: `${patrolAnchor.yPct ?? 92}%` }}>
            <span className="patrol-bar-label">🚶 Laying {who?.name ?? "the warden"}'s patrol — tap hexes ({patrolDraft.length}/8)</span>
            <button className="stance-btn" disabled={!patrolDraft.length}
              onClick={() => void settle(patrolDraft, "The patrol is set. The road will be walked, out and back, until the warden is called in.")}>
              ✓ Set patrol
            </button>
            <button className="stance-btn" disabled={!patrolDraft.length} onClick={() => setPatrolDraft(d => d.slice(0, -1))}>↩ Undo</button>
            {existing?.patrolPath && (
              <button className="stance-btn" onClick={() => void settle([], "The patrol is called in — the warden stands home again.")}>🛑 End patrol</button>
            )}
            <button className="stance-btn" onClick={() => { setPatrolSettingFor(null); setPatrolDraft([]); }}>✕ Cancel</button>
          </div>
        );
      })()}
      {/* MARCHING ISLANDS (Nigel, 2026-11-09): the island
          quote stands in the march bar's own furniture — the
          road traced on the map, the pace and the price
          spoken here, one Confirm to give the order, as a
          march is quoted. */}
      {islandQuote && (() => {
        const who = tenderItems.find(a => a.id === islandQuote.awakenedId);
        const mins = islandQuote.totalMinutes;
        const roadTime = mins >= 120 ? `about ${Math.round(mins / 6) / 10} hours` : `about ${mins} minutes`;
        return (
          <div className="patrol-bar island-quote-bar" style={{ left: "50%", top: "92%" }}>
            <span className="patrol-bar-label">🏝️ {who?.name ?? "The island"}'s island — {islandQuote.groupSize} {islandQuote.groupSize === 1 ? "tile" : "tiles"}, {islandQuote.steps} {islandQuote.steps === 1 ? "hex" : "hexes"} at a hex per {islandQuote.minutesPerHex} min · ⚡{islandQuote.energy} · {roadTime} on the road</span>
            <button type="button" className="stance-btn" onClick={() => { void (async () => {
              const q = islandQuote;
              try {
                const res = await api.orderIslandMarch({ awakenedId: q.awakenedId, tileId: q.tileId });
                setIslandQuote(null);
                setIslandMarchFor(null);
                showHexNotice(`The island is on the march — ${res.groupSize} ${res.groupSize === 1 ? "tile" : "tiles"}, ${res.steps} hexes at a hex per ${res.minutesPerHex} minutes. It drifts the whole road; halt it from ${who?.name ?? "its"} orders wheel to turn it home.`);
                await refreshMarching();
              } catch (err) {
                showHexNotice(err instanceof Error ? err.message : "The island march was refused.");
                setIslandQuote(null);
              }
            })(); }}>✓ March the island</button>
            <button type="button" className="stance-btn" onClick={() => { setIslandQuote(null); setIslandMarchFor(null); }}>✕ Cancel</button>
          </div>
        );
      })()}
      {/* Spark claim animation */}
      {sparkAnimation && (
        <div className={`spark-animation ${sparkAnimation.phase}`}>
          <svg className="glyph-svg large" viewBox="0 0 60 24" width="120" height="48">
            <path d="M14,20 Q10,14 14,8 Q16,4 14,2 Q20,4 22,10 Q24,6 22,2 Q28,6 26,12 Q25,16 28,18 L60,18" fill="none" stroke="#ff6600" strokeWidth="2" opacity="0.95"/>
            <path d="M18,20 Q16,16 18,12 Q20,14 19,17" fill="none" stroke="#ff6600" strokeWidth="1.2" opacity="0.7"/>
            <circle cx="22" cy="14" r="2" fill="#ff6600" opacity="0.6"/>
          </svg>
          <div className="spark-text">Fire found!</div>
        </div>
      )}
      {/* THE TERRAIN CURTAIN (Nigel, 2026-12-05): his little
          meteor crosses the bar while the terrain loads
          behind — the reckoning stands with the hooks above.
          The meteor is his meteor-rain gif, the seed's own
          face, turned to travel the bar. Portalled to the
          body so it covers the whole screen, frame furniture
          and all; over the void stand only the Awokin title
          (FrontTitle, the title face's own treatment) above
          the bar — nothing else, at his word. */}
      {curtainOn && !curtainGone && createPortal(
        <div className={`terrain-curtain${curtainLifted ? " lifting" : ""}`} role="status" aria-label="The terrain is loading">
          <FrontTitle />
          <div className="terrain-curtain-barwrap">
            <div className="terrain-curtain-track" />
            <div className="terrain-curtain-fill" style={{ width: `${curtainProgress * 100}%` }} />
            <span className="terrain-curtain-meteor" style={{ left: `${curtainProgress * 100}%` }}>
              <img src={meteorGif} alt="" aria-hidden="true" />
            </span>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
