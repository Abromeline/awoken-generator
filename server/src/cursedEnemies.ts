/* ── THE CURSED-LAND ENEMIES (Nigel, 2026-12-16) ─────
 * Walker, mauler, worm, moth, the true Fray (Nigel's
 * flipbook: tall full-width spike branching like a bastion
 * crown, six twig legs bending at three joints, spider
 * tripod gait) and the Creeper (the ink-mass beetle Nigel
 * kept and renamed 2026-12-16 — it was built by mistake
 * from the old AI-generated fray image, quarantined; it is
 * NOT the Fray) — approved rigs
 * (~/workspace/cursed-enemy-examples-2026-12-16) brought into
 * the real game. This module is the species law in one place:
 * sizes, stats, boldness, caps, spawn weights and the worm's
 * split arithmetic. The living battle (actions.ts
 * settleHomelandBattle) walks and strikes them through the
 * SAME roads as every other dark thing — homeland_wanderers
 * rows, d20+bonus vs AC, the AC-ratio damage equation,
 * fellDark -> creditBattleKill for loot/exp/energy/matter.
 * Kind encoding on the wanderer row: the species word for the
 * small (regular) size, `<species>_m` medium, `<species>_l`
 * large; the walker's summoned ghost is `ghostwalker`. That
 * keeps every existing kind-keyed table (enemyAC defaults,
 * HOMELAND_DARK_HP/POWER/SPEED, FELL_ENERGY, dark bits)
 * reading the right row with no parallel system.
 *
 * Nigel's rulings carried here:
 *  · small = regular spawn; larger rarer, higher AC + HP.
 *  · boldness: worm 3, moth 5, mauler 1, walker 2 — group
 *    (same species, chain-linked near) below threshold
 *    wanders cursed land; at threshold heads in / attacks.
 *  · walkers stay in place, summon translucent dark-green
 *    ectoplasmic ghost walkers that rush in.
 *  · regular worm 3 HP; death splits into 3 at 1/3 full HP,
 *    recursively until the division would be under 1
 *    (27 -> 3x9 -> 9x3 -> 27x1, and 1 HP just dies).
 *  · spawn only from cursed tiles, shadow pooling first.
 *  · walker is the MOST FREQUENT enemy (2026-12-16 11:37):
 *    armies of ghost skeletons wandering the cursed fields.
 * Keeper measures (flagged, Nigel to strike): the exact
 * AC/HP/power/speed table, medium ~1/8, large ~1/25, and
 * the exact weights/caps that carry the walker ruling. */

export type CursedSpecies = "walker" | "mauler" | "worm" | "moth" | "fray" | "creeper";
export const CURSED_SPECIES: CursedSpecies[] = ["walker", "mauler", "worm", "moth", "fray", "creeper"];

/** Size class: 0 small (regular), 1 medium, 2 large (boss). */
export type CursedSize = 0 | 1 | 2;

export interface CursedStats {
  /** AC bonus above base 10 (enemyAC.ts reads the same numbers
   *  as its defaults; workshop record can still override). */
  acBonus: number;
  hp: number;
  /** d6 rolled per landed blow, as every dark kind's power. */
  power: number;
  /** Table DARK_SPEED scale (enemySecPerHex shapes pace). */
  speed: number;
  /** Client model scale multiplier over the example rig. */
  scale: number;
}

/* ENEMY SIZE HALVED (Nigel, 2026-12-22): every scale below is half its former measure, Dougie included once (1 -> 0.5, never 0.25 on merge). */
/* HP shape: medium ~x2 small, large ~x4 small (concepts
 * proposal AC+3 / HPx4 for large, medium interpolated +1 AC).
 * Worm HP is ruled: small 3, and the split law sets medium 9,
 * large 27. Walker is the tank/summoner, mauler the charger,
 * moth fragile. */
