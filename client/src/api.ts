import type { FallingBrickFlight } from "./fallingBrickLaw";
import { movementSocket, SOCKET_ORDER_ACTIONS } from "./movementStream";
import { orderPrediction } from "./orderPrediction";
export type { FallingBrickFlight, FallingBrickKind } from "./fallingBrickLaw";

// Standalone API client: fetch() against the Express REST endpoints.
// Method names and request/response shapes match the original action module
// one-to-one, so the UI code is untouched apart from imports.

// The choosable/fileable layer categories. Aura is gone (fix list #9,
// Nigel 2026-10-13: 'just remove the aura pool, it became assets') —
// legacy aura layers in old compositions still render (the renderers
// read category as a runtime string), they just can't be filed or
// chosen anymore.
export type Category = "background" | "arms" | "body" | "aspect" | "head";
export type Rarity = "common" | "uncommon" | "rare" | "mythic";
export type Collection = "tender" | "workshop";

export interface LayerRef {
  source_id: string;
  name: string;
  category: Category;
  rarity: Rarity;
  power: number | null;
  toughness: number | null;
  imageUrl?: string | null;
}

export interface Asset {
  id: number;
  name: string;
  category: Category;
  rarity: Rarity;
  power: number | null;
  toughness: number | null;
  element?: string | null;
  image_url: string;
  mime_type: string;
  created_at: string;
}

export interface Awakened {
  id: number;
  name: string;
  image_url: string;
  layers: LayerRef[];
  base_power: number;
  base_toughness: number;
  power: number;
  toughness: number;
  empowerment: number;
  story_count: number;
  field_born: number;
  iteration: number;
  collection: Collection;
  owner_name: string;
  minted_name?: string | null;
  flavor_text: string;
  created_at: string;
  experience?: number;
  level?: number;
  stat_points?: number;
  bonus_power?: number;
  spent_power?: number;
  spent_toughness?: number;
  bonus_toughness?: number;
  xp_current?: number;
  xp_next?: number;
  xp_progress?: number;
  xp_into_level?: number;
  xp_for_next_level?: number;
}

/** A story a Tender has told one of their Awoken. Personal by default;
 *  sentAt is set only when the Tender chose to send it to Discord. */
export interface AwokenStory {
  id: number;
  storyText: string;
  createdAt: string;
  sentAt: string | null;
}

/** One edge work on a hex border (War-Ground, Nigel 2026-10-15):
 *  kind wall / thorns / ward / rune, stored server-side under its
 *  canonical edge (q, r, dir) — a shared border is ONE work. Barrier
 *  works (wall, ward) carry hp/maxHp; runes carry their runeKind. */
/** A piece of the Hex Building System's construction, as
 *  getTerritory serves it: its construction record (verts —
 *  plate-plane vertices), its FOOTPRINT (a polygon in axial map
 *  coordinates — for walls and doors, the edge's two ends), and
 *  its DERIVED protection: true only while every hex beneath
 *  the footprint is the Tender's own un-cursed ground. */

/* THE BUILD SYSTEM, FIRST PUSH (Nigel, 2026-12-26): snap pieces,
   wood/stone, alchemy shrine, forests, mail, homes. */
export interface SnapPiece {
  id: number; buildingId: number | null; kind: string; skin: string;
  gx: number; gy: number; level: number; rot: number; state: string; progress: number;
  costWood: number; costStone: number; fillEighths: number; datumEighths: number;
  footprint: { i: number; j: number; top: number; tileId: number }[];
  territories: number[]; builderId: number | null; doorOpen: boolean;
  stability?: number; stabilityColour?: "green" | "yellow" | "red"; distanceTiles?: number;
}
export interface SnapBuilding {
  id: number; name: string; skin: string; datumEighths: number; cells: number;
  kind: string; level: number; enclosed: boolean; roofed: boolean; isHome: boolean;
  capacity: number; residents: { awakenedId: number; name: string }[]; permitted: number[];
  rooms: number; nests: number; isChief: boolean; hallBenefitsActive: boolean;
  functions: { key: string; piece: string; label: string; grants: string; count: number; present: boolean }[];
  hallChecklist: { key: string; label: string; ok: boolean; detail: string }[];
  hallMissing: string[];
  storeWood: number; storeStone: number; upkeepPaidUntil: number;
  upkeepCost: { wood: number; stone: number }; pieces: SnapPiece[];
}
export interface SnapBuildState {
  purse: { wood: number; stone: number; darkMatter: number };
  skins: string[]; costs: Record<string, { wood: number; stone: number }>;
  buildings: SnapBuilding[]; loosePieces: SnapPiece[];
  trees: { id: number; i: number; j: number; tileId: number; growth: number; state: string; mature: boolean }[];
  mail: { id: number; senderName: string | null; wood: number; stone: number; note: string; claimed_at: number | null }[];
  party: { awakenedId: number; name: string }[];
  flatten?: { id: number; mode: string; datumEighths: number; workEighths: number; appliedEighths: number; builderId: number | null; state: string }[];
}
export interface SnapQuote {
  ok: boolean; reason?: string; wood: number; stone: number; purifiedTouch?: number; fillEighths: number;
  datumEighths: number; gapEighths: number;
  territories: { tileId: number; q: number; r: number; claimed: number }[];
  shortfall: { wood: number; stone: number };
  support?: { ok: boolean; verdict: string; colour: "green" | "yellow" | "red"; stability: number; distanceTiles: number | null; via?: string; reason?: string };
}
export interface BuildPiece {
  id: number;
  kind: "triangle" | "square" | "wall" | "door" | string;
  pieceKey: string;
  verts: [number, number][];
  footprint: [number, number][];
  protected: boolean;
  /** THE STONE CAST (2026-10-28): the piece's hit points (100
   *  at its raising), its rise's state and height, the lead
   *  builder who began it, and the plane it stands on. */
  hp?: number;
  maxHp?: number;
  state?: "rising" | "standing" | "cemented" | "settling" | string;
  frac?: number;
  leadId?: number | null;
  z?: number;
}

/** A MOON SHROOM standing on the land (Nigel, 2026-11-10),
 *  as getTerritory serves it: the tile it grows on, which of
 *  Nigel's three artworks sprouted (1..3), how far out of the
 *  ground it stands (growth 0..1; 1 is twice a bastion's
 *  height), the energy its channels have paid into it, what
 *  cutting it would yield right now, and the Awoken presently
 *  channelling it. */
export interface MoonShroom {
  id: number;
  tileId: number;
  variant: number;
  growth: number;
  invested: number;
  harvestYield: number;
  fullGrown: boolean;
  channelers: number[];
}

/** A RUNE standing on the land (Nigel, 2026-11-10), as
 *  getTerritory serves it: the tile it rises on, how far its
 *  rising stands (progress 0..1; 1 is its full height, 2/3 a
 *  bastion's), the energy its channels have paid into it,
 *  whether it stands complete (its blessing awake — Shadow
 *  Matter falls richer on this land), and the Awoken
 *  presently channelling it. */
export interface RuneStanding {
  id: number;
  tileId: number;
  progress: number;
  invested: number;
  complete: boolean;
  channelers: number[];
}

/** THE SHRUB as the land serves it (Nigel, 2026-11-10):
 *  the tile it stands on, how far out of the ground it
 *  stands (0..1; 1 full-grown, a third of a Tender tall),
 *  the health it stands at (15 at its full measure),
 *  whether a watering still runs on it, its count of
 *  living bramble nodes (the nodes themselves ride the
 *  defence-works serving, drawn by the face's thicket
 *  flipbook), and the Awoken presently channeling it. */
export interface Shrub {
  id: number; tileId: number; growth: number; hp: number; maxHp: number;
  fullGrown: boolean; watered: boolean; nodes: number; channelers: number[];
}

/** THE DARK'S BUILDING as the land serves it (Dark
 *  Builds, Nigel, 2026-11-20): the Root's standing — the
 *  tile it stands on and the health it stands at — and
 *  its tendril chain, tile by tile, each with its health
 *  and whether it has been cut off and is withering. The
 *  face draws them from this; their numbers live on the
 *  tiles' click cards, never on the surface. */
export interface DarkGrowth {
  root: { id: number; tileId: number; hp: number; maxHp: number } | null;
  tendrils: { id: number; tileId: number; hp: number; maxHp: number; withering: boolean }[];
}

/** A Written Light working standing on the land (the Grimoire):
 *  a ward on an edge (edgeKey/q/r/dir) or a rune on a floor
 *  (tileId). Its numbers were snapshotted from the book at the
 *  cast. */
export interface MapWorking {
  id: number; spellKey: string; engine: string;
  kind: "ward" | "rune" | "binding" | "spell"; hue: string;
  tileId: number | null; edgeKey: string | null;
  q: number | null; r: number | null; dir: number | null;
  nums: Record<string, number>;
  hp: number; stops: number; charges: number;
  pour: number; maxHp: number;
}

export interface TerritoryTile {
  id: number;
  q: number;
  r: number;
  element: "tide" | "sky" | "stone" | "root" | "neutral" | "fire";
  cursed: number;
  spark: number;
  building: string | null;
  lastPassiveAt?: string | null;
  height?: number;
  /** CUT AND LEVITATE (2026-12-06): the settled rubble
   *  standing on this hex, in whole tray-levels — the hill a
   *  thrown peak left where it shattered. The voxel face adds
   *  it over the tile's own stack; it stands on cursed ground
   *  too, where nothing else is drawn. */
  rubbleHeight?: number;
  curseHp?: number | null;
  /** THE WORM'S SCAR seed (Nigel, 2026-12-16). */
  wormScar?: number;
  curseMaxHp?: number | null;
  /** The Seed-Calm (Nigel, 2026-10-17): present when a held
   *  seed's calm covers this tile — the level the curse is
   *  (or would be) reckoned at here: its ring from the seed. */
  calmLevel?: number | null;
  /** THE LIGHTING SYSTEM (2026-10-26): this tile's light
   *  level as the server reckons it from the standing
   *  sources — 0 dark · 1 faint · 2 fighting. The map
   *  renders exactly this light and computes none. */
  light?: number;
  /** The terrain attunement bank, as getTerritory serves it: which
   *  element is pressing this tile, and how full its 10-point bank is.
   *  Both absent/null until a company or a turned shrine first pours. */
  attunePoints?: number | null;
  attuneElement?: string | null;
  /** TERRAIN MIXING (Nigel, 2026-10-25): the tile's per-element
   *  ledger, as getTerritory serves it — points of sky (his Air),
   *  stone (Rock), tide (Water) and root the tile holds at once.
   *  The map stacks his four textures on the hex's face, each at
   *  the opacity of its line (points / 10). Cursed ground serves
   *  all zeros; an untouched ledger stands all zeros too, and the
   *  hex then draws its tray face as it always did. */
  mix?: { sky: number; stone: number; tide: number; root: number } | null;
  /** Stored tiny columns as the snapshot serves them
   *  (smooth-running Build 3): lattice address, offset,
   *  stored thickness, server-reckoned readiness, and
   *  the terraform mark when one stands. The column's
   *  four-element bank and placer standing stay
   *  server-side — no seat read them from the snapshot.
   *  Absent/null = born level. */
  columns?: { i: number; j: number; offset: number; ready: boolean; bottom?: number; mark?: "raise" | "mine" | "purify" | "sprig" | null; markOrder?: number | null; markElement?: string; purified?: 1; phantom?: number; eighths?: number }[] | null;
  /** CURSED FRONTIER RINGS (Nigel, 2026-12-15): >0 when this
   *  tile's columns are the frontier's generated relief —
   *  mountains, plains and river valleys dealt server-side
   *  in rings beyond purified ground. A cursed tile carrying
   *  the stamp serves its relief columns (above) so the seat
   *  can draw the small cursed hexes at their true heights;
   *  purifying it reveals the same columns as clean land.
   *  Absent/0 = never generated (old flat curse, or a hand's
   *  shaping, which the generator never touches). */
  frontierRelief?: number;
  /** Whole-tile rise bank, Root/Tide/Air/Rock only. */
  riseBank?: { root: number; tide: number; sky: number; stone: number } | null;
  /** Terraforming trays (Nigel, 2026-10-15): the hex's stack as the
   *  server settles it — sealed trays, the growing tray's points,
   *  the TOP tray's stage (what the tile renders) and HP, and the
   *  whole stack's power. height (above) is the total tray count. */
  traysSealed?: number;
  growPoints?: number;
  trayStage?: number;
  topHp?: number;
  stackPower?: number;
  /** The Building System (Nigel, 2026-10-19): the tile's plane
   *  (0 ground, 1 floating isle) and its creation state — the
   *  stage now filling (0 natural, 1 coalesce, 2 weave, 3 branch,
   *  4 fire, 5 finished), its fill in pours of 10 up to 30, the
   *  chosen branch/finish, the fire finish's marks, the sealed
   *  charge, and the terrain-bank points this tile has paid. */
  z?: number;
  buildStage?: number;
  buildPoints?: number;
  buildBranch?: string | null;
  buildFinish?: string | null;
  baked?: number;
  lowered?: number;
  buildCharge?: number;
  bankPaid?: number;
  /** PASSIVE LIVES REMAINDER (Nigel, 2026-12-10): founding=1
   *  a territory still building (only its placed base
   *  columns draw; no attunement until complete);
   *  waterLevel standing lake water in hexes over the crown. */
  founding?: number;
  waterLevel?: number;
}

/** A placement's strike in the living homeland battle, served
 *  by getTerritory in the weaponStrike record's own shape,
 *  extended (the Token Strip, 2026-10-23): the map draws its
 *  projectiles from these — the engine's strikes, never a
 *  second simulated fight. fromQ/fromR and toQ/toR are the
 *  free points the striker and the dark stood on at the
 *  striking. */
export interface HomelandStrike {
  /** "placement" — an Awoken's struck blow; "dark" — a dark
   *  thing's bite, witnessed by the projectile rendering
   *  fix (2026-10-27): fromTileId is the dark's tile and
   *  awakenedId the placement it bit, or 0 when it bit the
   *  Tender himself. */
  id: number; kind: "placement" | "dark";
  tileId: number; wandererId: number; awakenedId: number; fromTileId: number;
  fromQ: number; fromR: number; toQ: number; toR: number;
  at: number; hit: boolean; dmg: number; felled: boolean;
  /** The striker's dominant element, as the referee reckoned
   *  it (absent only from a server older than the tint). */
  element?: string;
  /** THE FLIGHT LAW (Nigel, 2026-11-07): the striking
   *  placement's level, served by the referee beside the
   *  tint — the map paces and sizes her shard by it (with
   *  her parts, which the page already holds, for her march
   *  pace). Absent on the dark's blows and from a server
   *  older than the law; the map defaults it to 1. */
  level?: number;
  /** BRICK (Nigel, ruled 2026-10-27, amended 2026-11-10):
   *  the blow was a raised brick — the map flies Nigel's
   *  brick art on the stone road instead of the matter
   *  shard. Absent from every other blow. */
  brick?: boolean;
  /** BLUEPRINT EFFECTS: graphed Launch/Attack style/trail/burst. */
  fx?: { style: string; trail: number; burst: number };
}