export const CURSED_STATS: Record<CursedSpecies, [CursedStats, CursedStats, CursedStats]> = {
  walker: [
    { acBonus: 2, hp: 8, power: 2, speed: 1, scale: 0.475 },
    { acBonus: 3, hp: 16, power: 3, speed: 1, scale: 0.65 },
    { acBonus: 5, hp: 32, power: 4, speed: 1, scale: 0.875 },
  ],
  mauler: [
    { acBonus: 2, hp: 6, power: 2, speed: 3, scale: 0.45 },
    { acBonus: 3, hp: 12, power: 3, speed: 3, scale: 0.6 },
    { acBonus: 5, hp: 24, power: 4, speed: 3, scale: 0.8 },
  ],
  worm: [
    { acBonus: 1, hp: 3, power: 1, speed: 1, scale: 0.425 },
    { acBonus: 2, hp: 9, power: 2, speed: 1, scale: 0.6 },
    { acBonus: 4, hp: 27, power: 3, speed: 1, scale: 0.825 },
  ],
  moth: [
    { acBonus: 2, hp: 4, power: 1, speed: 3, scale: 0.425 },
    { acBonus: 3, hp: 8, power: 2, speed: 3, scale: 0.575 },
    { acBonus: 5, hp: 16, power: 3, speed: 3, scale: 0.775 },
  ],
  /* The Fray as itself: small keeps its standing body
   * exactly (3 hp / 1 power / AC 11 / speed 3 — the old
   * kind's own numbers), medium x2, large x4 +3 AC. */
  fray: [
    { acBonus: 1, hp: 3, power: 1, speed: 3, scale: 0.275 },
    { acBonus: 2, hp: 6, power: 2, speed: 3, scale: 0.375 },
    { acBonus: 4, hp: 12, power: 3, speed: 3, scale: 0.5 },
  ],
  /* The Creeper (Keeper measures, Nigel to strike): the
   * kept beetle body, a step tougher than the Fray. */
  creeper: [
    { acBonus: 2, hp: 4, power: 1, speed: 3, scale: 0.31 },
    { acBonus: 3, hp: 8, power: 2, speed: 3, scale: 0.425 },
    { acBonus: 5, hp: 16, power: 3, speed: 3, scale: 0.575 },
  ],
};

/* ── DOUGIE (Nigel, 2026-12-16) ─────────────────────────
 * His gargantuan sky manta (his OBJ, much-darker deep-sea
 * manta skin, movement slowed 90% with the wave rolling
 * centre -> wingtips; appendages are gargantuan wings
 * displacing massive air to stay afloat). His attack, in
 * Nigel's words: "As he flies over the columns he turn
 * enemy matter into the ghost skeletons" — the small ghost
 * skeleton walkers rise in mass from the enemy matter his
 * flight passes over. Matter becomes them; nothing is
 * conjured. Keeper measures (flagged, Nigel to strike):
 * flight cadence, pace, conversion rate and caps below. */
export const DOUGIE_STATS: CursedStats = { acBonus: 4, hp: 60, power: 0, speed: 1, scale: 0.5 };
/** First flight waits this long after first sight (online). */
export const DOUGIE_FIRST_FLIGHT_MS = 4 * 60_000;
/** Between flights, online only (anti-Duolingo: nothing
 *  gathers offline; the clock only arms while present). */
export const DOUGIE_FLIGHT_MIN_MS = 8 * 60_000;
export const DOUGIE_FLIGHT_MAX_MS = 12 * 60_000;
/** One crossing, then he is gone over the rim. */
export const DOUGIE_FLIGHT_MS = 120_000;
/** Axial tiles per second — a gargantuan thing, slow. */
export const DOUGIE_PACE = 0.32;
/** Enemy-matter bits one small ghost skeleton costs. */
export const DOUGIE_BITS_PER_GHOST = 3;
/** His shadow over the columns: conversion radius, axial. */
export const DOUGIE_RAISE_RADIUS = 1.7;
/** Mass, bounded: ghosts alive per land while Dougie flies
 *  (walker-summoned ghosts share the same ceiling), and
 *  inserts per 500 ms battle step (write-load guard). */
export const DOUGIE_GHOST_CAP_PER_LAND = 30;
export const DOUGIE_RAISE_BUDGET_PER_STEP = 4;
/** Dougie-raised ghosts linger longer than a walker's. */
export const DOUGIE_GHOST_TTL_MS = 60_000;

/** The ghost walker: same model, translucent ectoplasm. */
export const GHOST_STATS: CursedStats = { acBonus: 1, hp: 3, power: 1, speed: 4, scale: 0.31 };

/** Nigel's boldness: group size needed to attack, not wander. */
export const CURSED_BOLDNESS: Record<CursedSpecies, number> = {
  worm: 3, moth: 5, mauler: 1, walker: 2,
  fray: 3, // Keeper measure (no ruling yet): a knot of three dares the lunge
  creeper: 2, // Keeper measure (no ruling yet)
};