/** A fall of Shard Rain on the homeland, served by
 *  getTerritory (the rain's witness, 2026-11-03): the sky
 *  opened over tileIds at `at`, rolling `pool` over `foes`
 *  of the dark. The map draws Nigel's drawn rain
 *  (shard-rain.gif) over the covered ground for the fall's
 *  moment — the Table's rainFalls, carried home. A fall is
 *  served only where the dark truly stood: empty ground
 *  writes no fall. */
export interface HomelandRainFall {
  id: number; at: number; tileIds: number[]; pool: number; foes: number;
}

export interface FieldPlacement {
  id: number;
  awakenedId: number;
  /** The creature's GIVEN name, served by the server on the
   *  placement itself (getTerritory joins it once, at the
   *  source — the way the Table's cards carry their name).
   *  Homeland surfaces read the name from here, never by
   *  joining the placement into another list in the browser. */
  name: string;
  /** THE STONE CAST's gate, served with the field: this
   *  Awoken's Rock (Stone) element sum. The building ability
   *  tab lives on a placement whose stone is at least 2. */
  stone?: number;
  /** THE ABILITIES SECTION's sums, served with the field
   *  (2026-10-29): this Awoken's full element sums, counted
   *  the parts' way. The wheel's Abilities section pulls the
   *  abilities these sums qualify for out of the registry
   *  (client/src/abilities.ts); the server judges every cast
   *  itself, at its own door, by the registry's twin table. */
  elements?: Record<ElementName, number>;
  /** The Awoken's level, served beside the sums (the
   *  island-march gate — level above 3 — reads it at the
   *  wheel; the server judges it again at its own door). */
  level?: number;
  /** CUT's GATE, served beside the sums (2026-12-06): the
   *  Awoken's POWER and its ASPECT's level (0 = no aspect
   *  worn). The wheel offers the Cut door only when both
   *  stand at the gate; the server judges again at its own
   *  door regardless, in plain words. */
  power?: number;
  aspectLevel?: number;
  tileId: number;
  placedAt: string;
  lastMovedAt: string;
  stance: "attack" | "defense" | "binding";
  /** Marching layer: patrol road (tile ids, raw JSON from the server) + march start (ms). */
  patrolPath?: string | null;
  patrolSince?: number | null;
  /** The march: road (tile ids, origin first) + begin/arrival hours (ms). */
  marchPath?: string | null;
  marchSince?: number | null;
  marchEnds?: number | null;
  /** Follow the Tender (2026-10-19): 1 when this Awokin musters
   *  to the Tender's ring whenever the field is read. */
  follow?: number;
  /** FREE STANDING POINT (Nigel, 2026-10-23): the exact spot
   *  this figure stands on, in fractional axial coordinates —
   *  THE position, not an override: the render stands the
   *  figure here, never on a fixed offset of its tile. */
  posQ?: number | null;
  posR?: number | null;
  /** The figure's standing wounds, as the living battle left
   *  them (field_placements.hp; null = never reckoned, whole
   *  at her toughness). Read by the heal targeting since the
   *  battle mirror — the wound map's only writer — retired
   *  (the Token Strip, 2026-10-23). */
  hp?: number | null;
  /** The free point the march in flight will stand on when
   *  it lands (fractional axial); null = it lands on its
   *  destination's centre point. */
  marchPosQ?: number | null;
  marchPosR?: number | null;
  /** The patrol's stored destination point (fractional
   *  axial): where the patrol stands at its road's far end. */
  patrolPosQ?: number | null;
  patrolPosR?: number | null;
}

/** A marching island, served with the land (Marching
 *  Islands, 2026-11-09): the group's snapshotted tiles, its
 *  road, and its DRIFTED anchor at the serving read — a
 *  fractional hex, between hexes while the march lives. The
 *  map draws the group at the drift and traces the road. */
export interface IslandMarchView {
  id: number;
  awakenedId: number;
  tileIds: number[];
  road: { q: number; r: number }[];
  anchorQ: number;
  anchorR: number;
  originQ: number;
  originR: number;
  destQ: number;
  destR: number;
  minutesPerHex: number;
  since: number;
  ends: number;
}

/** One Awoken's brick stand, served with the land (Brick,
 *  Nigel 2026-10-27 / 2026-11-10): how many bricks hover
 *  above it, how many its Rock can hold, and whether another
 *  is rising now (nextAt is when that brick completes). Only
 *  fielded Awoken who qualify stand here; a stand at zero
 *  with nothing rising is not served at all. */
export interface BrickStandView {
  awakenedId: number;
  hovering: number;
  capacity: number;
  raising: boolean;
  nextAt: number | null;
}

/** One peak held aloft, served with the land (Cut and
 *  Levitate, Nigel 2026-12-06): the Awoken holding it, the
 *  tile it stands on, the stack it was severed from, and its
 *  weight in hex-worths. The seat draws it hovering above its
 *  holder; the upkeep that holds it is the server's clock,
 *  never the client's. */
export interface LevitationView {
  id: number;
  awakenedId: number;
  holderTileId: number;
  sourceTileId: number;
  hexWorths: number;
  element: string;
  cutAt: number;
}

/** A landed peak's flight, served briefly after the landing
 *  (Cut and Levitate, 2026-12-06): from the holder's tile to
 *  the landing tile, at the moment the server judged it, and
 *  whether it was thrown or fell unpaid. The seat flies it
 *  once, as a body, and shatters it where it lands. */
export interface PeakFlightView {
  id: number;
  fromTileId: number;
  toTileId: number;
  at: number;
  hexWorths: number;
  kind: "throw" | "fall";
}

export interface CreditInfo {
  balance: number;
  packPriceCents: number;
  packPriceLabel: string;
  creditsPerPack: number;
  pricePerWakeCents: number;
  checkoutEnabled: boolean;
}

export interface Studio {
  assets: Asset[];
  awakened: Awakened[];
  tender: TenderInfo | null;
  credits: CreditInfo;
  creatorGifts: number;
}

export interface TenderInfo {
  code: string;
  tenderName: string | null;
  email?: string | null;
}

export interface TenderLeaderboardEntry {
  code: string;
  tenderName: string | null;
  displayName: string;
  createdAt: string;
  awokenCount: number;
  ownerKey: string;
  energy: number;
  wakeBalance: number;
}

export interface WakeCodeEntry {
  code: string;
  createdAt: string;
  status: "unused" | "redeemed" | "revoked";
  redeemedByName: string | null;
  redeemedAt: string | null;
}

export interface StripeConfig {
  configured: boolean;
  testMode: boolean;
  publishableKey: string | null;
  packPriceCents: number;
  creditsPerPack: number;
  packPriceLabel: string;
}

/** The five elements of the canonical palette (see client/src/palette.ts). */
export type ElementName = "root" | "tide" | "sky" | "stone" | "fire";

/** The UI theme: the canonical element palette, stored server-side and
 *  tweakable from the UI Workspace's Elements section. */
export interface UITheme {
  elementColors: Record<ElementName, string>;
}

/** Terrain stage art the creator has uploaded: element → stage → image
 *  URL. Only filled slots appear; every other (element, stage) renders
 *  the bundled provided art (see client/src/terrainArt.ts). */
export type TerrainArtMap = Partial<Record<string, Partial<Record<number, string>>>>;

/** Enemy art resolution from the UI Workspace (see client/src/enemyArt.ts):
 *  per enemy name, the uploaded sprite currently LIVE ({ url, spriteId }),
 *  or null when the bundled art is live. `selection` is the creator's pin
 *  map: sprite id = that upload pinned, 0 = bundled pinned, absent = the
 *  latest upload is live by default. */
export type EnemyArtMap = Partial<Record<string, { url: string; spriteId: number } | null>>;
export type EnemySelection = Record<string, number>;
export type CardBorderFitName = "hug" | "morning";
export interface CardBorderState {
  imageUrl: string | null;
  fit: CardBorderFitName | null;
  selection: { kind: "none" | "birth" | "upload"; id?: string };
  birthFit: CardBorderFitName;
  uploads: { id: string; name: string; imageUrl: string; fit: CardBorderFitName }[];
}

export type GrimoireGlyphSort = "ward" | "rune" | "binding" | "spell" | "unsorted";
/** THE PARTY (Nigel, 2026-10-20; built 2026-10-21): one
 *  face of the party read — a creature as its card carries
 *  it (art, given name, strength), standing either in the
 *  party (members) or in the deck it is drawn from. */
export interface PartyFace {
  awakenedId: number;
  name: string;
  imageUrl: string;
  power: number;
  toughness: number;
  level: number | null;
}

/** THE INVENTORY (the drop table, ruled 2026-10-23;
 *  built 2026-10-25): the travelling inventory as the
 *  server serves it — every stack named and counted, the
 *  shard count broken out for the forge control. */
export interface PackView {
  stacks: { key: string; name: string; kind: "shard" | "reagent" | "relic" | "potion"; qty: number }[];
  shardCount: number;
}

/** THE WARDING as the land serves it (Dark Builds, Build 2,
 *  Nigel, 2026-11-20): whether the warding stands, the
 *  tender's own Curse Veil while one stands, and the land's
 *  KEPT tiles — the face draws a quiet sheen on those, and
 *  nothing else is spoken on the surface. */
export interface WardingView {
  raised: boolean;
  veil: { level: number; until: number } | null;
  keptTileIds: number[];
}

/** THE BREWING SHELF as the bag serves it (Dark Builds,
 *  Build 2): the eight draught families at their three
 *  strengths, each with its recipe lines and what the bag
 *  holds against them — plain names and strength words
 *  only. */
export interface AlchemyView {
  families: {
    key: string; name: string;
    strengths: {
      key: string; word: string; itemKey: string; canBrew: boolean;
      lines: { reagent: string; name: string; qty: number; have: number }[];
    }[];
  }[];
}

/** THE PACK (the loot table fix, 2026-10-25): one
 *  standing entry of unclaimed fell drops — on the
 *  homeland, her own; the bag panel serves these with
 *  their faces, and a click claims one. */
export interface LootEntry {
  id: number;
  kind: "energy" | "attunement" | "item";
  itemKey?: string;
  element?: string;
  name: string;
  qty: number;
}

/** A fell's visible moment on the homeland: where the
 *  dark stood (axial) and what sprang out of it, for
 *  the client's flight to the Tender. */
export interface DropEventView {
  at: number;
  fromQ: number;
  fromR: number;
  drops: { kind: "energy" | "attunement" | "item"; itemKey?: string; element?: string; qty: number }[];
}

/** SPELL POINTS (Nigel, 2026-11-03): the standing the
 *  Grimoire's gold button and condensing vial show — points
 *  banked and unspent, pages unlocked, the vial's fed
 *  standing against the next rung's price, and the Shadow
 *  Matter stock the vial drinks from. */
export interface SpellPointView {
  ok: true;
  available: number;
  earned: number;
  spent: number;
  unlocked: string[];
  vialFed: number;
  nextPrice: number;
  nextPoint: number;
  shadowMatter: number;
}


/** SAVED COMPANIES (Nigel, 2026-12-26): named groups that
 *  travel, work and fight together. The leader's face is
 *  the mascot; bonuses are the server's combined-element
 *  reckoning (Keeper measures), spent by the march, the
 *  work pace, the strike referee and the shield roll. */
export interface CompanyFace extends PartyFace {
  element: string;
  fielded: boolean;
}
export interface CompanyBonusesView {
  distinct: number; members: number; elements: string[];
  pace: number; work: number; fight: number; shield: number;
}
export interface CompanyView {
  id: number; name: string; leaderAwakenedId: number | null;
  members: CompanyFace[]; bonuses: CompanyBonusesView;
}
export interface CompaniesView {
  companies: CompanyView[];
  deck: CompanyFace[];
}

export interface PartyView {
  members: PartyFace[];
  deck: PartyFace[];
  /** How wide the party may stand — the party stars'
   *  reckoning (Nigel, 2026-10-22): 3 to start, plus a
   *  spot for every party star held, at its deepened
   *  grant (+1 from the Heart, +2 on a second arm). */
  cap: number;
  size: number;
  level: number;
  /** How many party stars stand held on the wheel. */
  partyLevel?: number;
  /** The abolished levels road — stands at 0 (Nigel, 2026-10-22). */
  levelBonus?: number;
  /** Spots the held party stars grant, summed at their deepened values. */
  musterBonus?: number;
  /** Reinforcements on the road (build 2): mid-battle deck
   *  fills whose timer has not landed — they hold a spot
   *  but do not stand in the ledger yet. `cost` is the ✦ the
   *  road charged, returned whole if the battle ends first. */
  incoming?: { awakenedId: number; name: string; arrivesAt: number; cost: number }[];
  /** Set on a callReinforcement answer (Recovery R6): the
   *  homeland call lands at once (`instant`), while a Table
   *  road — read through this same view's `incoming` —
   *  carries its arrival and price. */
  reinforcement?: { awakenedId: number; name: string; arrivesAt?: number; cost?: number; instant?: boolean };
}

export type GrimoireSpellKind = "ward" | "rune" | "binding" | "spell";
export interface GrimoireGlyph {
  id: string;
  name: string;
  assetKey: string | null;
  imageUrl: string | null;
  sort: GrimoireGlyphSort;
  spellKey: string | null;
  builtin: boolean;
}
export interface GrimoireSpell {
  key: string;
  name: string;
  kind: GrimoireSpellKind;
  engine: string;
  glyphId: string | null;
  cost: number;
  blurb: string;
  numbers: Record<string, number>;
  forms: Record<string, string>;
  builtin: boolean;
}
export interface GrimoireSpellInput {
  key?: string;
  name: string;
  kind: GrimoireSpellKind;
  engine: string;
  glyphId?: string | null;
  cost: number;
  blurb: string;
  numbers: Record<string, number>;
  forms: Record<string, string>;
}
export interface GrimoireState {
  glyphs: GrimoireGlyph[];
  spells: GrimoireSpell[];
  /** The reading Tender's own attunement ledger — the filled
   *  slots standing in each of their pages, by element: a
   *  COUNT of slots per element, eight in all per page
   *  (Nigel, 2026-10-21). Served only to a bound Tender;
   *  absent for the workshop's public read of the book. */
  pageAttunements?: Record<string, Record<string, number>>;
}
/** Every page of the book takes attunement (Nigel's
 *  annotated markup, 2026-10-25 — the widening struck the
 *  old four-engine gate whole, so no mirror of it stands). */
/** The slots a page holds in all, and what filling one
 *  costs — the client mirror of the server's PAGE_SLOTS and
 *  SLOT_COST in grimoire.ts (Nigel, 2026-10-21). */
export const GRIMOIRE_PAGE_SLOTS = 8;
export const GRIMOIRE_SLOT_COST = 4;
/** The Living Wheel (the Starwright, 2026-10-18): the zodiac
 *  graph as the workshop edits it — nodes with their effect
 *  clauses, roads between them, and the clause palette. */
export interface ZodiacFxClause { verb: string; amount: number; el?: string | null }
export interface ZodiacGraphNode {
  id: string; name: string; kind: string; sector: string;
  x: number; y: number; effect: string; syn: string;
  el: string | null; att: number; pool: "tree" | "canopy"; cost: number;
  gate: { el: string; level: number } | null;
  requires: string[]; anyCore: boolean; fx: ZodiacFxClause[];
  /** The v2 wheel's writing (2026-10-22): the class the
   *  star's road is tailored to (never a lock), its god,
   *  its Deepening tier, and its deepened grant text. */
  pathway?: string; god?: string; tier?: string; step?: string; grant?: string;
}
export interface ZodiacGraphData { nodes: ZodiacGraphNode[]; edges: [string, string][] }
export interface ZodiacGraphState {
  graph: ZodiacGraphData;
  palette: { verb: string; label: string; hint: string; hasElement?: boolean }[];
  bespoke: string[];
}
/** The number fields each engine carries — the client mirror of
 *  server/src/grimoire.ts ENGINE_NUMBER_FIELDS (labels + defaults
 *  for the workshop editor and for new spells). */
export const GRIMOIRE_ENGINE_FIELDS: Record<string, { key: string; label: string; def: number }[]> = {
  seal: [
    { key: "riposte", label: "Riposte power (harm answered to the striker)", def: 3 },
    { key: "brightBonus", label: "Extra riposte while an Engine burns", def: 1 },
    { key: "stops", label: "Strikes stopped before the Seal goes out", def: 3 },
    { key: "hp", label: "Health rating (base) — each stopped blow costs the blow's power", def: 6 },
    { key: "hpPerLevel", label: "Extra health per Tender level of the caster", def: 1 },
  ],
  engine: [{ key: "energyPerRound", label: "Energy to its tender each round", def: 1 }],
  standard: [{ key: "strikeBonus", label: "Strike bonus on either hex it divides", def: 1 }],
  trees: [
    { key: "hp", label: "Health rating (base) the Trees take before breaking", def: 8 },
    { key: "brightHpBonus", label: "Extra health while an Engine burns", def: 2 },
    { key: "regrow", label: "Health regrown each round", def: 2 },
    { key: "hpPerLevel", label: "Extra health per Tender level of the caster", def: 1 },
  ],
  beacon: [{ key: "darkBonus", label: "Bonus striking the dark on or beside its hexes", def: 1 }],
  lattice: [
    { key: "pinRounds", label: "Rounds the dark stands pinned", def: 2 },
    { key: "hp", label: "Health rating (base) — pinning a dark costs its power", def: 6 },
    { key: "hpPerLevel", label: "Extra health per Tender level of the caster", def: 1 },
  ],
  blade: [
    { key: "power", label: "Harm to everything on its ground", def: 6 },
    { key: "brightBonus", label: "Extra harm while an Engine burns", def: 1 },
    { key: "charges", label: "Times it springs before it is spent", def: 2 },
  ],
  springblade: [
    { key: "power", label: "Harm to everything on its ground", def: 6 },
    { key: "brightBonus", label: "Extra harm while an Engine burns", def: 1 },
    { key: "charges", label: "Times it springs before it is spent", def: 2 },
  ],
  blades: [
    { key: "power", label: "Harm on each planted hex", def: 3 },
    { key: "brightBonus", label: "Extra harm while an Engine burns", def: 1 },
    { key: "maxTargets", label: "Hexes it may be planted on at once", def: 3 },
  ],
  shard: [
    { key: "minPower", label: "Least power that wakes the Shard", def: 5 },
    { key: "multiplier", label: "Harm = greatest power × this", def: 2 },
  ],
  coil: [
    { key: "energyPerDark", label: "Energy per dark thrown back", def: 1 },
    { key: "energyCap", label: "Most energy one Coil returns", def: 3 },
  ],
  heal: [],
  none: [],
};
export const GRIMOIRE_HUES = ["unaligned", "tide", "sky", "stone", "root", "fire"] as const;

/** FREE ACCESS (Nigel, 2026-12-02): the workshop's view of the
 *  beta free-access event — off with the payment wall up, or on
 *  with the seats an opening has left. */
export interface BetaFreeAccessState {
  on: boolean;
  seatsLeft: number;
  seatsTotal: number;
  event: number;
}

export interface GroveStatus {
  centsAccrued: number;
  dollarsAccrued: string;
  treesPlanted: number;
  perPackCents: number;
  perPackLabel: string;
}

export interface WaitingAwoken {
  awakened: Awakened | null;
  respinsUsed: number;
  respinsRemaining: number;
}

export interface WelcomeStatus {
  welcomeGranted: boolean;
  needsSeed: boolean;
  welcome: WaitingAwoken | null;
  /** The greeted one's id — this Tender's personal guide (Nigel, 2026-10-20). */
  greeterId: number | null;
  freeWake: WaitingAwoken | null;
  freeWakeAvailable: boolean;
  nextFreeWakeAt: string | null;
}

/** THE DOOR (ENTRANCE BUILD 1, 2026-11-01): the entrance
 *  account's standing — the step it stands on, the spell
 *  choice (exactly three, Nigel's names), and the award pool:
 *  the original 20 recorded as theirs, 0 spendable until
 *  Build 2's tutorial sections pay them out. */
export interface EntranceStatus {
  entrance: boolean;
  step: "class" | "spell" | "weapon" | "wake" | "done" | null;
  spellKey: string | null;
  spellChoices: { key: string; name: string; bookName: string; kind: string | null; cost: number | null; blurb: string }[];
  awardPool: number;
  spendableCredits: number;
  classKey: string | null;
  weaponKey: string | null;
  /** THE DISCORD DOOR AMENDMENT (2026-11-08): which door laid
   *  the mark ("discord" for an account claimed through the
   *  Discord door, null for the homeland door), and whether
   *  that account's tutorial still waits at home — the Table's
   *  faces show the home button by the second reading. */
  door?: string | null;
  tutorialHomeWaiting?: boolean;
}

/** THE AWARD ROAD (ENTRANCE BUILD 2, 2026-11-02): the
 *  entrance account's four tutorial sections as the server
 *  has verified them — done, active, the pool remaining, the
 *  spendable credits the sections have paid — plus each
 *  section's live facts for the face's progress lines. Legacy
 *  accounts read entrance: false and no sections, always. */
export interface EntranceRoadState {
  entrance: boolean;
  begun: boolean;
  finished: boolean;
  awardPool: number;
  spendableCredits: number;
  sections: {
    n: 1 | 2 | 3 | 4;
    done: boolean;
    active: boolean;
    progress: {
      navOpened?: string[];
      navTotal?: number;
      ordersGiven?: number;
      ordersTotal?: number;
      battleFought?: boolean;
      beaconStage?: "to-light" | "to-douse" | "to-fight" | "to-relight" | "done";
      spellKey?: string | null;
      spellName?: string | null;
      cast?: boolean;
    };
  }[];
}

// Soft visitor identity: a UUID kept in this browser, sent on every call so
// the server can greet first-timers and pace free wakes. Clearing storage
// starts over — real Tender accounts will replace this one day.
const VISITOR_KEY = "awoken-visitor-id";

export function visitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
    const id = crypto.randomUUID();
    window.localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return `anon-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
}

// Tender account token: minted by /api/claimTender or /api/loginTender, kept
// in this browser's localStorage. Sent on every call; the server resolves
// it to the Tender, or ignores it when absent/invalid.
const TENDER_TOKEN_KEY = "awoken-tender-token";

export function tenderToken(): string | null {
  try {
    const token = window.localStorage.getItem(TENDER_TOKEN_KEY);
    return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
  } catch {
    return null;
  }
}

export function storeTenderToken(token: string): void {
  try {
    window.localStorage.setItem(TENDER_TOKEN_KEY, token);
  } catch {
    /* the browser keeps no secrets */
  }
}

export function clearTenderToken(): void {
  try {
    window.localStorage.removeItem(TENDER_TOKEN_KEY);
  } catch {
    /* the browser keeps no secrets */
  }
}

// THE ROOM SEAT (THE HOMELAND SERVES DISCORD, 2026-10-28): when
// this client stands inside a room, every action call carries
// the seat token; the server then runs the call on the ROOM'S
// LAND with the caller's own account (server/src/rooms.ts).
// Held in memory only — a seat is taken fresh at the door.
let roomSeat: string | null = null;
export function setRoomSeat(token: string | null): void {
  roomSeat = token;
}
export function roomSeatToken(): string | null {
  return roomSeat;
}

// Workshop lock token: minted by /api/workshop/unlock, kept in this
// device's localStorage (the device remembers the unlock — Nigel,
// 2026-12-03). Sent on every call; the server ignores it unless
// the workshop is locked.
const WORKSHOP_TOKEN_KEY = "awoken-workshop-token";

export function workshopToken(): string | null {
  try {
    return window.localStorage.getItem(WORKSHOP_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function clearWorkshopToken(): void {
  try {
    window.localStorage.removeItem(WORKSHOP_TOKEN_KEY);
  } catch {
    /* the device keeps no secrets */
  }
}

export function storeWorkshopToken(token: string): void {
  try {
    window.localStorage.setItem(WORKSHOP_TOKEN_KEY, token);
  } catch {
    /* the device keeps no secrets */
  }
}

// THE FADED WORD (Nigel, 2026-10-19): when the server answers a
// workshop-gated call with its locked word, the token this device
// holds is dead — drop it and raise the event the app shell listens
// for, so the Keeper is offered the unlock on the spot instead of a
// dead "Failed:" line. Tokens once died at every redeploy; since
// 2026-12-03 they are remembered server-side too, so a faded word
// now means the token was locked away or left idle a full year.
export const WORKSHOP_FADED_EVENT = "awoken:workshop-faded";
function noteWorkshopFaded(response: Response, data: { error?: string }): void {
  if (response.status !== 401) return;
  if (!(data.error ?? "").includes("workshop is locked")) return;
  clearWorkshopToken();
  try {
    window.dispatchEvent(new CustomEvent(WORKSHOP_FADED_EVENT));
  } catch {
    /* no window, no word */
  }
}

function throwApiError(response: Response, data: { error?: string }): never {
  throw Object.assign(new Error(data.error ?? `Request failed (${response.status}).`), { status: response.status });
}


// A truncated or empty reply (a deploy swap mid-answer, a
// dropped connection under write load) once surfaced raw
// as "Unexpected end of JSON input" in a popup (Nigel,
// 2026-12-17). Parse by hand: a broken body becomes one
// plain, retryable word — refresh loops ask again on
// their next beat, and no mutation is ever silently
// retried here (the server may have done the work).
async function readApiJson(response: Response): Promise<{ error?: string }> {
  const text = await response.text().catch(() => "");
  if (!text) throw Object.assign(
    new Error("The land did not answer — try again in a moment."),
    { status: response.status, retryable: true });
  try { return JSON.parse(text) as { error?: string }; }
  catch {
    throw Object.assign(
      new Error("The land's answer was cut short — try again in a moment."),
      { status: response.status, retryable: true });
  }
}

// ORDERS NEVER HANG SILENT (Nigel, 2026-12-19: "often
// when selecting land tiles i get messages saying the
// land did not respond"): a post once carried no timeout
// at all, so a request queued behind a busy server — or
// dropped mid-flight — hung until the connection itself
// gave up and answered empty ("The land did not
// answer"). Every post carries a clock: reads get longer
// (the loop asks again next beat) and ride low fetch
// priority so an order given in the same breath jumps the
// browser's queue ahead of the polls.
//
// ORDER RECEIPTS (Nigel, later that day, his screenshot:
// "The order did not reach the land in time — it may or
// may not have landed; look before giving it again." —
// "doesn't give confidence game running smoothly"):
// the guessing is over. Every order is minted a mark
// once, for that one giving, and the server keeps a
// receipt under it: the order runs once, and its outcome
// — landed, or the refusal — is stored. If the answer is
// slow, cut short, or lost, this client no longer
// abandons the order to uncertainty: it asks the receipt
// (a light ask the busy land can still answer), and if
// the land never received the order it gives the SAME
// marked order again, which the receipt makes safe — it
// can land once only. The giver hears a plain refusal
// only when the land truly refused, or a plain truth
// about where the order stands; "may or may not" is gone
// except where a server died mid-order, which the
// receipt itself names honestly.
const READ_ACTIONS = new Set(["getTerritory", "getSeeds", "getIncursions", "passiveLivesTick", "getEnergy", "getTenderExp"]);
const isReadAction = (name: string): boolean => READ_ACTIONS.has(name) || /^get[A-Z]/.test(name);

function mintOrderId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch { /* fall through to the hand-minted mark */ }
  return `o-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;
}

const apiHeaders = (orderId?: string): Record<string, string> => ({
  "Content-Type": "application/json",
  "X-Visitor-Id": visitorId(),
  "X-Workshop-Token": workshopToken() ?? "",
  "X-Tender-Token": tenderToken() ?? "",
  "X-Room-Seat": roomSeatToken() ?? "",
  ...(orderId ? { "X-Order-Id": orderId } : {}),
});