/** Alive caps per land (ghosts separate). Walker-dominant
 *  per Nigel 2026-12-16 11:37 — walker cap 10 of a total
 *  cap held at 20, so the army grows by squeezing the
 *  other species, not by unbounded bodies (perf/write). */
export const CURSED_CAPS: Record<CursedSpecies, number> = {
  walker: 10, mauler: 4, worm: 8, moth: 6, fray: 6, creeper: 4,
};
export const CURSED_TOTAL_CAP = 20;
export const GHOST_CAP_PER_WALKER = 4;
export const GHOST_CAP_PER_LAND = 20;

/** Spawn attempt weights: walker half of all spawns, the
 *  most frequent enemy by far (Nigel, 2026-12-16 11:37). */
export const CURSED_SPAWN_WEIGHTS: Record<CursedSpecies, number> = {
  walker: 50, fray: 14, creeper: 12, mauler: 10, worm: 8, moth: 6,
};

/** One spawn attempt every 45–75 s while online (proposal). */
export const CURSED_SPAWN_MIN_MS = 45_000;
export const CURSED_SPAWN_MAX_MS = 75_000;
/** Shadow pools this long before the body emerges (warning). */
export const CURSED_POOL_MS = 4_000;
/** Emergence (unfold / claw up / pour out / unfold wings). */
export const CURSED_EMERGE_MS = 2_500;
/** Medium ~1 in 8, large ~1 in 25 (Keeper measures). */
export const CURSED_MEDIUM_CHANCE = 1 / 8;
export const CURSED_LARGE_CHANCE = 1 / 25;
/** Never more than one large alive; 5 min cooldown after one dies. */
export const CURSED_LARGE_COOLDOWN_MS = 5 * 60_000;
/** Walker summons a ghost every ~6 s while bold; ghost
 *  lives ~40 s — long enough for armies to wander the
 *  cursed fields, bounded by the caps above. */
export const GHOST_SUMMON_MS = 6_000;
export const GHOST_TTL_MS = 40_000;
/** Perf/write guard: at most this many ghost rows inserted
 *  per 500 ms battle step, however many walkers fall due
 *  together — the army gathers over seconds, never in one
 *  burst of inserts. Excess walkers retry a second later. */
export const GHOST_SUMMON_BUDGET_PER_STEP = 2;
/** Boldness group link distance, axial units (proposal ~3). */
export const CURSED_GROUP_LINK = 3.5;

export function cursedKind(species: CursedSpecies, size: CursedSize): string {
  return size === 0 ? species : size === 1 ? `${species}_m` : `${species}_l`;
}

export function parseCursedKind(kind: string): { species: CursedSpecies; size: CursedSize } | null {
  for (const sp of CURSED_SPECIES) {
    if (kind === sp) return { species: sp, size: 0 };
    if (kind === `${sp}_m`) return { species: sp, size: 1 };
    if (kind === `${sp}_l`) return { species: sp, size: 2 };
  }
  return null;
}

export function isCursedKind(kind: string): boolean {
  return kind === "ghostwalker" || parseCursedKind(kind) !== null;
}

export function cursedStatsFor(kind: string): CursedStats | null {
  if (kind === "ghostwalker") return GHOST_STATS;
  const p = parseCursedKind(kind);
  return p ? CURSED_STATS[p.species][p.size] : null;
}

/** Roll a size for a fresh spawn. `largeAllowed` folds in the
 *  one-large-alive cap and the post-large cooldown. */
export function rollCursedSize(rand: () => number, largeAllowed: boolean): CursedSize {
  const r = rand();
  if (largeAllowed && r < CURSED_LARGE_CHANCE) return 2;
  if (r < CURSED_LARGE_CHANCE + CURSED_MEDIUM_CHANCE) return 1;
  return 0;
}

/** Weighted species pick; species at cap are skipped by caller
 *  passing only the species with room. */
export function pickCursedSpecies(rand: () => number, withRoom: CursedSpecies[]): CursedSpecies | null {
  if (!withRoom.length) return null;
  const total = withRoom.reduce((s, sp) => s + CURSED_SPAWN_WEIGHTS[sp], 0);
  let r = rand() * total;
  for (const sp of withRoom) {
    r -= CURSED_SPAWN_WEIGHTS[sp];
    if (r <= 0) return sp;
  }
  return withRoom[withRoom.length - 1];
}