async function post<T>(name: string, args: unknown): Promise<T> {
  const body = JSON.stringify(args ?? {});
  if (isReadAction(name)) {
    const ctl = new AbortController();
    const clock = window.setTimeout(() => ctl.abort(), 20000);
    let response: Response;
    try {
      response = await fetch(`/api/${name}`, {
        method: "POST", headers: apiHeaders(), body, signal: ctl.signal,
        ...({ priority: "low" } as RequestInit),
      });
    } catch (e) {
      if ((e as Error)?.name === "AbortError") {
        throw Object.assign(
          new Error("The land did not answer — try again in a moment."),
          { retryable: true });
      }
      throw e;
    } finally {
      window.clearTimeout(clock);
    }
    const data = await readApiJson(response);
    if (!response.ok) noteWorkshopFaded(response, data);
    if (!response.ok) throwApiError(response, data);
    return data as T;
  }

  // An order: one mark, given until the land answers for
  // it. A heavy giving (an upload) gets a longer first
  // patience — aborting it mid-flight helps no one — and
  // every giving gets the full asking span before the
  // client speaks, so a merely busy land is never
  // mistaken for a lost order.
  const orderId = mintOrderId();
  const heavy = body.length > 262144;
  // PREDICTION AT THE TAP (fix 3): a terraform mark rings
  // its columns the moment it is given, before any road
  // answers; the land reconciles or the refusal rolls it
  // back (orderPrediction.ts). Painted here so every mark
  // road — lasso, palette, purify — predicts alike.
  if (name === "terraformMark") {
    const a = args as { mark?: string | null; element?: string; columns?: { tileId: number; i: number; j: number }[] };
    for (const c of a.columns ?? []) {
      const key = `${c.tileId}:${c.i}:${c.j}`;
      if (a.mark) orderPrediction.predictMark(key, a.mark, a.element, orderId);
      else orderPrediction.predictClear(key, orderId);
    }
  }
  // SOCKET ORDERS (fix 3): terraform/loot/company orders
  // ride the movement socket first — instant ack, then the
  // receipt's result. Any doubt falls back to the HTTP
  // door below with the SAME mark, so the order still
  // lands once only. A receipted refusal is the answer,
  // spoken at once, never re-given on either road.
  if (SOCKET_ORDER_ACTIONS.has(name) && body.length < 900_000) {
    try {
      if (await movementSocket.ensure(700)) {
        const outcome = await movementSocket.sendOrder(name, args ?? {}, orderId);
        if (outcome.status >= 400) {
          orderPrediction.rollbackOrder(orderId);
          throw Object.assign(
            new Error((outcome.body as { error?: string })?.error ?? "The land refused that order."),
            { status: outcome.status });
        }
        orderPrediction.confirmOrder(orderId);
        return outcome.body as T;
      }
    } catch (e) {
      const status = (e as { status?: unknown })?.status;
      if (typeof status === "number" && !(e as { retryable?: unknown })?.retryable) throw e;
      // socket doubt: the HTTP door below gives the same mark
    }
  }
  const deadline = Date.now() + (heavy ? 90000 : 45000);
  let lastKnown: "unknown" | "running" | null = null;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const ctl = new AbortController();
    const clock = window.setTimeout(() => ctl.abort(), Math.min(heavy ? 60000 : 10000, remaining));
    try {
      const response = await fetch(`/api/${name}`, {
        method: "POST", headers: apiHeaders(orderId), body, signal: ctl.signal,
        ...({ priority: "high" } as RequestInit),
      });
      const data = await readApiJson(response);
      if (!response.ok) noteWorkshopFaded(response, data);
      if (!response.ok) throwApiError(response, data);
      orderPrediction.confirmOrder(orderId);
      return data as T;
    } catch (e) {
      // A plain refusal from the land is the answer —
      // spoken at once, never re-given.
      const status = (e as { status?: unknown })?.status;
      if (typeof status === "number" && !(e as { retryable?: unknown })?.retryable) {
        orderPrediction.rollbackOrder(orderId);
        throw e;
      }
      // Slow, cut short, or lost: ask the receipt where
      // the order stands before giving it again.
      const receipt = await askOrderReceipt(orderId, deadline);
      if (receipt.state === "done") { orderPrediction.confirmOrder(orderId); return receipt.body as T; }
      if (receipt.state === "failed") {
        orderPrediction.rollbackOrder(orderId);
        throw Object.assign(
          new Error((receipt.body as { error?: string })?.error ?? "The land refused that order."),
          { status: receipt.status ?? 400 });
      }
      if (receipt.state === "interrupted") {
        throw Object.assign(
          new Error("The land was interrupted while carrying that order — look before giving it again."),
          { retryable: true });
      }
      lastKnown = receipt.state === "running" ? "running" : receipt.state === "unknown" ? "unknown" : lastKnown;
      // "unknown": the land never received it — giving the
      // same marked order again is safe. "running": it is
      // being carried — wait, then ask/give again; the
      // receipt answers the retry, never re-runs it.
      await new Promise((r) => window.setTimeout(r, 750));
    } finally {
      window.clearTimeout(clock);
    }
  }
  // The full asking span passed. Speak only what the
  // receipt proved: never received, or still being
  // carried and landing once only.
  throw Object.assign(
    new Error(lastKnown === "unknown"
      ? "That order never reached the land — nothing was done; give it again."
      : "That order is still on its way to the land and will land once only — don't give it again; watch the land."),
    { retryable: true });
}

/** Ask the receipt where a marked order stands. The ask
 *  itself is light — one stored row, no land work — and a
 *  failed ask proves nothing, so it answers "unreached"
 *  and the caller simply gives the marked order again. */
async function askOrderReceipt(
  orderId: string, deadline: number,
): Promise<{ state: string; status?: number; body?: unknown }> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return { state: "unreached" };
  const ctl = new AbortController();
  const clock = window.setTimeout(() => ctl.abort(), Math.min(5000, remaining));
  try {
    const response = await fetch(`/api/order-status?id=${encodeURIComponent(orderId)}`, {
      headers: apiHeaders(), signal: ctl.signal,
      ...({ priority: "high" } as RequestInit),
    });
    if (!response.ok) return { state: "unreached" };
    return await response.json() as { state: string; status?: number; body?: unknown };
  } catch {
    return { state: "unreached" };
  } finally {
    window.clearTimeout(clock);
  }
}

export interface IncursionColumn {
  id: number; kind: "raid" | "siege"; state: "marching" | "arrived";
  size: number; power: number; targetKind: string; targetTileId: number | null;
  targetQ: number | null; targetR: number | null;
  originQ: number; originR: number;
  spawnedAt: number; arrivesAt: number;
  roster: { kind: string; count: number; power: number; hp: number }[];
}
export interface ZodiacNodeView {
  id: string; name: string; kind: string; sector: string;
  x: number; y: number; effect: string; syn: string;
  el: string | null; pool: "tree" | "canopy"; cost: number;
  gate: { el: string; level: number } | null;
  requires: string[]; anyCore: boolean;
  /** The v2 wheel's writing (2026-10-22): tailoring, god,
   *  Deepening tier, step standing, deepened grant text. */
  pathway?: string; god?: string; tier?: string; step?: string; grant?: string;
}
export interface SkillTreeState {
  nodes: ZodiacNodeView[]; edges: [string, string][];
  unlocked: string[]; level: number; pointsPerLevel: number;
  tree: { total: number; spent: number; left: number };
  attunement: Record<string, number>;
  attunementLevels: Record<string, number>;
}

/** One letter in the workshop→tender inbox (ruled 2026-10-20). */
export interface TenderMessage {
  id: number;
  body: string;
  sentAt: number;
  readAt: number | null;
}
export interface TenderInboxState {
  messages: TenderMessage[];
  unread: number;
}

export interface BastionCall {
  id: number; owner_key: string; host_tender_id: number;
  column_id: number | null; seed_id: number | null;
  kind: "bastion" | "ambush" | "siege" | "instance"; state: string; created_at: number;
  join_key: string | null;
}
/** THE BASTION'S FACE (Station 4, Nigel 2026-10-20): the
 *  staging hall, the hand of twenty and its reserve. */
export interface BastionFace {
  awakenedId: number; name: string; power: number; toughness: number;
  element: string | null; level: number | null;
}
export interface BastionView {
  bastion: { seedId: number; tileId: number; level: number; q: number | null; r: number | null } | null;
  staged: (BastionFace & { via: string; stagedAt: number })[];
  hand: { cap: number; ids: number[] };
  reserveIds: number[];
  field: (BastionFace & { tileId: number; follow: boolean; marching: boolean; marchGoal: string | null })[];
  instanceCall: { id: number; joinKey: string | null; createdAt: number } | null;
}
export interface StarSeed {
  id: number; tileId: number; q: number | null; r: number | null;
  level: number; state: "fallen" | "held" | "corrupted" | "first"; defenses: number; tileCursed: boolean;
  /** THE GROWTH CYCLE (2026-10-25): the seed's stage
   *  ("starseed" | "sapling" | "beacon" | "bastion"), the
   *  whole energy it has been fed, and the fed total its
   *  next stage stands at (null at the Beacon and beyond). */
  stage: "starseed" | "sapling" | "beacon" | "bastion";
  fedEnergy: number;
  nextStageAt: number | null;
}
export interface SeedsView {
  seeds: StarSeed[];
  missions: { id: number; seedId: number; phase: string; arriveAt: number; returnAt: number }[];
}
/** The living battle's standing view, as getTerritory serves
 *  it beside the land and setLighthouse answers with it: the
 *  Shadow Matter hoard, the lighthouse's banked protection
 *  (raw ms of light), whether the beacon — the lighthouse,
 *  the first seed's light — stands lit by the Tender's hand,
 *  and the wave intensity the light holds at its weakest.
 *  The beacon switch on every face reads this one record. */
export interface BattleStateView {
  shadowMatter: number;
  protectionBankMs: number;
  lighthouseLit: boolean;
  waveIntensity: number;
  bastionDim?: number;
  /** How long the beacon can burn from the ledger standing
   *  now — the banked minutes alone; the Shadow Matter
   *  cost stands removed until the rebalance (Nigel,
   *  2026-12-23). Shown beside the switch so a gutter is
   *  never a surprise. */
  beaconBurnMs?: number;
  beaconBurnLimit?: "bank" | "shadow" | "none";
}

/** The burn line beside the beacon switch, in plain words. */
export function beaconBurnLine(battle: BattleStateView): string {
  const ms = Math.max(0, battle.beaconBurnMs ?? (battle.protectionBankMs || 0));
  if (ms <= 0) return "No burn left — no banked protection";
  const mins = ms / 60000;
  const span = mins >= 90 ? `${(mins / 60).toFixed(1)} hours` : mins >= 1 ? `${Math.round(mins)} min` : `${Math.max(1, Math.round(ms / 1000))} sec`;
  return `${battle.lighthouseLit ? "Burn left" : "Will burn"}: ${span} — banked minutes`;
}
/** The First Seed's hold (Nigel via Wake, 2026-10-17): the
 *  Starfall Bastion intro's ledger, as the server reckons it. */
export interface FirstSeedEvent {
  seedId: number;
  seedLevel: number;
  /** THE GROWTH CYCLE (2026-10-25): the seed's stage name,
   *  the energy it has been fed, and the fed total the next
   *  stage stands at (null at the Beacon and beyond). */
  seedStage: "starseed" | "sapling" | "beacon" | "bastion";
  fedEnergy: number;
  nextStageAt: number | null;
  tileId: number;
  tileCursed: boolean;
  state: "waiting" | "holding" | "done";
  banked: boolean;
  wavesCleared: number;
  nextWave: number;
  nextWaveAt: number;
  reward: { element: string } | null;
  defenders: { awakenedId: number; hp: number; maxHp: number }[];
}
export interface IncursionsView {
  eye: number; eyeFull: boolean; breakUntil: number; totalSpent: number;
  columns: IncursionColumn[];
}
export interface DarkMatterView {
  id: number; bits: number; state: string; q: number; r: number; z: number;
  updatedAt?: number; fallEndsAt?: number; fallMs?: number;
  fromQ?: number; fromR?: number;
}
export interface LootView {
  id: number; kind: string; itemKey?: string; element?: string;
  qty: number; name: string; q: number; r: number; state: string;
}
export interface FoundingView {
  tileId: number; q: number; r: number; element: string; placed: number; total: number;
}
/** A landed bending effect (Nigel, 2026-12-24): where
 * the element was laid into the world, served so both
 * faces draw it streaming into that ground. */
export interface BendWorkEvent {
  id: number; element: string; awakenedId: number;
  kind: "whim" | "defend"; q: number; r: number; tileId: number;
  columns: { i: number; j: number }[]; laid: number; at: number;
}
export interface PassiveLife {
  placementId: number; awakenedId: number; name: string;
  intent: string; phase: string; carried: number; carriedBrickId?: number | null; carriedBrickElement?: string | null;
  standing: number; power?: number; telekineticBricks?: number; telekineticRange?: number;
  element: string; note: string | null;
  fromQ: number; fromR: number; fromZ: number;
  /** brick-collision deflection point, when the road bends
   *  around a brick's invisible sphere (Nigel, 2026-12-14) */
  viaQ?: number | null; viaR?: number | null; viaZ?: number | null;
  /** carrier collision (Nigel, 2026-12-14): the whole clear
   *  road when the straight leg would mesh through terrain */
  waypoints?: { q: number; r: number; z: number }[] | null;
  toQ: number; toR: number; toZ: number;
  startedAt: number; endsAt: number;
}

/** TELEKINETIC BRICK WORK (Nigel, 2026-12-14, corrected
 *  the same day): one brick in the air, moved by mind —
 *  its stored road nucleus-orbits the Awokin's point of
 *  attention, the focus derived from the arc between its
 *  start and end (never the Tender); the seat draws the
 *  true map brick along it, never spinning the brick
 *  itself. sphereRadius is the brick's invisible
 *  collision sphere, in tiles. */
export interface TelekineticFlight {
  // brickId stands null on a loot flight (the piece is not
  // a brick entity); jobRef names the dark/loot row in the air.
  id: number; brickId: number | null; jobRef?: number | null;
  placementId: number; awakenedId: number;
  intent: string; destKind: string; seq: number; element: string;
  waypoints: { q: number; r: number; z: number }[];
  focus?: { q: number; r: number; z: number } | null;
  chunk?: { id: string; mode: string;
    offset: { q: number; r: number; z: number };
    anchorWaypoints: { q: number; r: number; z: number }[];
    peelAt: number } | null;
  sphereRadius?: number;
  loot?: { kind: string; itemKey?: string; element?: string; qty: number };
  startedAt: number; endsAt: number;
}

export const api = {
  getStudio: () => post<Studio>("getStudio", {}),
  getTableBindCode: () => post<{ ok: true; code: string; expiresAt: string }>("getTableBindCode", {}),
  uploadLayerAsset: (args: { category: Category; imageBase64: string; mimeType: "image/png" }) =>
    post<{ id: number; name: string }>("uploadLayerAsset", args),
  getTerrainArt: () => post<{ art: TerrainArtMap }>("getTerrainArt", {}),
  getEnemyArt: () => post<{ art: EnemyArtMap; selection: EnemySelection }>("getEnemyArt", {}),
  setEnemySpriteSelection: (args: { name: string; spriteId: number | null }) =>
    post<{ ok: true; selection: EnemySelection }>("setEnemySpriteSelection", args),
  getCardBorder: () => post<CardBorderState>("getCardBorder", {}),
  uploadCardBorder: (args: { name: string; imageBase64: string }) =>
    post<CardBorderState>("uploadCardBorder", args),
  setCardBorderSelection: (args: { kind: "none" | "birth" | "upload"; id?: string }) =>
    post<CardBorderState>("setCardBorderSelection", args),
  setCardBorderFit: (args: { target: string; fit: CardBorderFitName }) =>
    post<CardBorderState>("setCardBorderFit", args),
  deleteCardBorder: (args: { id: string }) => post<CardBorderState>("deleteCardBorder", args),
  getGrimoire: () => post<GrimoireState>("getGrimoire", {}),
  uploadGrimoireGlyph: (args: { name: string; imageBase64: string }) =>
    post<GrimoireState>("uploadGrimoireGlyph", args),
  setGlyphSort: (args: { glyphId: string; sort: GrimoireGlyphSort }) =>
    post<GrimoireState>("setGlyphSort", args),
  setGlyphSpell: (args: { glyphId: string; spellKey: string | null }) =>
    post<GrimoireState>("setGlyphSpell", args),
  deleteGrimoireGlyph: (args: { glyphId: string }) => post<GrimoireState>("deleteGrimoireGlyph", args),
  upsertGrimoireSpell: (args: { spell: GrimoireSpellInput }) =>
    post<GrimoireState>("upsertGrimoireSpell", args),
  deleteGrimoireSpell: (args: { key: string }) => post<GrimoireState>("deleteGrimoireSpell", args),
  getZodiacGraph: () => post<ZodiacGraphState>("getZodiacGraph", {}),
  saveZodiacNode: (args: { node: ZodiacGraphNode }) =>
    post<{ ok: true; node: ZodiacGraphNode; graph: ZodiacGraphData }>("saveZodiacNode", args),
  deleteZodiacNode: (args: { id: string }) =>
    post<{ ok: true; removedEdges: number; graph: ZodiacGraphData }>("deleteZodiacNode", args),
  addZodiacEdge: (args: { a: string; b: string }) =>
    post<{ ok: true; edges: number; graph: ZodiacGraphData }>("addZodiacEdge", args),
  deleteZodiacEdge: (args: { a: string; b: string }) =>
    post<{ ok: true; edges: number; graph: ZodiacGraphData }>("deleteZodiacEdge", args),
  resetZodiacGraph: () => post<{ ok: true; graph: ZodiacGraphData }>("resetZodiacGraph", {}),
  uploadTerrainArt: (args: { element: string; stage: 2 | 3; imageBase64: string; mimeType: "image/png" }) =>
    post<{ ok: true; element: string; stage: number; image_url: string }>("uploadTerrainArt", args),
  deleteTerrainArt: (args: { element: string; stage: 2 | 3 }) => post<{ ok: true }>("deleteTerrainArt", args),
  updateLayerAssetStats: (args: { id: number; power: number; toughness: number }) =>
    post<{ ok: true; rarity: Rarity }>("updateLayerAssetStats", args),
  renameLayerAsset: (args: { id: number; name: string }) => post<{ ok: true }>("renameLayerAsset", args),
  deleteLayerAsset: (args: { id: number }) => post<{ ok: true }>("deleteLayerAsset", args),
  moveLayerAsset: (args: { id: number; category: string }) => post<{ ok: true }>("moveLayerAsset", args),
  saveAwoken: (args: { layers: LayerRef[]; imageBase64: string; collection: Collection; ownerName: string }) =>
    post<{ id: number; name: string; iteration: number; empowerment: number; flavor_text: string }>("saveAwoken", args),
  renameAwoken: (args: { id: number; name: string }) => post<{ ok: true }>("renameAwoken", args),
  shareStory: (args: { id: number; story: string }) => post<{ ok: true; storyCount: number }>("shareStory", args),
  getAwokenStories: (args: { id: number }) => post<{ stories: AwokenStory[]; nextPrompt: string | null; nextThread: string | null; nextChapter: number | null }>("getAwokenStories", args),
  sendStoryToDiscord: (args: { storyId: number; cardPngBase64: string }) => post<{ ok: true; sentAt: string }>("sendStoryToDiscord", args),
  getVoiceState: () => post<{ webhookConfigured: boolean; weatherEnabled: boolean; weatherAudioMoods: string[]; lastAnnouncedEndsAt: string | null; currentMood: string; currentReignEndsAt: string }>("getVoiceState", {}),
  setVoiceWeatherEnabled: (args: { enabled: boolean }) => post<{ ok: true; weatherEnabled: boolean }>("setVoiceWeatherEnabled", args),
  postVoiceTestLine: () => post<{ ok: true }>("postVoiceTestLine", {}),
  postWorldNews: (args: { text: string }) => post<{ ok: true }>("postWorldNews", args),
  createDeck: (args: { name: string }) => post<{ id: number; name: string; faceCardId: number | null; cardCount: number }>("createDeck", args),
  listDecks: () => post<{ decks: { id: number; name: string; faceCardId: number | null; cardCount: number }[] }>("listDecks", {}),
  deleteDeck: (args: { id: number }) => post<{ ok: true }>("deleteDeck", args),
  addCardToDeck: (args: { deckId: number; awakenedId: number }) => post<{ ok: true }>("addCardToDeck", args),
  removeCardFromDeck: (args: { deckId: number; awakenedId: number }) => post<{ ok: true }>("removeCardFromDeck", args),
  setDeckFace: (args: { deckId: number; awakenedId: number }) => post<{ ok: true }>("setDeckFace", args),
  getDeckCards: (args: { deckId: number }) => post<{ deck: { id: number; name: string; faceCardId: number | null }; cardIds: number[] }>("getDeckCards", args),
  // DELTA SYNC (smooth-running Build 3): name the tile
  // set already held by its tilesVersion stamp and the
  // answer's tiles are only the changed few (tilesDelta,
  // with removedTileIds and, when membership or order
  // moved, tileOrder); no stamp — or one the server no
  // longer knows — and tiles is the whole land, as ever.
  // Callers that do not merge deltas must not send a stamp.
  getTerritory: (tilesVersion?: string | null) => post<{ tiles: TerritoryTile[]; tilesVersion?: string; tilesDelta?: boolean; removedTileIds?: number[]; tileOrder?: number[]; placements: FieldPlacement[]; buildings: { id: number; type: string }[]; mood: { mood: string; description: string; endsAt: string }; workings: MapWorking[]; tender: { tileId: number; classKey: string; weaponKey: string | null; hp?: number; maxHp?: number; down?: boolean; downUntil?: number | null; fellCount?: number } | null; wanderers: { id: number; tileId: number; kind: string; posQ: number; posR: number; hp: number; maxHp: number; buriedUntil?: number; species?: string | null; sizeClass?: number; mode?: string; modeUntil?: number }[]; webPatches?: { id: number; q: number; r: number; radius: number; expiresAt: number }[]; weaponStrike: { tileId: number; wandererId: number; weaponKey: string; at: number; hit: boolean; dmg: number; felled: boolean } | null; weaponStrikes?: { tileId: number; wandererId: number; weaponKey: string; at: number; hit: boolean; dmg: number; felled: boolean }[]; strikes?: HomelandStrike[]; worldEvents?: { id: number; kind: string; tileId: number; q: number; r: number; at: number; burst?: number; colour?: string }[]; starHexes?: { tileId: number; q: number; r: number }[]; bendWork?: BendWorkEvent[]; water?: { cells: { i: number; j: number; tileId: number; level: number; source: boolean; lake: boolean; ground: number; purified?: boolean }[]; purifiedHits?: { id: number; at: number; wandererId: number | string; kind: string; i: number; j: number; q: number; r: number; dmg: number; felled: boolean }[]; rain: { tileId: number; raining: boolean; q: number; r: number }[]; falls: { id: number; i: number; j: number; tileId: number; at: number; edge: boolean }[]; moisture?: { tileId: number; avg: number }[]; bending?: { id: number; kind: "orb" | "wave"; awakenedId: number; fromQ: number; fromR: number; poolQ: number; poolR: number; toQ: number; toR: number; volume: number; cells: number; size: number; at: number }[] }; rainFalls?: HomelandRainFall[]; battle?: BattleStateView; defenceWorks?: { id: number; placementId: number; kind: string; nodes: { q: number; r: number; hp: number; maxHp: number; mote?: number; pq?: number; pr?: number; born?: number; bank?: number }[] }[]; islandMarches?: IslandMarchView[]; bricks?: BrickStandView[]; levitations?: LevitationView[]; peakFlight?: PeakFlightView | null; terrainBank?: number; elsewhere: { name: string; element: string; where: "fielded" | "staged" }[]; summoning: { company: { awakenedId: number; name: string; imageUrl: string | null; power: number; toughness: number; level: number | null; cost: number }[]; reinforcements: { awakenedId: number; name: string; imageUrl: string | null; power: number; toughness: number; level: number | null; cost: number }[]; summonersPower: number; standCursed: boolean }; pack?: PackView; dropNotices?: string[]; loot?: LootEntry[]; dropEvents?: DropEventView[]; buildPieces?: BuildPiece[]; snapBuild?: SnapBuildState; moonShrooms?: MoonShroom[]; runes?: RuneStanding[]; shrubs?: Shrub[]; darkGrowth?: DarkGrowth; warding?: WardingView; alchemy?: AlchemyView; purifies?: { tileId: number; purifiers: number[] }[] }>("getTerritory", tilesVersion ? { tilesVersion } : {}),
  // THE PACK (the drop table, ruled 2026-10-23; built
  // 2026-10-25): the item screen's own read, and the
  // shard forge — twenty rune shards into one attunement
  // point of the element the Tender chooses.
  getInventory: () => post<{ pack: PackView }>("getInventory", {}),
  claimPackDrop: (args: { entryId: number; amount?: number }) =>
    post<{ ok: true; line: string; loot: LootEntry[]; pack: PackView }>("claimPackDrop", args),
  // THE ROOM'S PACK (2026-10-28): the split's giving
  // half, the dealer's assignment, and the host's mode.
  givePackDrop: (args: { itemKey: string; amount: number }) =>
    post<{ ok: true; line: string; loot: LootEntry[]; pack: PackView }>("givePackDrop", args),
  assignPackDrop: (args: { entryId: number; amount?: number; targetTenderId: number }) =>
    post<{ ok: true; line: string; loot: LootEntry[]; pack: PackView }>("assignPackDrop", args),
  setRoomPackMode: (args: { mode: RoomPackMode }) =>
    post<{ ok: true; mode: RoomPackMode }>("setRoomPackMode", args),
  convertRuneShards: (args: { element: string }) =>
    post<{ ok: true; pack: PackView }>("convertRuneShards", args),
  looseBlade: (args: { wandererId: number }) =>
    post<{ ok: true; loosed: true; workingId: number; fromTileId: number; targetId: number; harm: number; felled: boolean; chargesLeft: number; loosedBlades?: { workingId: number; fromTileId: number; harm: number; chargesLeft: number }[] }>("looseBlade", args),
  // BRICK (Nigel, ruled 2026-10-27, amended 2026-11-10): the
  // raise begins (or continues) one Awoken's bricks rising —
  // three seconds and one energy apiece, up to its Rock — and
  // the loose sends every raised brick within four tiles at
  // the clicked dark's whole area, each judged 1d6 by the
  // referee. Both answer with the Awoken's stand as it now
  // stands; getTerritory serves the stands beside them.
  cutPeak: (args: { awakenedId: number; tileId: number }) =>
    post<{ ok: true; rock: LevitationView | null; sourceTileId: number; sourceHeight: number; severed: number }>("cutPeak", args),
  throwPeak: (args: { awakenedId: number; tileId: number }) =>
    post<{ ok: true; flight: PeakFlightView; harm: number; felled: number[]; buried: number[]; ownHurt: { awakenedId: number; hp: number; felled: boolean }[]; hill: { tileId: number; rubbleHeight: number }[]; grants: { tileId: number; points: number }[]; particles: number; particlesLostToCurse: number }>("throwPeak", args),
  raiseBricks: (args: { awakenedId: number }) =>
    post<{ ok: true; brick: BrickStandView }>("raiseBricks", args),
  looseBricks: (args: { wandererId: number }) =>
    post<{ ok: true; loosed: true; targetId: number; throws: { awakenedId: number; bricks: number; harm: number }[]; harm: number; felled: number[] }>("looseBricks", args),
  castMapWorking: (args: { spellKey: string; hue?: string; tileId?: number; dir?: number; awakenedId?: number; heldMs?: number; facing?: string; pointQ?: number; pointR?: number }) =>
    post<{ ok: true; id?: number; edgeKey?: string; tileId?: number; healed?: number; hp?: number; maxHp?: number; cost: number; pour?: number; fizzled?: boolean; refunded?: number; roll?: number; mod?: number; dc?: number; spellKey?: string; sprung?: boolean; felled?: boolean; ground?: number; purified?: boolean; radiusHexes?: number; burst?: number; saplings?: number; hits?: number; targetId?: number; shields?: number; shieldHp?: number; wallHp?: number; facing?: string; wallQ?: number; wallR?: number; gateNodes?: number; line?: { px?: number; pr?: number; len?: number; count?: number } }>("castMapWorking", args),
  attuneGrimoirePage: (args: { spellKey: string; element: string }) =>
    post<{ ok: true; spellKey: string; element: string; spent: number; inElement: number; filled: number; slots: Record<string, number> }>("attuneGrimoirePage", args),
  // SPELL POINTS (Nigel, 2026-11-03): the Grimoire's gold
  // button and condensing vial — the points banked, the
  // pages unlocked, the vial's standing against the next
  // rung of the ladder; feeding the vial; waking a page.
  getSpellPoints: () => post<SpellPointView>("getSpellPoints", {}),
  feedSpellVial: () => post<SpellPointView & { fed: number; condensed: boolean }>("feedSpellVial", {}),
  unlockGrimoireSpell: (args: { spellKey: string }) => post<SpellPointView & { spellKey: string; already: boolean }>("unlockGrimoireSpell", args),
  // THE PARTY (Nigel, 2026-10-20; built 2026-10-21): the
  // membership read the Zodiac's party tab stands on, the
  // deck-fill for an open spot, the benching back to the
  // deck, and the homeland's add-from-the-field (which also
  // sets the creature's follow on that ground).
  getParty: () => post<PartyView>("getParty", {}),
  addToParty: (args: { awakenedId: number }) => post<PartyView>("addToParty", args),
  removeFromParty: (args: { awakenedId: number }) => post<PartyView>("removeFromParty", args),
  addFieldToParty: (args: { awakenedId: number }) => post<PartyView & { cameOffField: boolean }>("addFieldToParty", args),
  // SAVED COMPANIES + THE PARTY PANEL (Nigel, 2026-12-26):
  // form by choosing from the deck hand or from the party
  // (which then clears), disband, add/remove, appoint the
  // leader/mascot, merge two into one; summon the whole
  // party at once, clear the party back to the deck.
  getCompanies: () => post<CompaniesView>("getCompanies", {}),
  formCompany: (args: { memberIds?: number[]; fromParty?: boolean; name?: string; leaderAwakenedId?: number }) =>
    post<CompaniesView & { formed: { id: number; name: string }; movedFrom: string[]; fromParty: boolean }>("formCompany", args),
  disbandCompany: (args: { companyId: number }) => post<CompaniesView & { disbanded: string }>("disbandCompany", args),
  addCompanyMember: (args: { companyId: number; awakenedId: number }) => post<CompaniesView & { movedFrom: string[] }>("addCompanyMember", args),
  removeCompanyMember: (args: { companyId: number; awakenedId: number }) => post<CompaniesView & { emptied: boolean }>("removeCompanyMember", args),
  setCompanyLeader: (args: { companyId: number; awakenedId: number }) => post<CompaniesView>("setCompanyLeader", args),
  mergeCompanies: (args: { companyId: number; otherCompanyId: number; name?: string; leaderAwakenedId?: number }) =>
    post<CompaniesView & { merged: { id: number; name: string } }>("mergeCompanies", args),
  summonParty: () => post<{ ok: true; results: { awakenedId: number; name: string; summoned: boolean; faltered?: boolean; already?: boolean }[]; stopped: string | null; party: PartyView }>("summonParty", {}),
  summonCompany: (args: { companyId: number; tileId: number; q?: number; r?: number }) =>
    post<{ ok: true; results: { awakenedId: number; name: string; summoned: boolean; faltered?: boolean; already?: boolean; posQ?: number; posR?: number }[]; stopped: string | null; company: { id: number; name: string; memberIds: number[] }; target: { tileId: number; q: number; r: number } }>("summonCompany", args),
  clearParty: () => post<PartyView & { cleared: number }>("clearParty", {}),
  // CALL A REINFORCEMENT (Nigel, 2026-10-23 — Recovery R6):
  // the homeland wheel names a deck Awoken outside the party
  // and calls it in; on the homeland the call lands at once.
  callReinforcement: (args: { awakenedId: number }) => post<PartyView & { reinforcement: { awakenedId: number; name: string; instant: boolean } }>("callReinforcement", args),
  // THE HOMELAND SUMMON CAST (Nigel, 2026-10-22): the pick
  // IS the cast — no tile is named; the server chooses the
  // landing at the Tender's side and answers with the whole
  // reckoning (a falter spends the price and stands nothing).
  summonAwoken: (args: { awakenedId: number }) => post<{ ok: true; summoned: boolean; faltered: boolean; name: string; tileId?: number; roll: number; gift: number; summonersPower: number; curse: number; dc: number; cost: number; refunded?: number }>("summonAwoken", args),
  setStance: (args: { awakenedId: number; stance: "defense" | "binding"; maxEnergy: number }) =>
    post<{ ok: true }>("setStance", args),
  setLighthouse: (args: { lit: boolean }) =>
    post<{ ok: true; battle: BattleStateView }>("setLighthouse", args),
  attackTile: (args: { awakenedId: number; tileId: number }) =>
    post<{ ok: true; purified: boolean; purifying?: boolean; marching?: boolean; need?: number; have?: number; tileId?: number; sparked?: boolean; hp?: number; maxHp?: number; damage?: number; thorns?: number; thornsDamage?: number; attackerHp?: number; attackerMaxHp?: number; attackerDissipated?: boolean; awakenedId?: number; attackerXp?: { awakenedId: number; xpGain: number; leveledUp: boolean; newLevel: number } }>("attackTile", args),
  moveAwoken: (args: { awakenedId: number; tileId: number }) =>
    post<{ ok: true }>("moveAwoken", args),
  getWave: () => post<{
    waveNumber: number; wavesDefeated: number;
    frayCount: number; unravelers: number; totalPower: number;
    nextWaveAt: string | null;
    mood: string;
  }>("getWave", {}),
  getEnergy: () => post<{ energy: number; maxEnergy: number }>("getEnergy", {}),
  hoverSpend: () => post<{ spent: boolean; energy: number }>("hoverSpend", {}),
  assignStatPoint: (args: { awakenedId: number; stat: "power" | "toughness" }) => post<{ ok: boolean }>("assignStatPoint", args),
  setChampion: (args: { awakenedId: number }) => post<{ ok: boolean }>("setChampion", args),
  getLegends: () => post<{ champion: Awakened | null; legends: { id: number; awakenedId: number; deed: string; count: number; awokenName: string }[] }>("getLegends", {}),
  sendFriendRequest: (args: { tenderName?: string; inviteCode?: string }) => post<{ ok: boolean; tenderName: string }>("sendFriendRequest", args),
  acceptFriendRequest: (args: { requestId: number }) => post<{ ok: boolean }>("acceptFriendRequest", args),
  declineFriendRequest: (args: { requestId: number }) => post<{ ok: boolean }>("declineFriendRequest", args),
  listFriends: () => post<{ friends: { ownerKey: string; tenderName: string; unread: number }[]; pending: { id: number; tenderName: string }[] }>("listFriends", {}),
  sendMessage: (args: { friendKey: string; text: string }) => post<{ ok: boolean }>("sendMessage", args),
  getMessages: (args: { friendKey: string }) => post<{ messages: { id: number; text: string; mine: boolean; createdAt: string }[] }>("getMessages", args),
  getReferralCode: () => post<{ code: string }>("getReferralCode", {}),
  getRandomBattleTrack: () => post<{ track: { id: number; name: string; trackData: string } | null }>("getRandomBattleTrack", {}),
  assignRandomAspects: () => post<{ ok: boolean; assigned: number; total: number }>("assignRandomAspects", {}),
  updateLayerAssetRarity: (value: { id: number; rarity: string }) => post<{ ok: boolean }>("updateLayerAssetRarity", value),
  updateLayerAssetElement: (value: { id: number; element: string | null }) => post<{ ok: boolean }>("updateLayerAssetElement", value),
  claimSpark: (value: { tileId: number }) => post<{ ok: boolean; fireLevel: number }>("claimSpark", value),
  getTenderRank: () => post<{ ok: boolean; myRank: number; myCount: number; totalTenders: number; nearby: { rank: number; name: string; count: number; isMe: boolean }[] }>("getTenderRank", {}),
  getTenderExp: () => post<{ totalExp: number; lifetimeWakes: number; level: number; expIntoLevel: number; expForNextLevel: number | null; healTier: number; healAmount: number; wardRuneUnlocked: boolean; dimensionUnlocked: boolean; maxTenderHp: number; classKey: string | null; classRiteAvailable: boolean; reclassTokens: number; startingSpellKey: string | null; unlockedSpells: string[]; spellPoints: number; weaponKey: string | null; arsenal: { key: string; level: number; xp: number; element: string | null; depth: number; manifest: boolean; signature: boolean }[]; pools: Record<string, number>; awokenCount: number }>("getTenderExp", {}),
  /** THE RUNIC WEAPON (2026-10-19; trigger amended
   *  2026-10-23 — chosen with the class at three woken, not
   *  at Lv 3); re-picking rides the second-thoughts economy. */
  chooseWeapon: (args: { weaponKey: "swordshield" | "sword" | "spear" | "arrow" }) =>
    post<{ ok: true; weaponKey: string; via: string }>("chooseWeapon", args),
  wieldWeapon: (args: { weaponKey: "swordshield" | "sword" | "spear" | "arrow" }) =>
    post<{ ok: true; weaponKey: string }>("wieldWeapon", args),
  attuneWeapon: (args: { weaponKey: "swordshield" | "sword" | "spear" | "arrow"; element: "root" | "tide" | "sky" | "stone" | "fire" }) =>
    post<{ ok: true; weaponKey: string; element: string; depth: number; cost: number }>("attuneWeapon", args),
  buyWeaponNode: (args: { weaponKey: "swordshield" | "sword" | "spear" | "arrow"; node: "manifest" | "signature" }) =>
    post<{ ok: true; weaponKey: string; node: string; element: string; cost: number }>("buyWeaponNode", args),
  chooseClass: (value: { classKey: string }) => post<{ ok: true; classKey: string; via: string; progress: any }>("chooseClass", value),
  /** THE DOOR (ENTRANCE BUILD 1, 2026-11-01): the entrance
   *  flow's own surface — status (step, the three spells, the
   *  award pool), the class step, the spell step, and the
   *  waking of the three. The weapon step rides chooseWeapon
   *  above, the standing machinery, as the design rules. */
  getEntranceStatus: () => post<EntranceStatus>("getEntranceStatus", {}),
  entranceChooseClass: (value: { classKey: string }) => post<{ ok: true; classKey: string; via: string; progress: any }>("entranceChooseClass", value),
  entranceChooseSpell: (value: { spellKey: string }) => post<{ ok: true; spellKey: string; name: string; progress: any }>("entranceChooseSpell", value),
  entranceWakeThree: (value: { items: { layers: LayerRef[]; imageBase64: string }[] }) =>
    post<{ ok: true; awakened: Awakened[] }>("entranceWakeThree", value),
  /** THE AWARD ROAD (ENTRANCE BUILD 2, 2026-11-02): the
   *  road's read, and a door's opening reported at the moment
   *  it opens (§1's one client-reported act). */
  getEntranceRoad: () => post<EntranceRoadState>("getEntranceRoad", {}),
  entranceNavOpened: (value: { surface: string }) => post<EntranceRoadState>("entranceNavOpened", value),
  grantReclassToken: (value: { tenderName: string }) => post<{ ok: boolean; tenderName: string | null; reclassTokens: number }>("grantReclassToken", value),
  setTenderPassword: (value: { password: string }) => post<{ ok: boolean }>("setTenderPassword", value),
  getSiteColors: () => post<{ ok: boolean; colors: Record<string, string> }>("getSiteColors", {}),
  setSiteColor: (value: { key: string; value: string }) => post<{ ok: boolean }>("setSiteColor", value),
  getUITheme: () => post<{ ok: boolean; theme: UITheme }>("getUITheme", {}),
  updateUITheme: (value: { elementColors: Partial<Record<ElementName, string>> }) =>
    post<{ ok: boolean; theme: UITheme }>("updateUITheme", value),
  adminResetTenderPassword: (value: { tenderName: string; newPassword: string }) => post<{ ok: boolean; tenderName: string | null }>("adminResetTenderPassword", value),
  submitFeedback: (value: { category: string; body: string }) => post<{ ok: boolean; id: number }>("submitFeedback", value),
  feedEnergy: (value: { awakenedId: number; energy: number }) => post<{ ok: boolean; xpGain: number; leveledUp: boolean; newLevel: number; statPointsGained: number }>("feedEnergy", value),
  getHall: () => post<{ hall: any }>("getHall", {}),
  fundHallEnergy: (value: { amount: number }) => post<{ ok: boolean; fund: any; nextCost: any }>("fundHallEnergy", value),
  fundHallElement: (value: { element: string; points: number }) => post<{ ok: boolean; fund: any; nextCost: any }>("fundHallElement", value),
  beginHallUpgrade: () => post<{ ok: boolean; upgradeReadyAt: string; targetLevel: number }>("beginHallUpgrade", {}),
  houseAwoken: (value: { roomIndex: number; awakenedId: number }) => post<{ ok: boolean }>("houseAwoken", value),
  unhouseAwoken: (value: { roomIndex: number }) => post<{ ok: boolean }>("unhouseAwoken", value),
  listMyFeedback: () => post<{ messages: any[] }>("listMyFeedback", {}),
  listFeedback: () => post<{ messages: any[] }>("listFeedback", {}),
  pinFeedback: (value: { id: number; pinned: boolean }) => post<{ ok: boolean }>("pinFeedback", value),
  replyFeedback: (value: { id: number; reply: string }) => post<{ ok: boolean }>("replyFeedback", value),
  deleteFeedback: (value: { id: number }) => post<{ ok: boolean }>("deleteFeedback", value),
  setTenderEmail: (value: { email: string | null }) => post<{ ok: boolean }>("setTenderEmail", value),
  igniteWildfire: (value: { awakenedId: number; tileId: number }) => post<{ ok: boolean; ignitedTileIds: number[] }>("igniteWildfire", value),
  getAspectAttunement: () => post<{ levels: Record<string, number>; threshold: number; inventoryCount: number; inventory: { id: number; name: string; element: string; imageUrl: string }[]; rates?: Record<string, number>; wornAspects?: { awakenedId: number; name: string; aspects: { key: string; name: string; element: string | null; level: number; imageUrl?: string | null }[] }[] }>("getAspectAttunement", {}),
  deepenAspect: (value: { awakenedId: number; targetAspectKey: string }) => post<{ ok: boolean; newLevel: number; element: string; targetName?: string; pointsLeft?: number }>("deepenAspect", value),
  listGlyphs: (value: { category: string }) => post<{ glyphs: { id: number; category: string; name: string; svgData: string }[] }>("listGlyphs", value),
  saveGlyph: (value: { id?: number; category: string; name: string; svgData: string }) => post<{ ok: boolean; id: number }>("saveGlyph", value),
  deleteGlyph: (value: { id: number }) => post<{ ok: boolean }>("deleteGlyph", value),
  applyAspect: (value: { awakenedId: number; inventoryAspectId: number }) => post<{ ok: boolean; element: string; newLevel?: number; upgraded?: boolean; cost?: number; targetName?: string; targetKey?: string; imageUrl?: string; stacked?: number }>("applyAspect", value),
  updateTrackPages: (value: { id: number; pages: string[] }) => post<{ ok: boolean }>("updateTrackPages", value),
  /** THE HEX BUILDING SYSTEM (Nigel, 2026-10-25): lay a piece of
   *  the construction — named by its plate-plane vertices; the
   *  server re-derives the true piece and its footprint.
   *  THE STONE CAST (2026-10-28): the cast names its lead builder
   *  — the fielded ≥2-Rock Awoken whose ability tab began the
   *  work — and the piece BEGINS TO RISE; it does not appear. */
  placeBuildPiece: (args: { kind: "triangle" | "square" | "wall" | "door" | "halfwall" | "narrow"; verts: [number, number][]; leadId: number }) =>
    post<{ ok: true; piece: BuildPiece }>("placeBuildPiece", args),
  removeBuildPiece: (args: { id: number }) =>
    post<{ ok: true; removed: number[]; settling?: number[] }>("removeBuildPiece", args),
  /** THE PARTWAY STOP (the Stone Cast): halt a rise — cemented
   *  at its height if it has support to cement to, settling if
   *  it has not. */
  stopBuildPiece: (args: { id: number }) =>
    post<{ ok: true; cemented: boolean; piece: BuildPiece }>("stopBuildPiece", args),
  /** STRIKE THE WORK (the Stone Cast): a fielded Awoken strikes
   *  a piece — a Stone Awoken's blow repairs it; any other blow
   *  damages it, and at 0 HP the piece falls. */
  strikeBuildPiece: (args: { awakenedId: number; pieceId: number }) =>
    post<{ ok: true; repaired: boolean; pieceId: number; hp: number; power: number; fell: boolean; removed: number[]; settling: number[] }>("strikeBuildPiece", args),
  /** THE MOON SHROOM (Nigel, 2026-11-10): begin a qualified
   *  Awoken's channel on a tile — the shroom sprouts there if
   *  none stands, and the channel joins it either way. */
  startMoonShroomChannel: (args: { awakenedId: number; tileId: number }) =>
    post<{ ok: true; shroom: MoonShroom }>("startMoonShroomChannel", args),
  /** End an Awoken's Moon Shroom channel; the growth it
   *  bought stands, cumulative, for the next channel. */
  stopMoonShroomChannel: (args: { awakenedId: number }) =>
    post<{ ok: true; shroom: MoonShroom | null }>("stopMoonShroomChannel", args),
  /** Cut a Moon Shroom for its energy: the yield is the
   *  growth's share of the full-growth measure, paid into
   *  the cutter's purse. One act, no confirmation. */
  harvestMoonShroom: (args: { shroomId: number }) =>
    post<{ ok: true; shroomId: number; yield: number }>("harvestMoonShroom", args),
  /** THE RUNE (Nigel, 2026-11-10): begin a qualified
   *  Awoken's channel on a tile — a raising begins there if
   *  no Rune stands (the beginner pays the 400 Shadow
   *  Matter, up-front), and the channel joins it either
   *  way. `beganRaising` says which the tap did. */
  startRuneChannel: (args: { awakenedId: number; tileId: number }) =>
    post<{ ok: true; beganRaising: boolean; rune: RuneStanding }>("startRuneChannel", args),
  /** End an Awoken's Rune channel; the rising it bought
   *  stands, cumulative, for the next channel. */
  stopRuneChannel: (args: { awakenedId: number }) =>
    post<{ ok: true; rune: RuneStanding | null }>("stopRuneChannel", args),
  /** THE SHRUB (Nigel, 2026-11-10): begin/end the channel
   *  that raises a shrub on a tile of the land — the growth
   *  itself is the server's lazy settle; the face only
   *  opens and closes the channel. */
  startShrubChannel: (args: { awakenedId: number; tileId: number }) =>
    post<{ ok: true; shrub: Shrub }>("startShrubChannel", args),
  stopShrubChannel: (args: { awakenedId: number }) =>
    post<{ ok: true; shrub: Shrub | null }>("stopShrubChannel", args),
  setPatrol: (args: { awakenedId: number; tileIds: number[] }) =>
    post<{ ok: true; awakenedId: number; patrolling: boolean; waypoints?: number }>("setPatrol", args),
  setMarch: (args: { awakenedId: number; tileId: number; posQ?: number; posR?: number }) =>
    post<{ ok: true; awakenedId: number; tileId: number; steps: number; seconds: number; energy: number }>("setMarch", args),
  // THE WARDING + ALCHEMY (Dark Builds, Build 2): one tap
  // raises or drops the warding; one tap brews a draught
  // from the bag; a draught is poured on its mark (a tile,
  // or the Awoken it should mend) by usePotion.
  setWarding: (args: { raised: boolean }) =>
    post<{ ok: true; raised: boolean; warding: WardingView }>("setWarding", args),
  brewPotion: (args: { family: string; strength: string }) =>
    post<{ ok: true; itemKey: string; pack: PackView; alchemy: AlchemyView }>("brewPotion", args),
  usePotion: (args: { itemKey: string; tileId?: number; awakenedId?: number }) =>
    post<{ ok: true; pack: PackView } & Record<string, unknown>>("usePotion", args),
  /** The Tender's body on the homeland (2026-10-19): the client
   *  reports the hex his figure has entered; followers are ordered
   *  to muster to his ring (or released from the order). */
  setTenderTile: (args: { tileId: number; airborne?: boolean; seq?: number; posQ?: number; posR?: number }) => {
    // In a room, the figure's walk is the seat's stand (the
    // server refuses the solo walk on room calls by law).
    // The report's sequence rides both roads (2026-12-03).
    if (roomSeatToken()) return postPath<{ ok: true; tileId: number }>("/api/room/stand", { tileId: args.tileId, ...(args.seq != null ? { seq: args.seq } : {}) });
    return post<{ ok: true; tileId: number }>("setTenderTile", args);
  },
  /** The Building System (Nigel, 2026-10-19): found a hex of new
   *  land on the void at the land's edge, and pour 10 of the
   *  stage's element from your pools into the work. */
  beginBuild: (args: { q: number; r: number }) =>
    post<{ ok: true; tileId: number; buildStage: number; buildPoints: number; wanted: string; terrainBank: number }>("beginBuild", args),
  pourBuild: (args: { tileId: number; branch?: "tide" | "sky"; finish?: "bake" | "lower" }) =>
    post<{ ok: true; tileId: number; buildStage: number; buildPoints: number; buildBranch: string | null; buildFinish: string | null; baked: number; lowered: number; z: number; element: string; wanted: string | null; pool: number; terrainBank: number; maxEnergy: number }>("pourBuild", args),
  attuneTile: (args: { element: string; tileId?: number }) =>
    post<{ ok: true; tileId: number; element: string; attuneElement: string | null; attunePoints: number; growPoints: number; sealedTrays: number; turned: boolean; working: string | null; pool: number }>("attuneTile", args),
  /** Attune the three columns directly under a standing
   *  Awokin; the server derives the footprint. */
  attuneColumn: (args: { element: string; tileId: number; colI: number; colJ: number }) =>
    post<{ ok: true; tileId: number; colI: number; colJ: number; element: string; attuneElement: string; footprint: { i: number; j: number; offset: number; bank: { root: number; tide: number; sky: number; stone: number }; ready: boolean }[]; riseBank: { root: number; tide: number; sky: number; stone: number }; imbuedFire: number; sealedTrays: number; height: number; laid: number; pool: number }>("attuneColumn", args),
  raiseColumn: (args: { tileId: number; colI: number; colJ: number }) =>
    post<{ ok: true; tileId: number; column: { i: number; j: number; offset: number; ready: boolean } }>("raiseColumn", args),
  bankColumnAttunement: (args: { tileId: number; colI: number; colJ: number }) =>
    post<{ ok: true; tileId: number; sets: number; tileReady: boolean; riseBank: { root: number; tide: number; sky: number; stone: number } }>("bankColumnAttunement", args),
  raiseHexFromBank: (args: { tileId: number }) =>
    post<{ ok: true; tileId: number; element: string; sealedTrays: number; height: number }>("raiseHexFromBank", args),
  /** Terraform by hand: lift the surface hex of one column
   *  and place it on another. Spends energy; matter moves. */
  terraformMoveHex: (args: { fromTileId: number; fromI: number; fromJ: number; toTileId: number; toI: number; toJ: number }) =>
    post<{ ok: true; energySpent: number; energy: number }>("terraformMoveHex", args),
  /** Mark the lassoed columns Raise or Mine: standing work
   *  for the Awokin, stored server-side with its centre-out
   *  order (rank 0 = the middle of the shape). */
  terraformMark: (args: { mark: "raise" | "mine" | "purify" | "sprig" | null; element?: "root" | "sky" | "tide" | "stone" | "fire"; columns: { tileId: number; i: number; j: number }[] }) =>
    post<{ ok: true; mark: "raise" | "mine" | "purify" | "sprig" | null; element?: string | null; marked: number; skippedAtFloor?: number; skippedClean?: number; skippedFull?: number; centre: { tileId: number; i: number; j: number } | null; territories: number }>("terraformMark", args),
  /** CREATE WATER (Nigel, 2026-12-22): Tide Awokin converge
   *  over the tile and rain, costing Tide attunement points
   *  over time; painting again calls the rain off. */
  createWater: (args: { tileId: number; columns?: { i: number; j: number }[] }) =>
    post<{ ok: true; raining: boolean; tileId: number; tideHands?: number; notice: string }>("createWater", args),
  /** WATER-EMITTING BRICKS (Nigel, 2026-12-23): spring /
   *  waterlogged / outlet on exact hex columns — no Tide
   *  attunement, no energy. Paint again lifts (outlet turns). */
  placeWaterEmitter: (args: { kind: "spring" | "waterlogged" | "outlet" | "clear"; columns: { tileId: number; i: number; j: number }[] }) =>
    post<{ ok: true; kind: string; placed: number; lifted: number; turned: number; notice: string }>("placeWaterEmitter", args),
  terraformFound: (args: { coords: { q: number; r: number; z?: number }[] }) =>
    post<{ ok: true; founded: { id: number; q: number; r: number; z: number }[] }>("terraformFound", args),
  /** TENDER TERRAFORM (Nigel, 2026-12-15): hold a point and
   *  the nearest top bricks pull out to orbit it; release
   *  and they fall where let go. Column coords (i, j). */
  tenderTerraformLift: (args: { i: number; j: number }) =>
    post<{ ok: true; bricks: { id: number; element: string; i: number; j: number; top: number }[]; cap: number; level: number; energySpent: number; energy: number }>("tenderTerraformLift", args),
  tenderTerraformDrop: (args: { brickIds: number[]; i: number; j: number }) =>
    post<{ ok: true; landed: { id: number; tileId: number; i: number; j: number; top: number }[]; fallingBricks?: FallingBrickFlight[] }>("tenderTerraformDrop", args),
  tenderTerraformLine: (args: { brickIds: number[]; points: { i: number; j: number }[] }) =>
    post<{ ok: true; settled: number; thrown: number; fallingBricks?: FallingBrickFlight[];
      hits: { wandererId: number; kind: string; damage: number; felled: boolean }[] }>("tenderTerraformLine", args),
  /** PASSIVE LIVES (step 4): the 3D seat's tick. Server
   *  authority — intent, the one carried hex, and the road
   *  (fractional axial + z in hexes; z below the crown is
   *  under the island) are stored server-side. */
  passiveLivesTick: () =>
    post<{ ok: true; energy: number; maxEnergy: number; lakeBonus: number; changed: boolean; events: string[]; lives: PassiveLife[]; telekineticFlights?: TelekineticFlight[]; fallingBricks?: FallingBrickFlight[]; fallingGrouped?: number; darkMatter: DarkMatterView[]; loot: LootView[]; founding: FoundingView[]; bricks?: { total: number; placed: number; carried: number; founding: number } }>("passiveLivesTick", {}),
  setPlacementFollow: (args: { placementId: number; follow: boolean }) =>
    post<{ ok: true; follow: boolean }>("setPlacementFollow", args),
  recallMarch: (args: { awakenedId: number }) =>
    post<{ ok: true; awakenedId: number; recalled: boolean; stepsHome: number }>("recallMarch", args),
  /** MARCHING ISLANDS (Nigel, 2026-11-09): quote an island
   *  march (the judgement whole, the purse untouched), give
   *  the order, or recall the island home. */
  quoteIslandMarch: (args: { awakenedId: number; tileId: number }) =>
    post<{ ok: true; awakenedId: number; tileId: number; groupSize: number; steps: number; minutesPerHex: number; totalMinutes: number; energy: number; level: number; air: number; road: { q: number; r: number }[] }>("quoteIslandMarch", args),
  orderIslandMarch: (args: { awakenedId: number; tileId: number }) =>
    post<{ ok: true; awakenedId: number; tileId: number; groupSize: number; steps: number; minutesPerHex: number; totalMinutes: number; energy: number }>("orderIslandMarch", args),
  recallIslandMarch: (args: { awakenedId: number }) =>
    post<{ ok: true; awakenedId: number; recalled: boolean; stepsHome: number }>("recallIslandMarch", args),
  damageTileHp: (value: { tileId: number; damage: number }) => post<{ ok: boolean; hp: number; cursed: boolean }>("damageTileHp", value),
  damageAwokenHp: (value: { awakenedId: number; damage: number }) => post<{ ok: boolean; hp: number; maxHp: number; dissipated?: boolean; awakenedId?: number; xpGain?: number; leveledUp?: boolean; newLevel?: number }>("damageAwokenHp", value),
  demolishBuilding: (value: { buildingId: number }) => post<{ ok: boolean }>("demolishBuilding", value),
  listBattleTracks: () => post<{ tracks: { id: number; name: string; enabled: boolean; pages: string[] }[] }>("listBattleTracks", {}),
  getMood: () => post<{ mood: string; description: string; endsAt: string }>("getMood", {}),
  // Music's mood playlist for the terrain, computed by the server from the
  // current world mood at ask time (see server getTerrainPlaylist).
  getTerrainPlaylist: () => post<{
    mood: string; description: string; playlistMood: string;
    tracks: { id: number; name: string; url: string }[];
  }>("getTerrainPlaylist", {}),
  createConfluence: () => post<{ code: string; sessionId: number }>("createConfluence", {}),
  joinConfluence: (args: { code: string }) => post<{ sessionId: number; ok: boolean }>("joinConfluence", args),
  commitToConfluence: (args: { sessionId: number; awakenedId: number }) => post<{ ok: boolean }>("commitToConfluence", args),
  resolveConfluence: (args: { sessionId: number; victory: boolean }) => post<{ ok: boolean; xpGain: number; participants: number; twin: any }>("resolveConfluence", args),
  claimConfluenceTwin: (args: { sessionId: number }) => post<{ ok: boolean; id: number }>("claimConfluenceTwin", args),
  getConfluenceRoster: (args: { sessionId: number }) => post<{ fighters: any[]; wavePower: number; status: string }>("getConfluenceRoster", args),
  adminSetEnergy: (args: { ownerKey: string }) => post<{ ok: true; energy: number }>("adminSetEnergy", args),
  adminRefillAllEnergy: () => post<{ ok: true; refilled: number }>("adminRefillAllEnergy", {}),
  adminResetWorldTiles: () => post<{ ok: true; tilesReset: number; tendersAffected: number }>("adminResetWorldTiles", {}),
  adminClearTimers: (args: { ownerKey: string }) => post<{ ok: true }>("adminClearTimers", args),
  adminSetWave: (args: { ownerKey: string; waveNumber: number }) => post<{ ok: true; waveNumber: number }>("adminSetWave", args),
  adminGiftWake: (args: { ownerKey: string }) => post<{ ok: true; balance: number }>("adminGiftWake", args),
  adminMintWakeCodes: (args: { count: number }) => post<{ ok: true; codes: string[] }>("adminMintWakeCodes", args),
  adminListWakeCodes: () => post<{ codes: WakeCodeEntry[] }>("adminListWakeCodes", {}),
  adminRevokeWakeCode: (args: { code: string }) => post<{ ok: true }>("adminRevokeWakeCode", args),
  adminGrantAspectPoints: (args: { ownerKey: string; count: number }) =>
    post<{ ok: true; granted: Record<"tide" | "sky" | "stone" | "root", number>; spawned: Record<"tide" | "sky" | "stone" | "root", number> }>("adminGrantAspectPoints", args),
  redeemWakeCode: (args: { code: string }) => post<{ ok: true; balance: number }>("redeemWakeCode", args),
  ackCreatorGifts: () => post<{ ok: true }>("ackCreatorGifts", {}),
  adminGetTenderDeck: (args: { ownerKey: string }) => post<{ ok: true; field: Awakened[]; hand: Awakened[]; waveNumber: number }>("adminGetTenderDeck", args),
  getBuildingDefs: () => post<{ defs: Array<{ type: string; name: string; cost: number; buildMinutes: number; desc: string; icon: string }> }>("getBuildingDefs", {}),

  getBuildState: () => post<SnapBuildState>("getBuildState", {}),
  quoteSnapPiece: (args: { kind: string; gx: number; gy: number; level?: number; rot?: number; buildingId?: number | null }) =>
    post<SnapQuote>("quoteSnapPiece", args),
  placeSnapPiece: (args: { kind: string; skin: string; gx: number; gy: number; level?: number; rot?: number; buildingId?: number | null }) =>
    post<{ ok: true; pieceId: number; buildingId: number | null; quote: SnapQuote }>("placeSnapPiece", args),
  demolishSnapPiece: (args: { pieceId: number }) => post<{ ok: true }>("demolishSnapPiece", args),
  quoteFlatten: (args: { gx0: number; gy0: number; gx1: number; gy1: number; mode: "highest" | "lowest" }) =>
    post<{ ok: boolean; reason?: string; datumEighths: number; columns: number; workEighths: number; cutEighths: number; fillEighths: number; stoneNeeded: number; stoneYield: number }>("quoteFlatten", args),
  orderFlatten: (args: { gx0: number; gy0: number; gx1: number; gy1: number; mode: "highest" | "lowest" }) =>
    post<{ ok: true; orderId: number }>("orderFlatten", args),
  transmuteDarkMatter: (args: { shrineId: number; dark: number; output: "wood" | "stone" }) =>
    post<{ ok: true; amount: number }>("transmuteDarkMatter", args),
  plantForest: (args: { i: number; j: number }) => post<{ ok: true; treeId: number }>("plantForest", args),
  cutForest: (args: { treeId: number }) => post<{ ok: true }>("cutForest", args),
  quarryStone: (args: { i: number; j: number }) => post<{ ok: true }>("quarryStone", args),
  sendResourceMail: (args: { toName: string; wood: number; stone: number; note?: string }) =>
    post<{ ok: true; to: string }>("sendResourceMail", args),
  claimResourceMail: (args: { mailId: number }) => post<{ ok: true }>("claimResourceMail", args),
  assignHomeResident: (args: { buildingId: number; awakenedId: number; assign?: boolean }) =>
    post<{ ok: true }>("assignHomeResident", args),
  assignPartyToHome: (args: { buildingId: number }) => post<{ ok: true }>("assignPartyToHome", args),
  setHomePermission: (args: { buildingId: number; awakenedId: number; allow: boolean }) =>
    post<{ ok: true }>("setHomePermission", args),
  useHomeDoor: (args: { pieceId: number; awakenedId?: number | null; act: "open" | "shut" | "enter" | "exit" }) =>
    post<{ ok: true; doorOpen: boolean }>("useHomeDoor", args),
  restAtHome: (args: { awakenedId: number }) => post<{ ok: true; restedCharges: number }>("restAtHome", args),
  spendRestedCharge: (args: { awakenedId: number }) => post<{ ok: true; xp: number }>("spendRestedCharge", args),
  payHomeUpkeep: (args: { buildingId: number }) => post<{ ok: true }>("payHomeUpkeep", args),
  homeStoreMove: (args: { buildingId: number; wood: number; stone: number; deposit: boolean }) =>
    post<{ ok: true }>("homeStoreMove", args),
  nameSnapBuilding: (args: { buildingId: number; name: string }) => post<{ ok: true }>("nameSnapBuilding", args),
  markHallOfChampions: (args: { buildingId: number }) =>
    post<{ ok: true; message: string; movedFrom: string | null }>("markHallOfChampions", args),
  unmarkHallOfChampions: (args: { buildingId: number }) =>
    post<{ ok: true; message: string }>("unmarkHallOfChampions", args),
  forgeMatter: (args: { buildingId: number }) => post<{ ok: true; dark: number }>("forgeMatter", args),
  attuneAtShrine: (args: { buildingId: number; element: string }) =>
    post<{ ok: true; element: string; points: number }>("attuneAtShrine", args),
  getBuildings: () => post<{ buildings: Array<{ id: number; tileId: number; buildingType: string; status: string; readyAt: string | null; element: string | null }> }>("getBuildings", {}),
  placeBuilding: (args: { tileId: number; buildingType: string; element?: string; builderIds?: number[]; wedge?: number }) => post<{ ok: true; building: any }>("placeBuilding", args),
  call: (action: string, args: any) => post<any>(action, args),
  getBattleTrack: (args: { id: number }) => post<{ id: number; name: string; trackData: string }>("getBattleTrack", args),
  addBattleTrack: (args: { name: string; trackData: string }) => post<{ id: number }>("addBattleTrack", args),
  toggleBattleTrack: (args: { id: number; enabled: boolean }) => post<{ ok: true }>("toggleBattleTrack", args),
  deleteBattleTrack: (args: { id: number }) => post<{ ok: true }>("deleteBattleTrack", args),
  resolveBattle: (args: { victory: boolean; waveNumber: number; survivorIds: number[]; continueWave?: boolean; targetTileId?: number; grimState?: { id: number; hp?: number; stops?: number; charges?: number; spent?: boolean }[]; grimEnergy?: number; }) =>
    post<{ ok: true; bonusEligible?: { id: number; q: number; r: number }[]; xpGains?: { awakenedId: number; xpGain: number; leveledUp: boolean; newLevel: number }[]; committedPower?: number; wavePower?: number }>("resolveBattle", args),
  claimBonusTile: (args: { tileId: number }) =>
    post<{ ok: boolean }>("claimBonusTile", args),
  getSkillTree: () => post<SkillTreeState>("getSkillTree", {}),
  unlockSkill: (key: string) => post<SkillTreeState>("unlockSkill", { key }),
  releaseSkill: (key: string) => post<SkillTreeState>("releaseSkill", { key }),
  resetSkillPoints: () => post<SkillTreeState>("resetSkillPoints", {}),
  getTenderMessages: () => post<TenderInboxState>("getTenderMessages", {}),
  markTenderMessageRead: (id: number) => post<TenderInboxState>("markTenderMessageRead", { id }),
  adminSendTenderMessage: (args: { ownerKey: string; body: string }) =>
    post<{ ok: true; message: TenderMessage & { ownerKey: string } }>("adminSendTenderMessage", args),
  getIncursions: () => post<IncursionsView>("getIncursions", {}),
  getSeeds: () => post<SeedsView>("getSeeds", {}),
  callToArms: (args: { columnId?: number; seedId?: number }) => post<{ ok: boolean; call: BastionCall; already?: boolean }>("callToArms", args),
  getCalls: () => post<{ calls: BastionCall[] }>("getCalls", {}),
  getBastion: () => post<BastionView>("getBastion", {}),
  stageAwokin: (args: { awakenedId: number }) => post<{ ok: boolean }>("stageAwokin", args),
  unstageAwokin: (args: { awakenedId: number; toField?: boolean }) => post<{ ok: boolean; mustered?: boolean }>("unstageAwokin", args),
  sendToBastion: (args: { awakenedId: number }) => post<{ ok: boolean; arrived?: boolean; road?: number; arrivesAt?: number; following?: boolean }>("sendToBastion", args),
  setHandMember: (args: { awakenedId: number; inHand: boolean }) => post<{ ok: boolean; already?: boolean; hand?: number[] }>("setHandMember", args),
  createBastionInstance: () => post<{ ok: boolean; call: BastionCall; already?: boolean }>("createBastionInstance", {}),
  fetchSeed: (args: { seedId: number; awakenedIds: number[] }) => post<{ ok: boolean; missionId: number; arriveAt: number; travelMs: number }>("fetchSeed", args),
  holdSeed: (args: { seedId: number }) => post<{ ok: boolean; building: any }>("holdSeed", args),
  failIncursion: (args: { columnId: number }) => post<{ ok: boolean; broken: boolean }>("failIncursion", args),
  defeatIncursion: (args: { columnId: number; survivorIds?: number[] }) => post<{ ok: boolean; breakUntil?: number; killXp?: number; completionXp?: number; xpGains?: { awakenedId: number; xpGain: number; leveledUp: boolean; newLevel: number }[] }>("defeatIncursion", args),
  birthNewbornToHand: (args: { tileId?: number; liberatorNames: string[] }) => post<{ ok: true; id: number }>("birthNewbornToHand", args),
  ensureFirstSeed: () => post<{ ok: true; created: boolean; seedId?: number; tileId?: number }>("ensureFirstSeed", {}),
  getFirstSeedEvent: () => post<{ event: FirstSeedEvent | null; hasBeacon: boolean }>("getFirstSeedEvent", {}),
  claimFirstSeedReward: () => post<{ ok: true; element: string; aspectSpawned: boolean }>("claimFirstSeedReward", {}),
  deployFirstSeed: (args: { awakenedIds: number[] }) => post<{ ok: true; cost: number }>("deployFirstSeed", args),
  startFirstSeedHold: () => post<{ ok: true; nextWaveAt: number; nextWave: number }>("startFirstSeedHold", {}),
  endFirstSeedRun: () => post<{ ok: true }>("endFirstSeedRun", {}),
  deleteAwoken: (args: { id: number }) => post<{ ok: true }>("deleteAwoken", args),
  stripeConfig: () => postPath<StripeConfig>("/api/stripe/config"),
  createCheckoutSession: () => postPath<{ url: string }>("/api/stripe/checkout", {}),
  createPortalSession: () => postPath<{ url: string }>("/api/stripe/portal", {}),
  /** THE AWOKIN BETA (Nigel, ruled 2026-11-25): the buy-in door —
   *  status hangs on the Tender's session, checkout opens Stripe,
   *  and enter trades the session for the play cookie. */
  betaStatus: () => postPath<{ owned: boolean; priceCents: number; priceLabel: string; freeAccess: { open: boolean; seatsLeft: number; seatsTotal: number } }>("/api/beta/status"),
  createBetaCheckout: () => postPath<{ url: string }>("/api/beta/checkout", {}),
  betaRedeem: (code: string) => postPath<{ owned: boolean }>("/api/beta/redeem", { code }),
  betaEnter: () => postPath<{ url: string }>("/api/beta/enter", {}),
  /** FREE ACCESS (Nigel, 2026-12-02): a Tender claims a free
   *  seat while an opening stands; the workshop reads and flips
   *  the event (workshop-gated server-side). */
  betaFreeClaim: () => postPath<{ owned: boolean; seatsLeft: number }>("/api/beta/free-claim", {}),
  donateStatus: () => postPath<{ granted: boolean }>("/api/donate/status"),
  createDonationCheckout: (amountCents: number) => postPath<{ url: string }>("/api/donate/checkout", { amountCents }),
  betaFreeAccess: () => postPath<BetaFreeAccessState>("/api/beta/free-access"),
  betaSetFreeAccess: (on: boolean) => postPath<BetaFreeAccessState>("/api/beta/free-access", { on }),
  getWelcome: () => postPath<WelcomeStatus>("/api/welcome"),
  // The whisper's front-screen lesson registry (Nigel, 2026-10-23
  // 23:23; shape law 23:37): which first-touch lessons this Tender
  // (or pre-claim visitor) has already been served.
  getFrontLessons: () => postPath<{ seen: string[] }>("/api/front-lessons"),
  markFrontLesson: (args: { lessonKey: string }) =>
    postPath<{ seen: string[] }>("/api/front-lessons/seen", args),
  seedWelcome: (args: { layers: LayerRef[]; imageBase64: string }) =>
    postPath<{ awakened: Awakened | null; respinsUsed: number; respinsRemaining: number }>("/api/welcome/seed", args),
  claimWelcome: (args: { slot: "welcome" | "free" }) =>
    postPath<{ ok: true; awakenedId: number }>("/api/welcome/claim", args),
  reconstituteWelcome: (args: { slot: "welcome" | "free"; layers: LayerRef[]; imageBase64: string }) =>
    postPath<{ awakened: Awakened | null; respinsUsed: number; respinsRemaining: number }>("/api/welcome/reconstitute", args),
  claimFreeWake: (args: { layers: LayerRef[]; imageBase64: string }) =>
    postPath<{ awakened: Awakened | null; respinsUsed: number; respinsRemaining: number }>("/api/welcome/free-wake", args),
  getGrove: () => postPath<GroveStatus>("/api/grove"),
  workshopStatus: () => postPath<{ locked: boolean; remembered?: boolean }>("/api/workshop/status"),
  unlockWorkshop: (args: { password: string }) =>
    postPath<{ token: string; expiresAt: string }>("/api/workshop/unlock", args),
  lockWorkshop: () => postPath<{ ok: true }>("/api/workshop/lock", {}),
  getWorkshopStudio: () => post<Studio>("getWorkshopStudio", {}),
  // Self-serve Tender accounts: secret code + password.
  suggestTenderCode: () => post<{ code: string }>("suggestTenderCode", {}),
  claimTender: (args: { password: string; refCode?: string; tenderName?: string; email?: string; entrance?: boolean; entranceDoor?: "discord" }) =>
    post<{ token: string; tender: TenderInfo; entrance?: boolean }>("claimTender", args),
  loginTender: (args: { identity: string; password: string }) =>
    post<{ token: string; tender: TenderInfo }>("loginTender", args),
  requestPasswordReset: (args: { identity: string }) =>
    post<{ ok: boolean; mailLive: boolean }>("requestPasswordReset", args),
  resetPasswordWithToken: (args: { token: string; newPassword: string }) =>
    post<{ token: string; tender: TenderInfo }>("resetPasswordWithToken", args),
  logoutTender: (token: string) => post<{ ok: true }>("logoutTender", { token }),
  suggestTenderName: () => post<{ name: string }>("suggestTenderName", {}),
  setTenderName: (args: { name: string }) => post<{ tenderName: string }>("setTenderName", args),
  listTenders: () => post<{ tenders: TenderLeaderboardEntry[] }>("listTenders", {}),
};