/** The worm split law: children HP on death, or null when the
 *  division would be under 1 (a 1-HP worm just dies; a 3-HP
 *  worm leaves 3x1). Full HP is the measure, not the wound. */
export function wormSplitChildren(maxHp: number): number[] | null {
  const child = maxHp / 3;
  if (!(child >= 1)) return null;
  return [child, child, child];
}

/** Size class a worm of this full HP wears (split children). */
export function wormSizeForHp(maxHp: number): CursedSize {
  if (maxHp >= 27) return 2;
  if (maxHp >= 9) return 1;
  return 0;
}

export interface BoldBody { id: number; species: CursedSpecies; q: number; r: number }

/** Boldness groups: same species chain-linked within
 *  CURSED_GROUP_LINK axial units. Returns id -> group size.
 *  A body is bold when its group size meets the species
 *  threshold (mauler 1: always bold). Live meter: deaths
 *  shrink the group and survivors break off (proposal). */
export function boldGroupSizes(bodies: BoldBody[]): Map<number, number> {
  const parent = new Map<number, number>(bodies.map((b) => [b.id, b.id]));
  const find = (x: number): number => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    return root;
  };
  const dist = (a: BoldBody, b: BoldBody) =>
    (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      if (bodies[i].species !== bodies[j].species) continue;
      if (dist(bodies[i], bodies[j]) <= CURSED_GROUP_LINK) {
        parent.set(find(bodies[i].id), find(bodies[j].id));
      }
    }
  }
  const counts = new Map<number, number>();
  for (const b of bodies) counts.set(find(b.id), (counts.get(find(b.id)) ?? 0) + 1);
  const out = new Map<number, number>();
  for (const b of bodies) out.set(b.id, counts.get(find(b.id)) ?? 1);
  return out;
}

export function isBold(species: CursedSpecies, groupSize: number): boolean {
  return groupSize >= CURSED_BOLDNESS[species];
}

/* ── 3D ENEMIES ONLY on the homeland (Nigel, 2026-12-16) ──
 * "Remove current 2D enemies from the 3D game, replace with
 * 3D additions." The old kinds (fray/hollow/unraveler/tangle)
 * no longer spawn into homeland_wanderers by ANY road — the
 * cradle's ring births are retired (the cursed director above
 * is the ambient pressure), and every other homeland road
 * (purify defence, depth pressure, first-seed rising, the
 * Root's calling, a landed incursion column) births a cursed
 * species instead, walker-weighted on the director's weights.
 * The Fray has since rejoined as itself (Nigel, 2026-12-16:
 * "Integrate Fray with 3D enemies") — its kind word is the
 * species word, so a standing fray row IS the 3D Fray and is
 * never converted. The other old kinds still stand
 * where they are 2D by nature: the Table's own dealt dark and
 * the battleground/tutorial faces (parity gap flagged in the
 * build report — one-map law). */

/** The retired homeland kinds. Rows still wearing one are
 *  converted in place (convertOldDarkRows in actions.ts). */
export const OLD_DARK_KINDS = ["hollow", "unraveler", "tangle"] as const;
export function isOldDarkKind(kind: string): boolean {
  return (OLD_DARK_KINDS as readonly string[]).includes(kind);
}

/** What a standing old-kind row becomes, by nearest body:
 *  hollow (4/1) ->
 *  moth (4/1); unraveler (5/2) -> mauler (6/2); tangle
 *  (7/2) -> walker (8/2). Keeper measures, Nigel to strike. */
export const OLD_KIND_REPLACEMENT: Record<string, string> = {
  hollow: "moth", unraveler: "mauler", tangle: "walker",
};

/** One homeland birth off the old roads (purify defence,
 *  depth pressure, seed rising, Root calling): species on
 *  the director's walker-weighted weights; intensity deepens
 *  size, never to large — the director owns the large (one
 *  alive, cooldown), these roads must not mint bosses past
 *  that law. Medium ~1/8 at intensity 3, ~1/4 at 4+. */
export function pickHomelandCursedKind(intensity: number, rand: () => number): string {
  const species = pickCursedSpecies(rand, CURSED_SPECIES) ?? "walker";
  const mediumChance = intensity >= 4 ? 0.25 : intensity >= 3 ? 0.125 : 0;
  const size: CursedSize = rand() < mediumChance ? 1 : 0;
  return cursedKind(species, size);
}