async function postPath<T>(path: string, args?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: args === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", "X-Visitor-Id": visitorId(), "X-Workshop-Token": workshopToken() ?? "", "X-Tender-Token": tenderToken() ?? "", "X-Room-Seat": roomSeatToken() ?? "" },
    body: args === undefined ? undefined : JSON.stringify(args),
  });
  const data = await readApiJson(response);
  if (!response.ok) noteWorkshopFaded(response, data);
  if (!response.ok) throwApiError(response, data);
  return data as T;
}

// ── The room layer's own endpoints (server/src/rooms.ts) ────
export interface RoomEnterResult {
  ok: true; code: string; door: "instance" | "homeland"; seatToken: string;
  hostName: string; isHost: boolean;
  /** JOIN BY CODE (Nigel, 2026-12-20): host's shareable code. */
  joinCode?: { code: string; expiresAt: number } | null;
  you: { tenderId: number | null; name: string; tileId: number | null; watcher: boolean };
}
export interface RoomSeatView {
  tenderId: number | null; name: string; watcher: boolean; isHost: boolean;
  tileId: number | null; away: boolean; classKey: string | null; weaponKey: string | null; level: number;
  /** The seat Tender's own homeland body (THE ROOM'S BODY
   *  LAW, 2026-10-28): its pool and its blackout, served so
   *  a fallen guest reads as fallen at the Table. */
  body: { hp: number; maxHp: number; down: boolean } | null;
}
/** THE ROOM'S PACK (Nigel, ruled 2026-10-28 12:54): the
 *  room pack's dealing law, served to every seat. */
export type RoomPackMode = "manual" | "roundrobin" | "dealer";
export interface RoomPackView {
  mode: RoomPackMode; hostTenderId: number | null; hostName: string;
  next: { tenderId: number; name: string } | null;
}
export interface RoomStateView {
  ok: true; code: string; door: "instance" | "homeland"; hostName: string;
  seats: RoomSeatView[];
  seed: { level: number; stage: string; fedEnergy: number } | null;
  tale: { at: number; kind: string; name?: string; text: string }[];
  landDoor: { privacy: "public" | "password"; hasPassword: boolean };
  pack: RoomPackView;
  joinCode?: { code: string; expiresAt: number } | null;
}
export const roomApi = {
  enter: (args: { door: "homeland" | "starseed" | "room" | "join" | "code"; room?: string; password?: string; watch?: boolean; name?: string; joinCode?: string }) =>
    postPath<RoomEnterResult>("/api/room/enter", args),
  state: () => postPath<RoomStateView>("/api/room/state"),
  stand: (tileId: number) => postPath<{ ok: true; tileId: number }>("/api/room/stand", { tileId }),
  roll: (args: { label?: string; sides?: number; count?: number }) =>
    postPath<{ ok: true; rolls: number[]; total: number; sides: number }>("/api/room/roll", args),
  tell: (text: string) => postPath<{ ok: true }>("/api/room/tell", { text }),
  setDoor: (args: { privacy: "public" | "password"; password?: string }) =>
    postPath<{ ok: true; privacy: string }>("/api/room/door", args),
  joinCode: (act: "new" | "revoke") => postPath<{ ok: true; joinCode: { code: string; expiresAt: number } | null }>("/api/room/join-code", { act }),
  leave: () => postPath<{ ok: true }>("/api/room/leave", {}),
};
