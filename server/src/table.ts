/**
 * THE TABLE — the server half of the Discord Activity
 * (design of record: ~/workspace/discord-voice/TABLE-DESIGN.md).
 *
 * P0 — THE EMPTY TABLE (the plumbing proof, built 2026-10-15):
 * the Activity launches, each opener is NAMED (Discord sign-in through
 * the Embedded App SDK's OAuth code, exchanged here; or a doorway-test
 * name while Discord is not yet configured on the server), seated
 * players see each other in the Party zone, and each is dealt a
 * DIFFERENT test hand that is sent to their socket and nowhere else —
 * privacy by architecture, not by promise: a hand exists only in its
 * owner's payload. Dice are rolled here, where the referee can witness
 * them, and written into the shared Tale. Personal notes and the typed
 * inventory persist per player (table_profiles) and are likewise only
 * ever sent to their owner.
 *
 * What P0 deliberately does NOT do (later phases, per the design):
 * real decks and account binding (P1), summoning and referee combat
 * (P1), the Storytender's Panel and campaign persistence (P2). The
 * room state is in memory; a server restart clears the room but never
 * a profile.
 */

import { randomUUID, randomInt } from "node:crypto";
import type { Server } from "node:http";
import type { Express, Request, Response } from "express";
import { WebSocketServer, WebSocket } from "ws";
import { eq } from "drizzle-orm";
import { db, schema, sqlite, withWriteContext } from "./store.js";
import { DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET } from "./config.js";
import { tenderOwnerKey, hashPassword, verifyPassword, tenderFromToken } from "./tenders.js";
import { awakenedPayloadById, calculateMaxEnergy, resolveCurrentEnemyArt, handlers, incursionRoster, stagedIdsFor, payFellDrip, addAspectPoints, HOMELAND_CAST_RING, bulwarkShieldCountFor, rockWallHpForLevel, grantDividedXpPot, XP_PER_ATTACK, seedLevelForFed, seedStageForLevel, SEED_FED_FOR_LEVEL_2, SEED_FED_FOR_LEVEL_3, tenderStandingFeedRateFor, LIGHTHOUSE_SHADOW_UPKEEP_PER_MINUTE, PROTECTION_ONLINE_GAP_MS, shadowDropChanceFor, LIGHT_DARK, LIGHT_FAINT, LIGHT_FIGHTING, LIGHT_BEACON_RADIUS, LIGHT_BURN_DIE, LIGHT_BURN_TICK_S, type AttunementElement, recentWorldEvents, waterView, islandEntities, islandMarchRows, PURIFIED_WATER_DAMAGE_PER_SEC, recordPurifiedWaterHit } from "./actions.js";
import { enemyACFor, enemyArmorBonus, strikeTargetAcFor, ENEMY_AC_BASE, ENEMY_ARMOR_DEFAULTS } from "./enemyAC.js";
import { rollFellDrops, drainDropNotices, rollFellTake, describeDrops, dropDisplayName, addToInventory, inventoryCanHold, type FellDrop } from "./drops.js";
import { getTenderProgress, healTierForLevel, healAmountForLevel, tenderMaxHpForLevel, awardTenderExp } from "./tenderExp.js";
import { refreshGrimoire, spellByKey, healSpell, hpForCast, spendAttunement, attunementPools, attunementLevel, pageSlotsCastFor, pageHueFor, castHuesFor, pourLaidFor } from "./grimoire.js";
import { COLUMNS_PER_TERRITORY, spellGraphChangesFor, behaviourIntentFor, blueprintActionReady, blueprintEventEnter, blueprintEventLeave, type BehaviourIntent, worldIntentFor, type WorldEventKind } from "./blueprints.js"; // BLUEPRINTS (Nigel, 2026-12-20): the same graphs drive both grounds — Discord is the same game
import { parseCursedKind, CURSED_BOLDNESS, CURSED_GROUP_LINK } from "./cursedEnemies.js";
import { reagentEmpowermentFor, consumeReagentSet, empoweredCastPrice, REAGENT_EMPOWERMENT_BONUS, type ReagentEmpowerment } from "./reagentSets.js";
import { workingEffects, skillAttunementGrants, companyCapFor, heartEffects, summonersPowerFor, attuneReachFor, fxSum, companyAcBonusFor, companyAttackBonusFor, curseReliefFor, bindingHealBonusFor, bindingHealRangeFor, witchCastCostFor, witchMiscastRefundFor, witchCompanyScopeFor, quicknessSpeedFor } from "./skills.js";
// CURSED FRONTIER RINGS (Nigel, 2026-12-15): one-map law —
// a cursed tile minted by this loader's hole-fill stands at
// home with the same procedural relief (mountains, plains,
// river valleys) the homeland frontier deals.
import { frontierSeedFor, frontierElementAt, stampFrontierRelief } from "./cursedFrontier.js";
export { summonersPowerFor } from "./skills.js";
export { attuneReachFor } from "./skills.js";
import { partyIdsFor, partyCapFor, isPartyMember, tryAddPartyMember, removePartyMember } from "./party.js";
import { companyBonusesFor } from "./companies.js";
import { entranceSpellKeyFor } from "./entrance.js";
import { tutorialHomeWaitingFor } from "./entranceRoad.js";
import { spellUnlocked as spellUnlockedSync } from "./spellPoints.js";

const TABLE_CONFIGURED = Boolean(DISCORD_CLIENT_ID && DISCORD_CLIENT_SECRET);
const MAX_SEATED = 8; // ruled 2026-10-15 at 5 Tenders to a table; raised to 8 by Nigel 2026-10-18, the night the map grew to 127 tiles
/** AWAY SEATS (Nigel, 2026-10-19): a dropped connection is a
 *  Tender stepping away, not leaving — their seat is held this
 *  long before it lapses into a true leaving. Env-tunable for
 *  the test harness. */
const AWAY_GRACE_MS = Number(process.env.TABLE_AWAY_GRACE_MS || 600_000);
/** REINFORCEMENTS' ROAD (Nigel, 2026-10-20: four minutes;
 *  RE-RULED Nigel, 2026-10-23 07:21–07:25 — Recovery R6):
 *  how long a reinforcement walks to the Table when NO
 *  bastion plays. With a bastion in play the air drop is
 *  instant, and on the homeland reinforcements are instant —
 *  this road is walked at the Table alone, and only while no
 *  bastion plays. Env-tunable for the test harness, as
 *  AWAY_GRACE_MS is. The duration itself never moved: it is
 *  the road's own four minutes, restored with the door. */
const REINFORCEMENT_MS = Number(process.env.TABLE_REINFORCEMENT_MS || 240_000);
const REINFORCEMENT_MINUTES = Math.max(1, Math.round(REINFORCEMENT_MS / 60_000));
/** The fall measure: a truly dissipated Awoken re-coalesces
 *  in four hours — the homeland's dispersal writes the same
 *  span on awakened.dispersed_until (actions.ts). */
const RECOALESCE_MS = 4 * 60 * 60 * 1000;
const TALE_CAP = 100;

interface TableCard {
  id: string;
  name: string;
  power: number;
  toughness: number;
  element: string;
  /** Real-deck cards only: the Awoken's true card face, exactly as
   *  the site serves it, plus its level and ledger id. Stand-in
   *  cards carry none of these and show their glyph face. */
  art?: string;
  level?: number;
  awokenId?: number;
  /** FATE: the worn pieces (body, arms, head, aura), each
   *  rolling its own element's die when the Awoken strikes. */
  parts?: { element: string; power: number }[];
  /** THE SHIELD'S PARTS (the shield law, Nigel 2026-10-22):
   *  EVERY layer of the creature's payload, in payload order,
   *  carrying its own element alone — background, body, arms,
   *  aura, head and aspect layers alike, with NO category
   *  filter, exactly the layers the homeland's rollShieldFor
   *  reads off parseLayers in actions.ts. This is a separate
   *  reckoning from `parts` above: Fate's damage and the march
   *  pace read `parts`, and neither of those laws is this one,
   *  so `parts` must not grow to serve the shield. Real-deck
   *  cards only (built by cardFromPayload, which sets this
   *  field even when a payload somehow carries no layers);
   *  stand-in cards carry none, and shieldPoolFor keeps the
   *  old fallback for them. */
  shieldParts?: { element: string }[];
  /** The piece art itself (source, category, current image URL),
   *  so the field can stand the Awoken as a cutout — the battleground's
   *  own sources — never the flattened card face (Nigel, 2026-10-18:
   *  no backgrounds behind the figures at the Table). */
  layers?: { source_id: string; category: string; imageUrl: string | null }[];
}

/** The stand-in pool: the company an UNBOUND seat brings.
 *  Bound seats bring their Tender's party instead (the
 *  strict party law) — never this pool. */
const TEST_POOL: Omit<TableCard, "id">[] = [
  { name: "Warden of Small Rains", power: 3, toughness: 4, element: "tide" },
  { name: "Keeper of the Low Bell", power: 2, toughness: 5, element: "stone" },
  { name: "Mothwing Herald", power: 4, toughness: 2, element: "sky" },
  { name: "Rootbound Confessor", power: 1, toughness: 6, element: "root" },
  { name: "Ashen Choirling", power: 5, toughness: 3, element: "stone" },
  { name: "The Patient Knife", power: 6, toughness: 2, element: "sky" },
  { name: "Mender of Torn Sails", power: 2, toughness: 3, element: "tide" },
  { name: "Gloaming Pilgrim", power: 3, toughness: 3, element: "root" },
  { name: "Spark of the First Forge", power: 7, toughness: 4, element: "sky" },
  { name: "Hushkeeper", power: 1, toughness: 2, element: "tide" },
];

interface Player {
  key: string;
  name: string;
  watcher: boolean;
  /** CAMPAIGN (Phase B, 2026-10-18): the Storytender's seat —
   *  she holds no hand, is no combatant, and is never counted
   *  among the seated Tenders. Only in campaign rooms. */
  storytender?: boolean;
  /** THE WHEEL'S COMPANY (Nigel, 2026-10-21 16:26 — the wheel
   *  summoning law): the cards this seat can call by the action
   *  wheel's summon cast. For a bound seat that is the Tender's
   *  PARTY alone (the strict party law), members not currently
   *  fielded at this Table; for an unbound seat, the stand-in
   *  pool it brought. The deck hand this field replaces is
   *  RETIRED — nothing is dealt any more. The full source set
   *  (before the fielded are set aside) rides in companySource
   *  for unbound seats; bound seats rebuild from the ledger. */
  company: TableCard[];
  /** The unbound seat's stand-in pool, minted at the join —
   *  its company's source, from which the fielded are set
   *  aside at every refresh. Bound seats carry none. */
  companySource?: TableCard[];
  /** The company's freshness mark: a signature of what it was
   *  built from (party ids + this seat's fielded), and when.
   *  sendState refreshes the company when the signature turns
   *  or a few seconds pass (a member's re-coalescence ending
   *  writes no signature change, so time covers it). */
  companySig?: string;
  companyAt?: number;
  notes: string;
  inventory: string[];
  /** The Tender this seat is bound to (display name), or null when
   *  the seat holds stand-in cards. */
  bound?: string | null;
  /** The bound Tender's CHOSEN class (the Class Gate, 2026-10-19) —
   *  their figure at the Table wears it; null for unbound seats. */
  classKey?: string | null;
  /** THE RUNIC WEAPON (Nigel, 2026-10-19): floats at his side. */
  weaponKey?: string | null;
  /** THE WEAPON CONTRACT (Phase C): the wielded weapon's own
   *  standing, read fresh from its tender_weapons row (via the
   *  progress view's arsenal entry, with the row itself as the
   *  fallback) at bind time and at every wield — level, attuned
   *  element and depth, and the Manifest / Signature nodes.
   *  Defaults (Lv 1, unattuned, no nodes) when no row stands. */
  weaponLevel?: number;
  weaponElement?: string | null;
  weaponDepth?: number;
  weaponManifest?: boolean;
  weaponSignature?: boolean;
  /** The seat's Tender standing (Tender EXP, 2026-10-16): a
   *  bound seat carries its Tender's true level and what it
   *  unlocks; a stand-in seat stands at Lv 1. */
  tenderLevel: number;
  healTier: number;
  healAmount: number;
  wardRuneUnlocked: boolean;
  /** THE DISCORD DOOR (ENTRANCE BUILD 3, 2026-11-02): the
   *  starting spell this seat's Tender chose at the door
   *  (visitors.entrance_spell, read at the seat's making) —
   *  the one working the Lv 3 ward/rune gates below do not
   *  hold back for them, exactly as castMapWorking reads the
   *  same record on the homeland. Null for everyone else. */
  startingSpellKey?: string | null;
  /** THE DISCORD DOOR AMENDMENT (Nigel's ruling, 2026-11-08):
   *  this seat's Tender came through the Discord door, its
   *  door is walked, and its tutorial — the award road — has
   *  not yet begun at home. Read at the seat's making from the
   *  road's own ledger (entranceRoad's tutorialHomeWaitingFor);
   *  the Table face shows such a seat the button that starts
   *  the tutorial back at home. A pure reading: nothing on
   *  the road is witnessed or paid at this Table, ever. */
  tutorialHomeWaiting?: boolean;
  /** SPELL POINTS (Nigel, 2026-11-03): the pages this seat's
   *  Tender has unlocked with spell points — read from the
   *  progress view at bind and refreshed as EXP lands, so
   *  the wheel's face judges the same ledger the homeland
   *  book does. A seat with no Tender behind it holds no
   *  book (unlockedSpells null) and its offerings stand on
   *  the Lv 3 law alone, as stand-ins always have. The cast
   *  doors below read the ledger FRESH at the cast; these
   *  fields serve the wheel's display only. */
  unlockedSpells?: string[] | null;
  /** The Tender's HP for this sitting — full until the
   *  referee deals damage; by level, per the HP law. */
  tenderHp: number;
  maxTenderHp: number;
  /** True once this seat's Tender has fallen in the battle. */
  fallen: boolean;
  /** THE STARSEED AT THE TABLE (the battle port — Twelve
   *  #1, 2026-10-25): this seat's feeding credit and anchor,
   *  reckoned exactly as the homeland's feeding reckons
   *  them — credit gathers only while her own figure
   *  stands ON the seed's tile (the Tender's own standing,
   *  Nigel 2026-10-25, carried to this ground by the
   *  both-grounds law; the company's passive draw that
   *  stood in this reckoning at the port was struck the
   *  same morning, 12:19 — no Awoken's presence feeds
   *  any seed now), and the anchor walks at every
   *  reckoning so absent time banks nothing. Only a seat
   *  present in the room (not stepped away) feeds at all:
   *  presence is the law. */
  seedFeedCredit?: number;
  seedFeedAnchorAt?: number;
  /** Second Wall (the Zodiac, tranche one): this battle's
   *  half-cost ward has been spent. Reset at every deal. */
  secondWallUsed?: boolean;
  /** Steady Attention (the Heart, 2026-10-18): this battle's
   *  first-working discount (−1✦) has been spent — one flag
   *  shared by wards and runes. Reset at every deal. */
  steadyUsed?: boolean;
  /** Tranche one, per battle: the Second Thread spent? */
  secondThreadUsed?: boolean;
  /** Tranche one, per battle: the Ground's memory spent? */
  groundRemembered?: boolean;
  /** The tender-progress owner key for bound seats — where
   *  battle EXP is paid. Null for stand-in seats. */
  expKey: string | null;
  /** The seat's attunement pools (whole points), served for
   *  the Attune act — refreshed at the cast; the referee
   *  re-reads the pool itself before any point is spent.
   *  Null unbound. */
  pools: Record<string, number> | null;
  /** The colour each of this seat's casts will wear, derived
   *  from their pages' standing in the book (castHuesFor) —
   *  served with the seat's own state so the player sees the
   *  element before the tap. Read at the seat, refreshed on
   *  the room's pulse; the cast doors themselves always
   *  derive fresh (pageHueFor), so a stale serving can only
   *  mislabel, never miscast. Null/empty unbound. */
  castHues?: Record<string, string>;
  castHuesAt?: number;
  /** The company this seat can NOT call, and where each
   *  stands instead (the Table Fix Pass, 2026-10-20):
   *  Awokin on the Tender's homeland field, or staged at
   *  their bastion — one body, one place (Station 4), but
   *  NAMED beside the seat's company instead of silently
   *  missing. A seat-time reckoning, as the company is. */
  elsewhere?: { name: string; element: string; where: "fielded" | "staged" }[];
  /** This sitting's energy: for a bound seat, the game's own max
   *  energy for that Tender, calculated from their whole roster by
   *  the one law (calculateMaxEnergy) — all of it, as ruled. */
  energy: number;
  maxEnergy: number;
  /** THE STANDING RECKONING behind the living maximum (the
   *  bonus for the unfielded, Nigel 2026-10-21): the seat's maximum as it
   *  stands with NOTHING of this seat's fielded — calculateMax
   *  Energy plus the Heart's Deep Breath where it stands. The
   *  living `maxEnergy` is this reckoning minus the shares of
   *  the Awokin currently fielded at this Table, re-reckoned
   *  at the field's seams (reckonSeatEnergy). Bound seats
   *  only; unbound seats keep their flat portion and carry
   *  none. */
  standingMaxEnergy?: number;
  /** THE TENDER ON THE FIELD (Nigel, 2026-10-19): where this
   *  Tender stands on the instance — a tile id, derived from
   *  `pos` by the continuous referee. The Tender arrives at
   *  their landing tile and glides from there. The
   *  Storytender holds no ground — she deals. */
  hex?: string;
  pos?: Pt;
  target?: Pt | null;
  /** The runic weapon's next strike moment, and its tally. */
  weaponNext?: number;
  weaponKills?: number;
  /** When this Tender last cast a working — the room's screens
   *  play their casting gesture from it. */
  castAt?: number;
  /** REINFORCEMENTS STILL IN FLIGHT (the Party, build 2;
   *  the road RETIRED by the wheel law, 2026-10-21, then
   *  RE-RULED Nigel, 2026-10-23 07:21–07:25 — Recovery R6):
   *  the wheel calls reinforcements again — a deck Awoken
   *  named at the wheel walks this road when no bastion
   *  plays, and its membership lands when the timer completes
   *  if the battle still stands (settleReinforcements); a
   *  battle's end closes the road with its price returned
   *  whole. `cost` is what the road charged and `fromBank`
   *  which purse it was charged from, so a refund returns to
   *  the same purse. */
  incoming?: { awakenedId: number; name: string; arrivesAt: number; cost: number; fromBank: boolean }[];
  /** THE DECK THE WHEEL CAN CALL REINFORCEMENTS FROM
   *  (Recovery R6): this seat's Tender's owned Awoken that
   *  could be called in — not in the party, not already on
   *  the road, not fielded here, not kept at a post —
   *  rebuilt beside the company (same freshness watch), each
   *  with the road's price (its summon price). Bound seats
   *  only; this seat's eyes only, as the company is. */
  reinforcements?: { awakenedId: number; name: string; art: string | null; power: number; cost: number }[];
  reinforcementsSig?: string;
  reinforcementsAt?: number;
  /** This seat was dealt the instance host's staged company
   *  alone (Station 4) — the one standing exception to the
   *  law that a bound seat summons only its party. */
  stagedDeal?: boolean;
}

/** An Awoken standing on the field. The card rides inside it whole,
 *  so a recall returns exactly what was cast. */
interface FieldUnit {
  hex: string;
  pos: Pt;
  target: Pt | null;
  speedPx?: number;
  card: TableCard;
  hp: number;
  maxHp: number;
  /** FATE: the shield — the sum of the parts (shieldPoolFor),
   *  rolled at the summoning. Mitigated harm burns it before HP. */
  shield: number;
  maxShield: number;
  /** FATE: the speed gauge — swifter elements bank extra
   *  strikes (the same 1–5 scale as the to-hit bonus). */
  speedGauge: number;
  ownerKey: string;
  ownerName: string;
  /** Until when this unit may not strike (a pin) — a moment
   *  in time, not a count of rounds: the referee runs on the
   *  clock now (Nigel, 2026-10-18). */
  pinnedUntil: number;
  /** When this unit may next strike (the clock's cadence —
   *  swifter elements sooner). */
  nextStrike?: number;
  /** FOLLOW (Nigel, 2026-10-19): the standing order to trail
   *  one's Tender — when the Tender arrives anywhere, a
   *  following Awokin not already at their side musters to a
   *  formation slot around them. The rest hold their ground. */
  follow?: boolean;
  /** THE ORDERS (the Table battle port — Twelve #1,
   *  2026-10-25; the Attack order struck by the Purify
   *  correction, 2026-11-16): the homeland's standing
   *  orders on this unit — "defense" (strike and raise
   *  her defence work — bramble or rockwall by her
   *  dominant element) or "binding" (mend the
   *  most-wounded ally of her seat in reach instead of
   *  striking). There is NO attack order: an Awokin's
   *  strikes are automatic, by range, as on the homeland
   *  since Purify replaced Attack whole — absent, or a
   *  legacy stored "attack", reads as standing and needs
   *  no migration. Set through the orders wheel
   *  (setStance). */
  stance?: "defense" | "binding";
  /** Has this dark thing struck yet? (War Runewright's
   *  patience, tranche one.) */
  struck?: boolean;
}

/** One tile of the room's instance map. */
interface MapTile {
  id: string; q: number; r: number;
  cursed: boolean;
  /** The element of the light that holds it (purified tiles). */
  element: string | null;
  /** ELEMENT POINTS RESTING ON THE TILE (Nigel, 2026-10-20:
   *  "make the attune ability add element points to a hex
   *  tile"). The tile's ledger of attunement: every Attune
   *  spend lays one point of the spent element here, and the
   *  tile HOLDS the element with the most points resting on
   *  it; a tie leaves the standing element as it is — the
   *  homeland's tie habit (its trays hold on a tie too).
   *  Purification is born BARE of points: a turned tile's
   *  element is the turning light's by birthright until
   *  points are laid on it, so the first spend claims any
   *  purified tile, and ground a Tender has deepened takes
   *  out-laying, point for point. Only the five pool
   *  elements ever rest here. */
  points: Record<string, number>;
  /** The fractional accrual beneath the resting points:
   *  an Awokin STANDING on this tile lays its own element
   *  onto it slowly (settleStandingAttunement), and the
   *  fractions gather here until they whole into points.
   *  Server-kept only — the room serves the whole points
   *  (tile.points), never the gathering. Born bare with
   *  the tile, and bared again when the tile turns. */
  attuneAcc?: Record<string, number>;
  /** Corruption remaining (cursed tiles): ground down by the
   *  standing light's power each round; at zero the tile turns. */
  curseHp: number;
  curseMaxHp: number;
  /** The seat whose landing this is (a player key), or null. */
  landingFor: string | null;
}

/** One of the dark, standing on the field. Damage is its filed
 *  Power, health its filed HP — the Compendium's canon numbers,
 *  no hidden tables (Nigel, 2026-10-16). */
interface EnemyUnit {
  /** A stable name of its own: the dark is registered by ID,
   *  never by tile — an advancing thing changes tiles, and a
   *  registry keyed by its first tile would lose it (kills
   *  missing their delete, the slain striking on). Several of
   *  the dark may also share one tile, as the light stacks. */
  id: string;
  hex: string;
  pos: Pt;
  target: Pt | null;
  lastTile?: string;
  kind: string;
  label: string;
  art: string | null;
  power: number;
  hp: number;
  maxHp: number;
  /** FATE: the dark thing's AC — base 10 + its kind's bonus
   *  (Enemy AC, Nigel 2026-10-22), with the wave/column
   *  scaling riding on top at spawn. It is the target of
   *  every to-hit roll against it AND the armor term in
   *  Diablo's equation when blows land: one number, both
   *  offices, the hit declared first and the damage
   *  calculated by the ratio after. */
  armor: number;
  /** Its level for the mitigation denominator and its own
   *  level steps: the wave that dealt it, or a column's tier. */
  lvl: number;
  /** FATE: the speed gauge, as the Awoken's. */
  speedGauge: number;
  /** Until when this dark thing may not strike (a pin) — a
   *  moment in time, as the light's. */
  pinnedUntil: number;
  /** When this dark thing may next strike. */
  nextStrike?: number;
  /** Has this dark thing struck yet? (War Runewright's patience.) */
  struck?: boolean;
  /** THE PORTED BRAMBLE (Twelve #1, 2026-10-25): seconds of
   *  bramble underfoot accrued toward the thorn — one thorn
   *  of harm per 2.8 s spent on the thicket's ground, as the
   *  homeland's walk reckons it. */
  thornAcc?: number;
  /** THE LIGHTING SYSTEM (2026-10-26): seconds of settled
   *  time stood on FIGHTING-lit ground accrued toward the
   *  burn — one 1d10 of harm per settled second, accrued
   *  here beside the bramble's thorn, on the same clock. */
  lightAcc?: number;
  /** PURIFIED WATER (Nigel, 2026-12-24): harm accrued
   *  standing in purified water, toward the witnessed
   *  whole point — the homeland's tick, same measure. */
  purifiedWaterAcc?: number;
  /** PURIFY — THE DEFENCE (the Purify correction,
   *  2026-11-16, carrying the homeland's law of
   *  2026-11-15): the cursed tile whose purify this dark
   *  thing was born to defend. A marked defender walks on
   *  that tile's purifier; when the purify ends, the mark
   *  clears and it stands as ordinary dark. */
  defendTileId?: string;
  /** BLUEPRINTS: the ground it rose from (go-home node),
   *  stamped at every birth door; first sight is the
   *  fallback for any body dealt before this field. */
  homePos?: Pt;
  /** BLUEPRINTS: its current wander destination, kept
   *  between referee beats so the drift does not jitter. */
  bpWander?: Pt | null;
  /** BLUEPRINT SUMMON: ghost body, its summoner, its thinning. */
  bpGhost?: boolean; bpParent?: string; bpExpiresAt?: number;
  /** BLUEPRINT EVENTS: last hp the hurt road reckoned,
   *  death road fired once, hurt movement reaction. */
  bpHpSeen?: number; bpDeathFired?: boolean;
  bpMoveAction?: string; bpMovePace?: number; bpMoveUntil?: number;
}

/** One of the dark as a DEAL struck it, before it stands:
 *  the foe whole — its kind and the body the dealing door
 *  gave it — carried by the held deal (Room.pendingDark)
 *  until the furthest cursed ring has room for it to stand.
 *  (Nigel, 2026-10-25: a deal that can't fit on the ring is
 *  held and dealt in as the first foes move inward — never
 *  placed deeper, never dropped.) */
interface PendingDark {
  kind: string;
  label: string;
  art: string | null;
  power: number;
  hp: number;
  armor: number;
  lvl: number;
}

/** A working of the Written Light on the field (Nigel, 2026-10-17:
 *  the glyphs and their functions come to the Table). WARDS stand
 *  on the edge between two hexes (hexA/hexB); RUNES are written
 *  on a hex's ground (hex). Written for one battle: when the
 *  battle ends, the light fades — after the Crown Shard, if any
 *  hangs unfed, has fallen where it must. */
interface Working {
  id: string;
  kind: "ward" | "rune" | "grove" | "spell";
  root: string;
  /** The Grimoire spell's engine and its numbers, snapshotted
   *  at the cast (Nigel, 2026-10-17): tuning the book changes
   *  the NEXT cast, never a working already standing. */
  engine: string;
  nums: Record<string, number>;
  name: string;
  hue: string;
  ownerKey: string;
  ownerName: string;
  hex: string | null;
  /** Multi-hex casts (the Three Blades, Shard Rain) share a
   *  group: the rain falls once for the whole covered ground. */
  group?: string;
  hexA: string | null;
  hexB: string | null;
  hp: number;
  /** The health the working was raised with (its rating's full
   *  measure); its `pour` below is the count of its page's
   *  filled SLOTS in the cast's element, read off the
   *  Grimoire at the cast (Nigel, 2026-10-21 — the field
   *  keeps the name it was born with; the slots are what it
   *  counts now) — both snapshotted at the cast. */
  maxHp: number;
  /** The curse's accrued wither (2026-10-20): fractional
   *  attrition against the working's body — its health, or
   *  its charges where the book gives it no health — not yet
   *  eaten whole. */
  wither?: number;
  pour: number;
  stops: number;
  charges: number;
  /** Lore Runewright: this rune's first spring has paid. */
  firstPaid?: boolean;
  /** The charges it was written with (the Second Thread
   *  re-writes at full strength). */
  maxCharges?: number;
  /** The Ground Remembers: this rune waits out the fade. */
  rememberMark?: boolean;
  /** GROVES (the Springleaf, Phase C): a grove working carries
   *  its centre in pixels, its radius, its expiry, its sapling
   *  schedule (due times + pre-rolled rooting points), its last
   *  mend beat, and whether it is the mother grove of its cast. */
  pos?: Pt | null;
  radiusPx?: number;
  expiresAt?: number;
  saplingDue?: number[];
  saplingPos?: Pt[];
  lastMend?: number;
  mother?: boolean;
  /** PASSIVE WALLS (Phase C): the unit key sustaining a passive
   *  ward — when that unit no longer stands on one of the
   *  ward's two hexes, the wall comes down. */
  sustainer?: string;
  /** THE NEW WORKINGS (Nigel, 2026-10-22; seated 2026-10-23):
   *  Bats, the Hold Rune and Rune Shatter's held stream are
   *  living effects with clocks of their own, reckoned by
   *  processTransientWorkings on the room's tick — the swarm's
   *  birth and next bite and its quarry, the rune's cast
   *  moment and the strike that begins its hold, the stream's
   *  next piece and next charge and its end. */
  /** BULWARK (Nigel, 2026-10-23 — Recovery R12): the line
   *  of shields itself — free points on the field, each
   *  with its own wounds, raised across the cast's aim.
   *  The working's own hp/maxHp above carry the line's
   *  TOTAL (for the view); the shields' HP is the body
   *  the battle reckons, node by node. */
  shields?: { x: number; y: number; hp: number; maxHp: number }[];
  /** THE BLACK GATE AT THE TABLE (Nigel, 2026-10-23 —
   *  Recovery R13's flag, answered by the no-hex-lock law
   *  of 2026-10-23 23:04): the Gate's one wall node — the
   *  point it stands at and its own wounds. Its body is
   *  this node's HP alone, struck in the battle pass like
   *  a Bulwark shield's; the working's hp/maxHp carry the
   *  same figure for the view. */
  wall?: { x: number; y: number; hp: number; maxHp: number } | null;
  /** DEFENCE WORKS (the Table battle port — Twelve #1,
   *  2026-10-25): an Awokin's raised work, ported whole from
   *  the homeland's defence stance — engine "bramble" (a Root
   *  defender's thicket) or "rockwall" (a Stone defender's
   *  wall), kind "ward", sustained by the standing defender
   *  (sustainer below) and pruned the moment she falls,
   *  moves off her stance, or is recalled. The nodes are the
   *  work's body, in stage pixels: true nodes carry their
   *  point and wounds; a bramble's MOTES carry mote: 1, the
   *  parent node's point (px/py), their birth (born) and the
   *  watering bank (bank) the homeland's loop reckons. The
   *  working's hp/maxHp carry the living nodes' sum, as the
   *  homeland's defence-works ledger serves them. */
  nodes?: { x: number; y: number; hp: number; maxHp: number; mote?: 1; px?: number; py?: number; born?: number; bank?: number }[];
  bornAt?: number;
  nextBiteAt?: number;
  bites?: number;
  targetId?: string | null;
  heading?: number;
  struckAt?: number | null;
  holdUntil?: number;
  streamUntil?: number;
  nextPieceAt?: number;
  nextChargeAt?: number;
}

/* The dark's body: power and hp. Its AC is NOT a stat
 * here — it is read live off the kind's workshop record
 * (enemyACFor in enemyAC.ts: base 10 + the recorded AC
 * bonus), so a workshop edit moves the referee's target. */
export const ENEMY_STATS: Record<string, { power: number; hp: number }> = {
  fray: { power: 1, hp: 3 },
  unraveler: { power: 4, hp: 6 },
  hollow: { power: 0, hp: 5 },
  tangle: { power: 3, hp: 8 },
  // THE CURSED SPECIES (3D enemies only, Nigel 2026-12-16):
  // a landed column's roster is species now, and that same
  // roster deals here at a bastion claim — bodies are the
  // species' own (CURSED_STATS small, restated as enemyAC
  // restates them). They stand under their names with the
  // dark marker until 3D bodies reach this ground (parity
  // gap, flagged in the build report). The Table's own
  // ambient ENTRY_KINDS still deal the old kinds — that
  // ground is 2D by nature and was not re-ruled.
  walker: { power: 2, hp: 8 }, walker_m: { power: 3, hp: 16 }, walker_l: { power: 4, hp: 32 },
  mauler: { power: 2, hp: 6 }, mauler_m: { power: 3, hp: 12 }, mauler_l: { power: 4, hp: 24 },
  worm: { power: 1, hp: 3 }, worm_m: { power: 2, hp: 9 }, worm_l: { power: 3, hp: 27 },
  moth: { power: 1, hp: 4 }, moth_m: { power: 2, hp: 8 }, moth_l: { power: 3, hp: 16 },
  fray_m: { power: 2, hp: 6 }, fray_l: { power: 3, hp: 12 },
  creeper: { power: 1, hp: 4 }, creeper_m: { power: 2, hp: 8 }, creeper_l: { power: 3, hp: 16 },
  ghostwalker: { power: 1, hp: 3 },
};

/** THE INSTANCE MAP (Nigel, 2026-10-18): the Table's field IS
 *  the terrain map — a fresh instance per room, dealt in axial
 *  coordinates on the land's own lattice (the same (q, r) the
 *  Territory marches by). Radius 6: 127 tiles — room enough
 *  to see the dark coming and send patrols out to meet it.
 *  The center tile
 *  holds the star-seed and is never stood upon. Every tile
 *  begins cursed but for the seed's own ground; each seated
 *  Tender's arrival purifies ONE landing tile (see
 *  assignLanding), and the party's light spreads from there —
 *  by felling the dark that holds a tile, or by standing on
 *  empty cursed ground and grinding its corruption down while
 *  the curse burns back (Nigel: "moving and patrolling in the
 *  curse is possible too, it's just damage over time until
 *  purified"). Tile ids are "q,r" — the client draws the
 *  identical lattice from Territory's iso geometry. */
/** THE CAMPAIGN BOARD'S TILE POOL (Twelve #12, Build 2 —
 *  Nigel, 2026-10-21; built 2026-10-26): his hand-sculpted
 *  3D hex tiles, the decimated working set of record
 *  (~/workspace/hex-tiles/light/), by the keys the client
 *  board renders them under. A storyteller's placement on a
 *  campaign hex names one of these keys — or gives the hex
 *  back to the curse, the default tile of every map. Mtn 2
 *  stands OUT of the pool by his word (it rests in
 *  quarantine); Dougie is a multi-hex scenic prop, not a
 *  floor tile, and is no key here — he waits for the
 *  building step. The client's board keeps the same list
 *  (CampaignBoard3D's TILE3D_POOL) — the two must move
 *  together. */
export const TILE3D_POOL: Record<string, { name: string; file: string }> = {
  blank: { name: "Blank Rocky Hex", file: "blank rocky hex.obj" },
  cobble1: { name: "Cobblestone Slab", file: "Cobblestone 1.obj" },
  cobblehex: { name: "Cobblestone Hex", file: "cobblestone hex .obj" },
  elev: { name: "Elevated Blank", file: "elevated blank_copy.obj" },
  cave: { name: "Hill Cave", file: "hill cave.obj" },
  largehill: { name: "Large Hill", file: "large hill_copy.obj" },
  mtn1: { name: "Mountain I", file: "Mtn 1.obj" },
  mtnhex1: { name: "Mountain Hex I", file: "mtn hex 1_copy.obj" },
  mud: { name: "Mud Hex", file: "mud hex 1.obj" },
  rockshill: { name: "Rocks Hill", file: "rocks hill 1.obj" },
  rocky2: { name: "Rocky Hill II", file: "rocky hill 2.obj" },
};
/** THE BUILDING PIECES OF RECORD (the storyteller screen
 *  spec, 2026-10-21): the six sheets — walls stand as wall
 *  forms, foundations & ceilings as slab forms, in the
 *  family's own skin (dark brick, stone, earth). Honest
 *  block forms in this build, as the proof stood them; the
 *  pieces' own models belong to the building step. */
export const BLD3D_PIECES: Record<string, { name: string; form: "wall" | "slab" | "wedge" | "hexfloor" | "square" | "slantwall" | "doorwall" | "halfwall" | "post" | "hexcap" | "sqcap" | "step" | "bridge"; mat: "brick" | "stone" | "earth" | "dark" }> = {
  brickwall: { name: "Dark Brick Walls", form: "wall", mat: "brick" },
  brickfound: { name: "Dark Brick Foundations & Ceilings", form: "slab", mat: "brick" },
  stonewall: { name: "Stone Walls", form: "wall", mat: "stone" },
  stonefound: { name: "Stone Foundations & Ceilings", form: "slab", mat: "stone" },
  earthwall: { name: "Earth Walls", form: "wall", mat: "earth" },
  earthfound: { name: "Earth Foundations & Ceilings", form: "slab", mat: "earth" },
  /* THE FULLER KIT (Nigel, 2026-10-27 01:43: "also
   * include the new 2d/3d pieces i drew today in the
   * campaign mode as well") — the twelve faces of his
   * building draw sheet, the same kit the homeland
   * builds with (the one-map law), standing here as
   * placeable forms in a dark neutral skin. Their DRAWN
   * faces ride his deliveries: the sheet faces delivered
   * 2026-10-26 and the fuller "Build 1.psd" set of today
   * skin these forms when the PSD intake lands — the
   * intake is blocked at this build's writing (the file
   * is safe on the File Post; its layers cannot yet be
   * written to disk), so no face is invented for them
   * here. The forms, their names and their places in the
   * menu are wired now; the faces are flagged in the
   * build report as awaiting intake. */
  trifloor: { name: "Triangle Floor", form: "wedge", mat: "dark" },
  hexfloor: { name: "Whole-Hex Floor", form: "hexfloor", mat: "dark" },
  sqfound: { name: "Square Foundation", form: "square", mat: "dark" },
  longwall: { name: "Full Wall — Long Edge", form: "wall", mat: "dark" },
  slantwall: { name: "Full Wall — Slant Edge", form: "slantwall", mat: "dark" },
  doorwall: { name: "Doorway Wall", form: "doorwall", mat: "dark" },
  halfwall: { name: "Half Wall", form: "halfwall", mat: "dark" },
  post: { name: "Corner Post", form: "post", mat: "dark" },
  hexcap: { name: "Six-Slope Roof Cap", form: "hexcap", mat: "dark" },
  sqcap: { name: "Square Pitched Cap", form: "sqcap", mat: "dark" },
  step: { name: "Terrace Step", form: "step", mat: "dark" },
  bridge: { name: "Bridge Deck", form: "bridge", mat: "dark" },
};
/** THE BOARD'S BACKDROPS (Build 2, steered in from the
 *  map-builder spec: "the storyteller can apply a
 *  BACKGROUND to the screen and lay the hex map over
 *  it"): a small standing set the storyteller chooses
 *  between; the choice is the campaign's, rests with its
 *  saved state, and every seat's board wears the same
 *  sky. Colours are the board client's to render. */
export const BOARD_BACKDROPS: Record<string, { name: string }> = {
  dusk: { name: "The Dusk (as the light stands)" },
  starfield: { name: "Starfield Deep" },
  emberdark: { name: "Ember Dark" },
  deepwood: { name: "Deepwood Gloom" },
  voidblack: { name: "The Void Black" },
  dawnmist: { name: "Dawn Mist" },
};
/** The storyteller's own uploaded pieces ride the campaign
 *  as scenic props (Build 2): the .obj text itself, capped,
 *  so every seat's board stands the same model. Dougie is
 *  the standing built-in of the pool — a multi-hex scenic
 *  prop of Nigel's own hand, served from the client assets,
 *  never a floor tile. */
export const PROP3D_BUILTIN = "dougie";
export const PROP3D_OBJ_CAP = 1500000;

const MAP_RADIUS = 6;
const TILE_DIRS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
interface TileDef { id: string; q: number; r: number }
const TILE_DEFS: TileDef[] = [];
for (let q = -MAP_RADIUS; q <= MAP_RADIUS; q++) {
  for (let r = -MAP_RADIUS; r <= MAP_RADIUS; r++) {
    if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > MAP_RADIUS) continue;
    TILE_DEFS.push({ id: `${q},${r}`, q, r });
  }
}
const TILE_BY_ID = new Map(TILE_DEFS.map(t => [t.id, t]));
const SEED_TILE = "0,0";
/** CONTINUOUS GEOMETRY (Phase B, ported from client/src/Table.tsx:240-298):
 *  the same iso basis the client draws by, so a pixel means the
 *  same ground on both sides of the wire. */
const ISO_E: [number, number] = [1292, 470];
const ISO_SE: [number, number] = [0, 948];
const ISO_DEN = 796;
const TILE_SIZE = 40;
function isoOffset(q: number, r: number, size: number): { px: number; py: number } {
  const k = size / ISO_DEN;
  const u: [number, number] = [ISO_E[0] * k, ISO_E[1] * k];
  const v: [number, number] = [ISO_SE[0] * k, ISO_SE[1] * k];
  return { px: q * u[0] + r * v[0], py: q * u[1] + r * v[1] };
}
type Pt = { x: number; y: number };
/** Axial rounding, the homeland's own reckoning — a free
 *  point to the column hex it stands in. */
function axialRound(q: number, r: number): { q: number; r: number } {
  const x = q, z = r, y = -x - z;
  let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
  const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy > dz) ry = -rx - rz;
  else rz = -rx - ry;
  return { q: rx, r: rz };
}
/** A Table point back to territory axial coordinates —
 *  the inverse of isoOffset at TILE_SIZE. */
function axialOfPoint(pos: Pt): { q: number; r: number } {
  const k = TILE_SIZE / ISO_DEN;
  const q = pos.x / (ISO_E[0] * k);
  const r = (pos.y - q * ISO_E[1] * k) / (ISO_SE[1] * k);
  return { q, r };
}
/** One stable centre per tile — WITHOUT the client's 5px tray lift. */
const TILE_CENTERS: Map<string, { x: number; y: number }> = new Map(TILE_DEFS.map(t => {
  const { px, py } = isoOffset(t.q, t.r, TILE_SIZE);
  return [t.id, { x: px, y: py }] as [string, { x: number; y: number }];
}));
function distPx(a: Pt, b: Pt): number { return Math.hypot(a.x - b.x, a.y - b.y); }
/** The nearest tile of a BOARD to a point — the standard
 *  disc unless the room's ground was dealt on a grown board
 *  (see the board law below). */
function nearestTileId(pos: Pt, board?: BoardDef): string {
  let best = SEED_TILE;
  let bestD = Infinity;
  for (const [id, c] of (board ?? STANDARD_BOARD).centers) {
    const d = distPx(pos, c);
    if (d < bestD) { bestD = d; best = id; }
  }
  return best;
}
function roundPos(p: Pt): Pt { return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }; }
const STANDABLE_TILES = TILE_DEFS.filter(t => t.id !== SEED_TILE).map(t => t.id);
/** THE BOARDS (Nigel, ruled 2026-10-25: "if necessary the
 *  table board grows to fit the heartland"): a board is one
 *  dealt disc of ground — its radius, its tiles, their
 *  centres, its standable ground. Every room stands on
 *  exactly one board, and its map and its board swap
 *  together. The standard board is the radius-6 disc the
 *  instance has always been dealt on. A homeland opened
 *  through the port whose tiles reach beyond ring 6 deals
 *  its room a GROWN board (boardForRadius) whose radius is
 *  the largest ring the homeland occupies, so nothing of
 *  hers is cropped; a homeland within ring 6 deals the
 *  standard board and the room behaves exactly as it ever
 *  did. Fresh instance lands and table lands are always
 *  dealt on the standard board, untouched. */
interface BoardDef {
  radius: number;
  defs: TileDef[];
  byId: Map<string, TileDef>;
  centers: Map<string, { x: number; y: number }>;
  standable: string[];
}
const STANDARD_BOARD: BoardDef = { radius: MAP_RADIUS, defs: TILE_DEFS, byId: TILE_BY_ID, centers: TILE_CENTERS, standable: STANDABLE_TILES };
const boardCache = new Map<number, BoardDef>([[MAP_RADIUS, STANDARD_BOARD]]);
function boardForRadius(radius: number): BoardDef {
  const hit = boardCache.get(radius);
  if (hit) return hit;
  const defs: TileDef[] = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > radius) continue;
      defs.push({ id: `${q},${r}`, q, r });
    }
  }
  const board: BoardDef = {
    radius, defs,
    byId: new Map(defs.map(t => [t.id, t])),
    centers: new Map(defs.map(t => {
      const { px, py } = isoOffset(t.q, t.r, TILE_SIZE);
      return [t.id, { x: px, y: py }] as [string, { x: number; y: number }];
    })),
    standable: defs.filter(t => t.id !== SEED_TILE).map(t => t.id),
  };
  boardCache.set(radius, board);
  return board;
}
/** A tile id is its own coordinates ("q,r") — read them
 *  back without asking any one board whether it holds the
 *  tile. Null for text that names no tile. */
function tileCoordOf(id: string): { q: number; r: number } | null {
  const m = /^(-?\d+),(-?\d+)$/.exec(id);
  return m ? { q: Number(m[1]), r: Number(m[2]) } : null;
}
/** A tile's centre is a pure reckoning from its coordinates
 *  (the same isoOffset every board is built by), so any
 *  tile's centre can be answered — the standard disc's are
 *  the standing table; a grown board's are reckoned once and
 *  kept. Null only for text that names no tile. */
const grownCenters = new Map<string, { x: number; y: number }>();
function tileCenter(id: string): { x: number; y: number } | null {
  const known = TILE_CENTERS.get(id) ?? grownCenters.get(id);
  if (known) return known;
  const c = tileCoordOf(id);
  if (!c) return null;
  const { px, py } = isoOffset(c.q, c.r, TILE_SIZE);
  const pt = { x: px, y: py };
  grownCenters.set(id, pt);
  return pt;
}
/** The board a room's ground stands on (the standard disc
 *  for any room that never grew — and for no room at all,
 *  the shape the message handler holds before a seat joins). */
function boardOf(room: Room | null | undefined): BoardDef { return room?.board ?? STANDARD_BOARD; }
/** How many of the light may share one tile — the March law's
 *  destination capacity, carried to the Table (design §2). */
const STACK_CAP = 4;
/** A cursed tile's corruption, by its ring from the seed —
 *  the land's own curse law (4 + 6 × ring). */
function curseHpForRing(ring: number): number { return 4 + 6 * ring; }

/** CURSE ATTRITION (Nigel, 2026-10-19): the curse no longer
 *  answers blow for blow — the thorns are gone, on the Table
 *  and on the land alike. What the curse does now is WITHER
 *  whatever stands in it: a share of the stander's greatest
 *  health per beat, growing ring by ring — ring 1 takes 2%,
 *  and +1% for every ring deeper. Great bodies bleed great
 *  numbers and small ones small, and everything bleeds more
 *  slowly than the old flat burn bit. */
function curseAttritionPct(ring: number): number { return 0.01 * (Math.max(0, ring) + 1); }
function ringOf(tileId: string): number { return axialDist(tileId, SEED_TILE); }
function axialDist(a: string, b: string): number {
  const ta = tileCoordOf(a), tb = tileCoordOf(b);
  if (!ta || !tb) return 999;
  const dq = ta.q - tb.q, dr = ta.r - tb.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}
/** NO HEX-LOCK — RANGE IS THE CASTING GATE (Nigel,
 *  2026-10-23 23:04): "make sure no spell or working is hex
 *  locked — range is the casting gate for spells." A cast
 *  at this Table is aimed by the point the player tapped
 *  and gated by the DISTANCE from where the caster
 *  stands, in the working's own reach reckoning — nothing
 *  else. One hex of this ground spans ~69 px (the measure
 *  the weapon's reach and the dark's claw already reckon
 *  by: neighbouring tile centres stand 64.9 × 47.4 px
 *  apart on the iso basis, and 69 is the field's standing
 *  hex measure). A seat that stands nowhere (the
 *  storytender) is measured by no ring, as Attune and Heal
 *  at this Table have always held. */
const HEX_PX = 69;
/** Range values are columns (Nigel, 2026-12-22): one territory hex is 17 columns. */
const columnPx = (columns: number): number => columns * HEX_PX / COLUMNS_PER_TERRITORY;
function casterPointOf(player: Player): Pt | null {
  if (player.pos) return player.pos;
  if (player.hex) return tileCenter(player.hex) ?? null;
  return null;
}
/** The range gate itself: refuse in plain words when the
 *  tapped point lies beyond the working's reach (in hexes)
 *  from the caster's standing point. Returns the refusal
 *  text, or null when the cast may land. */
function rangeRefusal(player: Player, aim: Pt, reachHexes: number, spellName: string): string | null {
  const from = casterPointOf(player);
  if (!from) return null; // a seat that stands nowhere is measured by no ring
  const d = distPx(from, aim);
  if (d > columnPx(reachHexes) + 1) {
    return `Beyond reach — ${spellName} is gated by range alone, and that ground lies ${Math.max(1, Math.round(d / HEX_PX * COLUMNS_PER_TERRITORY))} columns from where you stand; its reach is ${reachHexes} columns. Step closer, and cast again.`;
  }
  return null;
}
/** A tapped point off the message, judged for sanity: it
 *  must be two finite numbers somewhere near the field. */
function pointOf(v: unknown): Pt | null {
  if (!v || typeof v !== "object") return null;
  const x = Number((v as any).x), y = Number((v as any).y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (Math.abs(x) > 2000 || Math.abs(y) > 2000) return null;
  return { x, y };
}
/** A road that dares any ground (the land's seed-mission road,
 *  findAnyRoad, ported): at the Table the march may cross and
 *  enter the curse — the burn is the price, not a wall.
 *  Returns the tile ids, origin first, or null. */
function findAnyRoad(fromId: string, toId: string, board?: BoardDef): string[] | null {
  const b = board ?? STANDARD_BOARD;
  if (!b.byId.has(fromId) || !b.byId.has(toId)) return null;
  if (fromId === toId) return [fromId];
  const prev = new Map<string, string>([[fromId, fromId]]);
  const queue = [fromId];
  while (queue.length) {
    const cur = queue.shift()!;
    const c = b.byId.get(cur)!;
    for (const [dq, dr] of TILE_DIRS) {
      const nid = `${c.q + dq},${c.r + dr}`;
      if (!b.byId.has(nid) || prev.has(nid)) continue;
      prev.set(nid, cur);
      if (nid === toId) {
        const road = [toId];
        let walk = toId;
        while (walk !== fromId) { walk = prev.get(walk)!; road.unshift(walk); }
        return road;
      }
      queue.push(nid);
    }
  }
  return null;
}
/** THE MARCH's price in energy, per hex crossed — the land's
 *  moveCost law: 1 + ⌊(power − 1)/3⌋, charged per hex of road. */
function marchRateFor(power: number): number { return 1 + Math.floor((Math.max(1, power) - 1) / 3); }
/** MARCH SPEED LAW (the land's own; War-Ground, 2026-10-16):
 *  seconds to cross one hex — the element's gait, parts
 *  averaged, weighted by size, and size is level. The growth
 *  step is ×1.0848077 a level — the same literal as the other
 *  three readers (2026-10-24: the old nine-step total spread
 *  over the road to the level-20 cap). */
// AWOKIN SPEED (Nigel, 2026-12-17: mining and loot took too long):
// march pace doubled — seconds per hex halved, element ratios kept.
const MARCH_SECONDS_PER_HEX: Record<string, number> = { sky: 1.6, fire: 2.2, tide: 2.6, root: 3.2, stone: 4.5, neutral: 3.0 };
function marchSecondsPerHexFor(card: TableCard): number {
  const parts = partsOf(card) as { element?: string | null }[];
  let pace = MARCH_SECONDS_PER_HEX.neutral;
  if (parts.length) {
    pace = parts.reduce((sum, l) => sum + (MARCH_SECONDS_PER_HEX[l.element ?? "neutral"] ?? MARCH_SECONDS_PER_HEX.neutral), 0) / parts.length;
  }
  const level = Math.max(1, card.level ?? 1);
  return pace * Math.sqrt(Math.pow(1.0848077, level - 1));
}
/** THE DARK's gaits (seconds per hex on its advance): the
 *  Fray skitters, the Hollow drifts, the Tangle creeps, the
 *  Unraveler looms — slow, and all the more terrible for it. */
const DARK_GAIT: Record<string, number> = { fray: 1.4, hollow: 2.2, tangle: 2.8, unraveler: 3.4,
  walker: 2.8, walker_m: 2.8, walker_l: 3.2, mauler: 1.2, mauler_m: 1.3, mauler_l: 1.4,
  worm: 2.8, worm_m: 3.0, worm_l: 3.2, moth: 1.4, moth_m: 1.5, moth_l: 1.6, ghostwalker: 1.1,
  fray_m: 1.4, fray_l: 1.6, creeper: 1.2, creeper_m: 1.3, creeper_l: 1.4 };
/** Strike cadences on the clock (the old speed gauges, made
 *  time): a base beat of 2.8s, quickened by the striker's
 *  speed on the same 1–5 scale FATE already uses. */
const BEAT_MS = 2800;
function lightIntervalMs(u: FieldUnit): number {
  return Math.round(BEAT_MS * 5 / ((ELEMENT_HIT_BONUS[u.card.element] ?? 1) + 4));
}
function darkIntervalMs(e: EnemyUnit): number {
  return Math.round(BEAT_MS * 5 / ((DARK_SPEED[e.kind] ?? 1) + 4));
}
/** The Dark roster the room shows — names and tellings; the faces
 *  resolve live from the game's current enemy art. */
const ENEMY_ROSTER = [
  { name: "fray", label: "Fray", note: "Small ink splatters. Weak alone, dangerous in groups." },
  { name: "unraveler", label: "Unraveler", note: "Looming ink mass. Hunts the strongest standing." },
  { name: "hollow", label: "Hollow", note: "Pure void. Drains energy instead of blood." },
  { name: "tangle", label: "Tangle", note: "Knotted thorns. Pins one Awokin where it stands." },
] as const;

interface TaleEntry {
  at: number;
  text: string;
}

/** A BASTION BATTLE at the Table (the Columns, 2026-10-17): a
 *  host's call to arms, claimed into a room. The seats fight the
 *  column's true roster; their energy is ONE POOL (joining
 *  Tenders' energy joins the pool, scaled by level); an AMBUSH
 *  call — warned ahead, while the column still marched — lends
 *  every strike +1. Victory and defeat report back to the land. */
interface BastionState {
  callId: number;
  /** The column's power tier — its dark things' level. */
  tier: number;
  kind: string; // bastion | ambush | siege
  hostKey: string; // the host seat's owner key (tender:<id>)
  hostTenderId: number;
  hostName: string;
  columnId: number | null;
  seedId: number | null;
  roster: { kind: string; count: number; power: number; hp: number }[];
  size: number;
  ambush: boolean;
  pool: number;
  poolMax: number;
  begun: boolean;
  resolved: boolean;
  /** THE PREPARED BASTION (Station 4, Nigel 2026-10-20): a
   *  bastion standing on the column's target seed when the
   *  column ARRIVED lends the host and his Awokin +3 AC
   *  against this enemy. Settled at claim from the land's
   *  own ledger: arrival corrupts an unheld seed on the
   *  spot, so a seed still held when the call is claimed
   *  was held — bastion and all — before the enemy landed. */
  prepared: boolean;
}

/** One visible strike of the round just resolved (2026-10-17):
 *  the referee reports who struck whom, and the Table flies
 *  the attacker's element across the field — the visualized
 *  combat Nigel asked for, seated from the Battleground's own
 *  projectile language. */
interface Strike {
  /** A running id + the moment it flew — the continuous
   *  referee's clients dedupe and age shots by these. */
  id?: number;
  at?: number;
  from: Pt;
  to: Pt;
  element: string | null;
  side: "light" | "dark";
  hit: boolean;
  killed: boolean;
  weapon?: string | null;
  pierce?: boolean;
  /** Struck by a Manifest copy, not the true weapon. */
  copy?: boolean;
  /** THE FLIGHT LAW (Nigel, 2026-11-07): the striking
   *  Awoken's own level and march pace (seconds per hex, the
   *  Table's own march reckoning — marchSecondsPerHexFor),
   *  read by the seat beside the shot's tint: her shard flies
   *  at her pace and stands at her level's size
   *  (client/src/flightLaw.ts). Stamped only on an Awoken
   *  unit's blows; workings' ripostes, weapon blows and the
   *  dark's bites carry neither, and clients default an
   *  absent pace to neutral and an absent level to 1. */
  level?: number;
  pace?: number;
  /** BLUEPRINT EFFECTS (Nigel, 2026-12-21): graphed
   *  Launch/Attack effect style/trail/burst, as homeland. */
  fx?: { style: string; trail: number; burst: number };
}

/** A CAMPAIGN at the Table (Phase B, 2026-10-18; design of
 *  record: TABLE-DESIGN §4/§4.3–4.5). One Storytender deals
 *  from the whole roster; the party's energy is ONE BANK —
 *  seeded by the seated Tenders' stakes, fattened by the
 *  Harvest, spent on every cast (recasts at exponential
 *  prices), divided equally when the session ends by choice —
 *  or lost entire if the dark takes the star-seed while no
 *  one can cast: the Bastion falls, and the enemy ends the
 *  campaign by its own right. */
interface CampaignState {
  bank: number;
  bankStart: number;
  seeded: boolean;
  /** Enemy kinds the Storytender holds back, undealt. Hers
   *  alone — the Dark is sealed in campaign mode. */
  reserve: string[];
  deals: number;
  stage: { title: string; text: string; imageUrl: string | null; at: number } | null;
  skyNote: string | null;
  over: "ended" | "fallen" | null;
  /** Dissipations per seat per card — the recast multiplier. */
  recasts: Record<string, Record<string, number>>;
  storytenderName: string | null;
  /** THE STORYTELLER'S SEAT (Campaign Build 1, Nigel,
   *  2026-10-21): the seat stands UNCLAIMED until a seated
   *  participant claims it in the room — never at the door.
   *  The holder's seat key; null is unclaimed. When the
   *  holder's held seat lapses past the away grace, the
   *  seat returns to unclaimed here. */
  storytellerKey: string | null;
  /** Seat keys the storyteller has granted the panel to —
   *  the holder's to give and to take back. The grants fall
   *  when the seat itself falls vacant. */
  panelAccess: string[];
  /** THE DICE BOX (Build 2): the Storytender's last cast —
   *  the die, how many, the faces as they fell, and their
   *  sum. Served only inside her own payload; the Tale
   *  carries the cast to the room in one line. */
  lastDice: { sides: number; count: number; faces: number[]; total: number; at: number } | null;
  /** THE BOARD'S BACKDROP (Build 2): a BOARD_BACKDROPS key
   *  or null for the dusk the lighting gives. */
  backdrop: string | null;
  /** THE VEILS (Build 2): seat key → 0..1 — how far that
   *  player's story screen stands faded toward black, as
   *  the storyteller's party-card sliders set it. Served
   *  per seat; the seat's own screen wears it. */
  veils: Record<string, number>;
  /** THE STORYTELLER'S OWN POOL (Build 2): models she
   *  uploaded through the console's door, standing in her
   *  campaign as placeable scenic props. */
  propsPool: { key: string; name: string; objText: string }[];
}

/** MANIFEST (Phase C): copies of a Tender's wielded weapon,
 *  lent by the light for twenty seconds. Each copy is its own
 *  strike source, anchored at its Tender's position, striking
 *  on the true weapon's cadence — `nexts` holds each copy's
 *  next strike moment, first strikes staggered ~200ms apart. */
interface ManifestSet {
  ownerKey: string;
  weaponKey: string;
  count: number;
  expiresAt: number;
  nexts: number[];
}

interface Room {
  id: string;
  /** Live Manifest sets, by the room — they fade at expiry
   *  (in the tick) and die at once when their Tender wields
   *  another weapon. */
  manifests: ManifestSet[];
  /** "campaign" rooms (id begins "campaign") run Phase B;
   *  every other room is the casual Table, unchanged. */
  mode: "casual" | "campaign";
  campaign: CampaignState | null;
  bastion: BastionState | null;
  /** HOSTED LAND (Nigel, ruled 2026-10-24; Twelve #2): when a
   *  Tender opens their land at this room, the room stands ON
   *  that land — the map, the seed and every change made here
   *  are the host's own, written through to the land's record
   *  as they happen, for real, both ways: what a guest's
   *  company wins, purifies, feeds or loses here counts on
   *  the host's land exactly as the host's own play would.
   *  Null: the room stands on the instanced world. Campaign
   *  rooms never host (their land is the campaign's). */
  hosted: { ownerKey: string; hostName: string; privacy: "public" | "password"; passwordHash: string | null; source: "tableland" | "homeland" } | null;
  /** JOIN BY CODE (Nigel, 2026-12-20): the short code the
   *  host shares so anyone entering it in the Discord app
   *  window — any channel, any server — is seated in THIS
   *  room on the host's open world. Minted by the server
   *  when the world opens, shown to the host alone, killed
   *  when the ground folds. Null: no code stands. */
  joinCode?: { code: string; expiresAt: number } | null;
  /** The host struck the code on purpose: no fresh one is
   *  minted behind their back until they ask or reopen. */
  joinCodeRevoked?: boolean;
  /** THE HOMELAND PORT (Nigel, 2026-10-25): when the room
   *  stands on a homeland (hosted.source === "homeland"),
   *  this is the port's bookkeeping — the homeland rows the
   *  room's window was built from (relative tile id → the
   *  territory_tiles row id), the snapshot each tile stood
   *  at when the port opened (the write-back diffs against
   *  it, and a tile whose homeland row has MOVED under the
   *  sitting is never overwritten from the room's older
   *  picture), the tiles the homeland's own roads claimed
   *  mid-sitting (superseded — the room keeps its snapshot
   *  of them until it folds, and writes nothing), and the
   *  seed's fed/level standing the room opened with (seed
   *  write-back is a delta against the row as it stands at
   *  save time, never a whole-row overwrite). Every tile of
   *  the homeland stands on the room's board — the board
   *  grows to the homeland's widest ring to hold them all
   *  (the growing-board law at the port's header). */
  homeland?: {
    seedId: number;
    tileIds: Map<string, number>;
    baseTiles: Map<string, { cursed: boolean; element: string | null; curseHp: number | null; curseMaxHp: number | null; points: Record<string, number> }>;
    superseded: Set<string>;
    baseFed: number;
    baseLevel: number;
  };
  /** The land's state changed since its record was last
   *  written (the curse's grind, on the pulse's own roads) —
   *  the pulse writes the record through when this stands. */
  landDirty?: boolean;
  /** The hosted lighthouse's served face, refreshed on the
   *  room's pulse from the host's ONE lighthouse purse (the
   *  homeland's tender_progress row — one bank, one Shadow
   *  hoard across both grounds): lit is the row's own word;
   *  standing is lit AND its keeper present at the Table,
   *  for the light burns only across the keeper's presence. */
  beacon?: { lit: boolean; standing: boolean; bankMs: number; shadow: number };
  strikes: Strike[];
  bpShots?: { at: number; unitKey: string; harm: number; projectile: string; from: Pt }[];
  worldEvents?: { id: number; kind: string; tileId: string; q: number; r: number; at: number; burst?: number; colour?: string }[];
  players: Map<WebSocket, Player>;
  /** Seats held for Tenders who stepped away (connection
   *  dropped): keyed by the seat's own key, with the moment
   *  they stepped away. A held seat keeps its company, energy,
   *  standing and landing whole until it is reclaimed or the
   *  grace lapses. */
  away: Map<string, { player: Player; leftAt: number }>;
  tale: TaleEntry[];
  sky: { mood: string; description: string; endsAt: string | null };
  field: Map<string, FieldUnit>;
  /** The instance map, dealt fresh with the room. The field
   *  map above is keyed by UNIT (owner|card), never by tile:
   *  up to STACK_CAP of the light may share a tile. */
  map: Map<string, MapTile>;
  /** The board the room's ground is dealt on — the standard
   *  radius-6 disc for every room but one standing on a
   *  homeland that outgrew the disc through the port: there
   *  the board is grown to the largest ring the homeland
   *  occupies (Nigel, 2026-10-25: "if necessary the table
   *  board grows to fit the heartland"). The map and the
   *  board always swap together, at the same doors. */
  board: BoardDef;
  workings: Working[];
  enemies: { name: string; label: string; note: string; art: string | null }[];
  dark: Map<string, EnemyUnit>;
  /** THE HELD DEAL (Nigel, 2026-10-25): dark a dealing door
   *  struck that the furthest cursed ring could not yet
   *  hold. The referee deals it in as ring ground frees —
   *  the first foes moving inward, or falling — and it is
   *  never placed deeper and never dropped. In a campaign
   *  room it rides the adjournment with the campaign's rest. */
  pendingDark: PendingDark[];
  /** THE ENTRY BEAT (the free field, Nigel, 2026-10-25):
   *  the stamp the casual field's own entry pressure last
   *  dealt at — its beats are the homeland cradle's ~45 s,
   *  and beats missed while the field stood full or the
   *  ring stood blocked are spent, never banked. */
  entryAt?: number;
  /** THE PROVOKE (Nigel, 2026-10-25 10:41): "they dont
   *  start doing that until the tenders start attacking
   *  the curse" — the free field's entry does not begin on
   *  a room's opening or on any clock. This word stands
   *  once a seated Tender's Awokin has engaged the curse
   *  in this room — the strike that once spoke it is gone
   *  (the Purify correction, 2026-11-16): the PURIFY ORDER
   *  is the act that stands the word now, as the homeland's
   *  first engagement wakes its own field. Before that
   *  order the room stands quiet while Tenders gather,
   *  summon and prepare, and no ambient dark is dealt
   *  at all. */
  curseStruck?: boolean;
  /** PURIFY ORDERS standing in this room (the Purify
   *  correction, 2026-11-16, carrying the homeland's
   *  Purify law of 2026-11-15 to this ground): one record
   *  per order — the cursed tile, the purifying unit's
   *  key, the ordering seat's key, and the settle anchor.
   *  The drain is reckoned by settleTablePurifies on the
   *  room's standing pulse; the fractional wear gathers
   *  on the TILE (MapTile.curseHp is this referee's
   *  fractional measure), so progress persists across
   *  pauses and across purifiers exactly as the
   *  homeland's tile-held fraction does. Orders live in
   *  the room's memory, as all of this referee's live
   *  state does. */
  purifies?: TablePurifyOrder[];
  battle: { active: boolean; wave: number; timer: ReturnType<typeof setInterval> | null; ticking: boolean; lastTick?: number; beatAcc?: number };
  /** The continuous referee's strike ledger counter, and the
   *  last moment the seed-assault's warning was told. */
  strikeSeq?: number;
  integrateAt?: number;
  /** PURIFIED WATER columns of the hosted land, refreshed
   *  once a second for the integrator's tick. */
  purifiedWaterCells?: Map<string, { i: number; j: number }>;
  purifiedWaterAt?: number;
  driftTimer?: ReturnType<typeof setInterval> | null;
  /** THE ROOM'S STANDING PULSE (2026-10-20): every room's
   *  heartbeat for the curse's out-of-battle law, and the
   *  stamp its withering was last reckoned from. */
  pulseTimer?: ReturnType<typeof setInterval> | null;
  witherAt?: number;
  assaultToldAt?: number;
  roundNo: number;
  /** Lore Warden: edges where a ward has FALLEN this sitting
   *  — the next ward raised on one stands written stronger. */
  writtenEdges?: Set<string>;
  prevWardEdges?: Set<string>;
  /** Lore Binder: bindings scheduled to echo a round later. */
  pendingEchoes?: { hex: string; pin: number; due: number }[];
  /** SHARD RAIN FALLS (Phase C): the rain's fall is an event,
   *  not a standing working — the moment the sky opens over
   *  covered hexes, so clients can show the drawn rain there. */
  rainFalls?: { id: string; at: number; hexes: string[] }[];
  /** THE SINGLE BLADE'S FLIGHTS (Nigel, 2026-10-20; re-ruled
   *  2026-10-23 — Recovery R4): a loosed Blade is an event,
   *  like the rain's fall — the rune's hex and the mark's
   *  standing point at the loose, so clients can fly the
   *  blades up from the writing and spear them down. */
  bladeFlights?: { id: string; at: number; fromHex: string; fromPos?: Pt | null; to: Pt }[];
  /** THE SINGLE BLADE'S CAST FLIGHTS (Nigel, 2026-10-24 —
   *  the delivery): a cast Blade is an event too — the
   *  caster's standing point and the writing's ground at
   *  the cast — so clients fly the blade from the caster
   *  to where it sticks instead of conjuring it at the tap.
   *  Cast on an enemy, the flight's end is the enemy's own
   *  standing point: it flies right into that enemy. */
  bladeCasts?: { id: string; at: number; workingId: string; fromPos: Pt; to: Pt }[];
  /** PASSIVE WALLS (Phase C): when a passive ward on an edge
   *  is broken, the moment it may re-raise (edge|owner → at). */
  passiveRearm?: Map<string, number>;
  /** THE STARSEED AT THE TABLE (the battle port — Twelve
   *  #1, 2026-10-25): the room's seed — the centre tile's
   *  fallen light — grows by FEEDING ONLY (Nigel's growth
   *  law, ratified 2026-10-24): the fed energy gathered
   *  from the seated Tenders' purses while their company
   *  stands near, and the level the feeding has raised it
   *  to. Level 2 purifies the seed's six neighbouring
   *  tiles; level 3 stands the homeland's protection — no
   *  dark is born within one ring of the seed. Nothing else
   *  raises it: no defence, no victory, no wave. Campaign
   *  rooms carry the growth between sittings on their saved
   *  campaign record. */
  seedGrowth: { level: number; fedEnergy: number };
  /** THE LIGHTING SYSTEM's DM OVERRIDES (2026-10-26): a
   *  campaign room's Storytender may set a hex's light —
   *  dark, faint or fighting — and the override joins the
   *  room's one light reckoning (tableLightMap) outright:
   *  raised fighting light bars and burns like a beacon's,
   *  and a darkened hex loses its natural light while the
   *  override stands. Campaign rooms only — the act that
   *  sets these is one of the Storytender's instruments,
   *  and a casual room never holds a hand on the light.
   *  The overrides rest with the campaign at adjournment
   *  (saveCampaign), as the seed's growth rests. */
  lightOverrides?: Map<string, number>;
  /** THE CAMPAIGN BOARD'S LAID LAND (Twelve #12, Build 2):
   *  the storyteller's placements — hex → a TILE3D_POOL key
   *  for the ground she laid there, and hex → a
   *  BLD3D_PIECES key for the building standing on it. A
   *  hex absent from tile3d wears the default: the cursed
   *  glass while the curse holds it, the bare slab once
   *  held back. Campaign rooms only — a casual room's land
   *  is dealt, never laid. The placements rest with the
   *  campaign at adjournment (saveCampaign), as the light
   *  overrides rest. */
  tile3d?: Map<string, string>;
  bld3d?: Map<string, string>;
  /** hex → prop pool key (Build 2): the storyteller's
   *  scenic pieces standing on the board — Dougie or her
   *  own uploads. Scenic only in this build: they stand,
   *  they do not fight. */
  props3d?: Map<string, string>;
  /** THE FELL LEDGER (the battle port — Twelve #1): damage
   *  each standing Awokin has dealt each dark thing, kept
   *  off the enemy itself (a Map would not survive the state
   *  serve) — the homeland's felling pot divides by these
   *  weights when the dark falls. */
  dmgBy: Map<string, Map<number, number>>;
  /** THE SHARED PACK (the loot table fix, Nigel, ruled
   *  2026-10-25 09:48 + 18:46): what the felled dark
   *  leaves behind at the CASUAL Table — unclaimed drops,
   *  gathered as standing entries every seated player
   *  can see, claimed by a click into the claimer's own
   *  inventory, purse or pools, or GIVEN to another
   *  seated player. The Pack lives with the room, as the
   *  field does. Campaign rooms never fill it (their
   *  item system is their own, ruled 19:27). */
  pack: RoomPackEntry[];
  /** The visible moment of each casual fell: where the
   *  dark stood, where the nearest Tender stands, and
   *  what sprang out — served briefly, like the rain's
   *  falls, so clients can fly the faces. */
  dropFx: { id: string; at: number; from: Pt; to: Pt; drops: FellDrop[] }[];
}

/** One standing entry of the room's shared Pack. */
export interface RoomPackEntry {
  id: string;
  kind: "energy" | "attunement" | "item";
  itemKey?: string;
  element?: string;
  name: string;
  qty: number;
}

const edgeKeyOf = (a: string, b: string): string => [a, b].sort().join("|");
/** Brand Walker's question: does this working's ground —
 *  its hex, or its edge's two — touch the named hex? */
function workingBeside(w: Working, hex: string, board?: BoardDef): boolean {
  const ground = [w.hex, w.hexA, w.hexB].filter((x): x is string => !!x);
  return ground.includes(hex) || ground.some(g => neighborsOf(g, board).includes(hex));
}

const rooms = new Map<string, Room>();

/** JOIN BY CODE (Nigel, 2026-12-20): "people deciding to
 *  open their world on discord to just allow other with
 *  their code to join in the discord ap window" — confirmed:
 *  host shares a code, anyone entering it in Discord joins
 *  that world, even from another channel or server. The
 *  registry binds a code to the room standing on the host's
 *  open world; the code joins the ROOM, it unlocks no land
 *  (a word-kept land still asks its word at the seat, as
 *  the invite link's law already holds). Keeper measures,
 *  Nigel's to strike: six letters from an unambiguous
 *  alphabet, a code lives twelve hours, ten wrong guesses
 *  in ten minutes from one address still the guessing. */
const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const JOIN_CODE_TTL_MS = 12 * 60 * 60 * 1000;
const joinCodes = new Map<string, { roomId: string; ownerKey: string; expiresAt: number }>();
const joinCodeFails = new Map<string, { fails: number; since: number }>();

function cleanJoinCode(raw: unknown): string {
  return String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

/** Mint (or keep) the room's join code. Only a room standing
 *  on a host's open world carries one. A fresh mint strikes
 *  the room's old code first, so one code stands at a time. */
function mintJoinCode(room: Room): { code: string; expiresAt: number } | null {
  if (!room.hosted) return null;
  if (room.joinCode) joinCodes.delete(room.joinCode.code);
  let code = "";
  for (let tries = 0; tries < 64; tries++) {
    code = Array.from({ length: 6 }, () => JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)]).join("");
    if (joinCodes.has(code)) continue;
    // Never wear an open call's key: the two codes are
    // different doors, and a shared spelling would confuse.
    try {
      const clash = sqlite.prepare("SELECT id FROM bastion_calls WHERE join_key = ? AND state = 'open'").get(code) as any;
      if (clash) continue;
    } catch { /* the call ledger's absence refuses no code */ }
    break;
  }
  const entry = { code, expiresAt: Date.now() + JOIN_CODE_TTL_MS };
  room.joinCode = entry;
  room.joinCodeRevoked = false;
  joinCodes.set(code, { roomId: room.id, ownerKey: room.hosted.ownerKey, expiresAt: entry.expiresAt });
  return entry;
}

/** The room's standing code, minted on first need (a world
 *  opened before this build, or a code lapsed mid-sitting,
 *  is handed a living one when its host looks). */
function ensureJoinCode(room: Room): { code: string; expiresAt: number } | null {
  if (!room.hosted || room.joinCodeRevoked) return null;
  if (room.joinCode && room.joinCode.expiresAt > Date.now() && joinCodes.get(room.joinCode.code)?.roomId === room.id) return room.joinCode;
  return mintJoinCode(room);
}

function killJoinCode(room: Room): void {
  if (room.joinCode) joinCodes.delete(room.joinCode.code);
  room.joinCode = null;
  room.joinCodeRevoked = false;
}

/** Resolve a spoken code to its room — only while that room
 *  still stands on the host's open world and the code
 *  lives. Anything else is the same plain nothing: a wrong,
 *  lapsed, revoked or folded code reveals no world. */
function roomForJoinCode(raw: unknown): Room | null {
  const code = cleanJoinCode(raw);
  if (!code) return null;
  const entry = joinCodes.get(code);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) { joinCodes.delete(code); return null; }
  const room = rooms.get(entry.roomId);
  if (!room || !room.hosted || room.hosted.ownerKey !== entry.ownerKey || room.joinCode?.code !== code) {
    joinCodes.delete(code);
    return null;
  }
  return room;
}

function joinCodeGuessingStilled(ip: string): boolean {
  const rec = joinCodeFails.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.since > 10 * 60 * 1000) { joinCodeFails.delete(ip); return false; }
  return rec.fails >= 10;
}

function noteJoinCodeFail(ip: string): void {
  const now = Date.now();
  const rec = joinCodeFails.get(ip);
  if (!rec || now - rec.since > 10 * 60 * 1000) joinCodeFails.set(ip, { fails: 1, since: now });
  else rec.fails++;
}
/** Sign-in tokens issued by /api/table/auth: token → Discord user. */
const authTokens = new Map<string, { id: string; name: string }>();

// ── The real deck (Nigel's word, 2026-10-16) ─────────────────────
// A bound seat is dealt from its Tender's own collection: their
// Awoken, with the true card faces the site serves, the stats the
// game's own payload builder computes, and the element the sum of
// the parts declares. The binding is one Discord name ↔ one Tender.

async function bindingFor(discordId: string): Promise<number | null> {
  try {
    const rows = await db.select().from(schema.tableBindings)
      .where(eq(schema.tableBindings.discordId, discordId)).limit(1);
    return rows.length ? rows[0].tenderId : null;
  } catch { return null; }
}

async function tenderDisplayName(tenderId: number): Promise<string | null> {
  try {
    const rows = await db.select().from(schema.tenders)
      .where(eq(schema.tenders.id, tenderId)).limit(1);
    return rows.length ? (rows[0].tenderName ?? null) : null;
  } catch { return null; }
}

const ELEMENT_ORDER = ["tide", "sky", "stone", "root", "fire"];

/** An Awoken's element for the Table's one-glyph face: the dominant
 *  filed element across its parts (the sum-of-the-parts law), ties
 *  broken by the canonical order, no tally at all → neutral. */
function dominantElement(layers: { element?: string | null }[]): string {
  const tally = new Map<string, number>();
  for (const layer of layers) {
    const el = layer.element ?? null;
    if (el && el !== "neutral") tally.set(el, (tally.get(el) ?? 0) + 1);
  }
  let best = "neutral";
  let bestCount = 0;
  for (const el of ELEMENT_ORDER) {
    const count = tally.get(el) ?? 0;
    if (count > bestCount) { best = el; bestCount = count; }
  }
  return best;
}

// ── FATE AT THE TABLE (Nigel, 2026-10-17) ─────────────────
// Toughness IS the Armor Class. Every blow rolls a d20 to
// hit; the attack bonus is the striker's ELEMENT (stone +1,
// root +2, tide +3, sky +4, fire +5) plus its LEVEL steps
// (+1 at levels 3, 6, 9). A landed blow's harm is SUMS:
// each of the striker's parts rolls its own element's die
// (the skeleton's dice: sky d4, root d6, tide d8, stone
// d12, fire d10) plus its filed power, and the rolls add.
// Then DIABLO's equation mitigates what landed: harm ×
// (1 − armor/(armor + 50 × attacker's level)), the armor
// being the defender's toughness — or a dark thing's armor.
// ENEMY AC (Nigel, 2026-10-22): a dark thing's armor IS
// its AC — base 10 + its kind's AC bonus, read off its
// workshop record (enemyACFor) — so the equation's armor
// term for the dark is the full AC the hit was declared
// against: one number serves both, hit first, ratio after.
// What survives burns the Awoken's SHIELD first: the sum
// of its parts — each part rolling its own element's die —
// rolled when it is summoned (shieldPoolFor, below); overflow
// wounds. A natural 20 always hits and rolls its harm dice
// twice; a natural 1 always misses. The Written Light is
// not a blow: workings' harm ignores AC and armor alike,
// as spell harm always has. Skills, spells, and runes that
// ADD to AC are named for the future — the hooks live in
// acOf() below, returning 0 until content fills them.
export const FATE_DIE: Record<string, number> = { sky: 4, root: 6, tide: 8, stone: 12, fire: 10, neutral: 6, unaligned: 6, dark: 6 };
const ELEMENT_HIT_BONUS: Record<string, number> = { stone: 1, root: 2, tide: 3, sky: 4, fire: 5 };
/** ELEMENT REACH (Phase B): how many hexes (×69px) an element's
 *  light strikes across the continuous field. DOUBLED by
 *  Nigel's ruling of 2026-11-10 (ranges ×2), stone alone
 *  standing — the melee set is NAMED at the homeland's copy
 *  (HOMELAND_ELEMENT_REACH in actions.ts): swordshield,
 *  sword and spear among the weapons, stone among the
 *  elements. test60 holds this copy to the homeland's, cell
 *  for cell. */
export const ELEMENT_REACH: Record<string, number> = { stone: 3.19, root: 12.75, fire: 12.75, tide: 19.13, sky: 25.5 };
/** THE RUNIC WEAPON (Phase A2, striking from Phase B): its die,
 *  its reach in hexes, its cadence, and the AC it lends a bare
 *  Tender, by wielded key. The key is read LIVE at strike time.
 *  (The arrow's reach doubled to 8 with the 2026-11-10 ruling;
 *  swordshield 1, sword 1 and spear 2 are melee and did not
 *  move.) */
export const WEAPON_DIE: Record<string, number> = { swordshield: 6, sword: 10, spear: 6, arrow: 4 };
export const WEAPON_RANGE_HEX: Record<string, number> = { swordshield: 1, sword: 1, spear: 2, arrow: 8 };
export const WEAPON_COOLDOWN_MS: Record<string, number> = { swordshield: 1000, sword: 1100, spear: 1050, arrow: 1400 };
const WEAPON_AC: Record<string, number> = { swordshield: 3, sword: 1, spear: 0, arrow: 0 };
const WEAPON_KEYS = ["swordshield", "sword", "spear", "arrow"];
/** One weapon's contract standing (Phase C), as the menu
 *  stream files it: tender_weapons rows carry level,
 *  attunement_element, attunement_depth and the two node
 *  columns (manifest_node, signature_node); the progress
 *  view's arsenal entries mirror them as
 *  { level, element, depth, manifest, signature }. */
export interface WeaponContract { level: number; element: string | null; depth: number; manifest: boolean; signature: boolean; }
function defaultWeaponContract(): WeaponContract {
  return { level: 1, element: null, depth: 0, manifest: false, signature: false };
}
/** Read a weapon's contract FRESH, tolerating the contract
 *  columns/view fields being absent until the menu stream's
 *  build lands: the arsenal view first (when it carries the
 *  nodes), then the row itself for whatever columns stand. */
async function weaponContractFor(expKey: string | null, weaponKey: string | null): Promise<WeaponContract> {
  const c = defaultWeaponContract();
  if (!expKey || !weaponKey) return c;
  try {
    const progress = await getTenderProgress(expKey).catch(() => null) as any;
    const entry = progress?.arsenal?.find((w: any) => w.key === weaponKey);
    if (entry) {
      if (typeof entry.level === "number") c.level = entry.level;
      c.element = entry.element ?? null;
      if (typeof entry.depth === "number") c.depth = entry.depth;
      if (typeof entry.manifest === "boolean") c.manifest = entry.manifest;
      if (typeof entry.signature === "boolean") c.signature = entry.signature;
    }
  } catch { /* the contract is a reading; never let it break the room */ }
  try {
    const row = sqlite.prepare("SELECT * FROM tender_weapons WHERE owner_key = ? AND weapon_key = ?")
      .get(expKey, weaponKey) as any;
    if (row) {
      if (typeof row.level === "number") c.level = row.level;
      if ("attunement_element" in row) c.element = row.attunement_element ?? null;
      if (typeof row.attunement_depth === "number") c.depth = row.attunement_depth;
      if ("manifest_node" in row) c.manifest = !!row.manifest_node;
      if ("signature_node" in row) c.signature = !!row.signature_node;
    }
  } catch { /* as above */ }
  return c;
}
function applyWeaponContract(p: Player, c: WeaponContract): void {
  p.weaponLevel = c.level;
  p.weaponElement = c.element;
  p.weaponDepth = c.depth;
  p.weaponManifest = c.manifest;
  p.weaponSignature = c.signature;
}
/** The wielded weapon's reach in hexes (Phase C referee law):
 *  its base reach, or — once attuned (depth ≥ 1, an element
 *  set) — its ELEMENT's reach instead. The spear's Signature
 *  (LONGSHAFT) adds one hex on top of whichever applies. */
function weaponRangeHexOf(p: Player): number {
  const wk = p.weaponKey ?? "";
  let range = WEAPON_RANGE_HEX[wk] ?? 0;
  if ((p.weaponDepth ?? 0) >= 1 && p.weaponElement && ELEMENT_REACH[p.weaponElement] != null) {
    range = ELEMENT_REACH[p.weaponElement];
  }
  if (wk === "spear" && p.weaponSignature) range += 1;
  return range;
}
/** The wielded weapon's harm roll (Phase C): its die, plus a
 *  point per level past the first, plus the sword Signature's
 *  KEEN edge (+2) — all before Fate's mitigation. */
function weaponDamageOf(p: Player, wk: string): number {
  return dN(WEAPON_DIE[wk])
    + Math.max(0, (p.weaponLevel ?? 1) - 1)
    + (wk === "sword" && p.weaponSignature ? 2 : 0);
}
/** A wield-switch (or a fade) dismisses a Tender's live
 *  Manifest copies at once. */
function dismissManifests(room: Room, ownerKey: string): void {
  if (room.manifests) room.manifests = room.manifests.filter(m => m.ownerKey !== ownerKey);
}
/** The dark's AC under the default workshop record — base
 *  10 + each kind's bonus (Enemy AC, Nigel 2026-10-22).
 *  Spawns read the live record through enemyACFor; this
 *  table is the fallback for a roster entry that carries
 *  no armor of its own. */
export const DARK_ARMOR: Record<string, number> = Object.fromEntries(
  Object.entries(ENEMY_ARMOR_DEFAULTS).map(([k, v]) => [k, ENEMY_AC_BASE + v]),
);
const DARK_SPEED: Record<string, number> = { fray: 3, unraveler: 2, hollow: 0, tangle: 1,
  walker: 1, walker_m: 1, walker_l: 1, mauler: 3, mauler_m: 3, mauler_l: 3,
  worm: 1, worm_m: 1, worm_l: 1, moth: 3, moth_m: 3, moth_l: 3, ghostwalker: 4,
  fray_m: 3, fray_l: 3, creeper: 3, creeper_m: 3, creeper_l: 3 };
function dN(sides: number): number { return 1 + Math.floor(Math.random() * sides); }
function fateLevelBonus(level: number): number { return Math.floor(Math.max(1, level) / 3); }
function fateMitigate(raw: number, armor: number, attackerLevel: number): number {
  if (raw <= 0) return 0;
  const cut = armor / (armor + 50 * Math.max(1, attackerLevel));
  return Math.max(1, Math.round(raw * (1 - cut)));
}
/** An Awoken's parts for Fate: its worn pieces, each with a
 *  filed element and power. A card dealt without parts
 *  strikes as one piece of its own element and whole power. */
function partsOf(card: TableCard): { element: string; power: number }[] {
  if (card.parts && card.parts.length) return card.parts;
  return [{ element: card.element, power: card.power }];
}
function fatePartsDamage(card: TableCard, crit: boolean, critHalfSteps = 0): number {
  let total = 0;
  for (const part of partsOf(card)) {
    const die = FATE_DIE[part.element] ?? 6;
    total += dN(die) + part.power;
    if (crit) total += dN(die);
  }
  // CRITICAL DEEPENING (the zodiac's crit-damage reading,
  // Recovery #1): a crit deals 2× damage, and each
  // half-step of "critDamage" the striker's Tender holds
  // adds +0.5× to that multiple — the doubled total is
  // scaled by (2 + 0.5 × half-steps) / 2. At zero held the
  // scale is exactly 1: the machinery is untouched. No
  // star on the v2 wheel carries the verb yet; the
  // Starwright can write it, and the seam reads it.
  if (crit && critHalfSteps > 0) total = Math.round(total * (2 + 0.5 * critHalfSteps) / 2);
  return total;
}
/** THE SHIELD POOL (the shield law, Nigel 2026-10-22 — the
 *  homeland's rollShieldFor in actions.ts, mirrored exactly
 *  so both grounds reckon identically): an Awoken's shield
 *  pool is the SUM of its parts — EVERY layer of its payload
 *  rolls ONE die of its own element (Sky d4 · Root d6 · Tide
 *  d8 · Fire d10 · Stone d12; an unfiled layer is neutral,
 *  d6), aspect layers counted like any other part, and no
 *  layer's power or toughness feeds the roll: one layer, one
 *  die. Rolled at the summoning, when the Awoken takes the
 *  field; the pool burns before HP, as it always has. A card
 *  with no shieldParts at all never came from a payload —
 *  it is a stand-in (the TEST_POOL company an unbound seat
 *  brings, built at the join with synthetic strike parts but
 *  no real layers) — and for those the fallback preserves
 *  the old reading whole: toughness × one die of the card's
 *  single element. Exported so a proof can read the reckoning
 *  directly, as castModFor is read. */
export function shieldPoolFor(card: TableCard, extraDice = 0): number {
  if (card.shieldParts) {
    let pool = 0;
    for (const layer of card.shieldParts) pool += dN(FATE_DIE[layer.element ?? "neutral"] ?? 6);
    // THE ZODIAC'S SHIELD DICE (Recovery #1): each
    // shieldDice point the summoning Tender holds rolls
    // ONE MORE DIE into the pool — the parts' dice again,
    // in their own order, cycling as many times as the
    // sum runs (the homeland's rollShieldFor keeps the
    // same reading, so both grounds compose a widened
    // pool the same way).
    if (extraDice > 0 && card.shieldParts.length > 0) {
      for (let i = 0; i < extraDice; i++) {
        const layer = card.shieldParts[i % card.shieldParts.length];
        pool += dN(FATE_DIE[layer.element ?? "neutral"] ?? 6);
      }
    }
    return pool;
  }
  return card.toughness * dN(FATE_DIE[card.element] ?? 6)
    + (extraDice > 0 ? Array.from({ length: extraDice }, () => dN(FATE_DIE[card.element] ?? 6)).reduce((a, b) => a + b, 0) : 0);
}
/** The dark's harm: its power, rolled as that many of the
 *  curse's dice (d6), summed; a critical rolls them twice. */
function fateDarkDamage(enemy: EnemyUnit, crit: boolean): number {
  let total = 0;
  const n = Math.max(1, enemy.power);
  for (let i = 0; i < n; i++) { total += dN(6); if (crit) total += dN(6); }
  return total;
}
/** AC beyond toughness (Nigel's naming): the zodiac's
 *  Awokin AC clauses, summed over the stars the unit's
 *  Tender holds (Recovery #1 — the seam the effects ledger
 *  named: this function "returns 0 today — 'Nothing adds
 *  yet'"; now the wheel adds). An unbound seat holds no
 *  stars and adds nothing. */
function acBonusOf(room: Room, unit: FieldUnit): number {
  const seat = seatByKey(room, unit.ownerKey);
  return seat?.expKey ? fxSum(seat.expKey, "awokinAc") : 0;
}

// ── THE CASTING LAW AT THE TABLE (Phase C; the book's law,
// grimoire.ts): each class owns a school — Warden the Ward,
// Runewright the Rune, Binder the Binding, Witch the Spell
// school itself. A cast IN the caster's school takes +2 plus
// the level ladder (fateLevelBonus: +1 at Lv 3, 6, 9…). The
// Spell school stands OPEN: any other tender casts it at ±0.
// Cross-class on the closed schools (ward / rune / binding)
// takes −3. The SAGE owns no school: −2 on EVERY cast, spells
// included (softened from −3 by Nigel's ruling, 2026-10-20). Classless and unknown classes stand as no school
// (spell ±0, closed schools −3). Every cast ROLLS: d20 + mod
// against DC = the spell's level (numbers.level, default 1)
// + 10. A natural 20 always stands; a natural 1 always
// unravels — the Keeper's manners, as Fate keeps them.
const CLASS_SCHOOL: Record<string, string | null> = {
  warden: "ward", runewright: "rune", binder: "binding", witch: "spell", sage: null,
};
/** The casting modifier, by class and school — the whole
 *  of the Casting Law's arithmetic in one pure place, so a
 *  proof can read the table directly (test56) instead of
 *  sampling dice for a one-pip truth. The Sage's line is
 *  Nigel's buff (2026-10-20): −2 on EVERY cast, where −3
 *  stood before — she is not so weak a caster. */
export function castModFor(classKey: string | null | undefined, tenderLevel: number, school: string): number {
  if (classKey === "sage") return -2;
  if (classKey && CLASS_SCHOOL[classKey] === school) return 2 + fateLevelBonus(tenderLevel);
  if (school === "spell") return 0;
  return -3;
}
/** THE CURSE TERM (Nigel, 2026-10-21 16:26): "tenders can
 *  summon in the cursed lands but they suffer a −3 to cast
 *  from the attrition. that applies to all casts." EVERY cast
 *  a tender makes at the Table while STANDING ON A CURSED
 *  TILE takes −3 — the summon cast and every Grimoire
 *  working alike. One shared term, sourced from the caster's
 *  standing tile at the moment of the cast, folded into the
 *  Table's cast reckonings ONLY — it lives here, never in
 *  castModFor, so it cannot leak into the homeland's rolls. */
function curseCastTerm(room: Room, player: Player): number {
  if (!player.hex) return 0;
  return room.map.get(player.hex)?.cursed ? -3 : 0;
}
/** A signed term in plain words, for the tale: +3, −2, +0. */
function signedTerm(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : `+${n}`;
}
/** REAGENT EMPOWERMENT AT THE TABLE (Nigel's law,
 * 2026-10-25 10:22; the Table half ruled 2026-10-26,
 * Fork A, in his words: "Table: empower from my own
 * pouch"): a cast made with the working's full reagent
 * set in the CASTER'S OWN pouch is empowered exactly as
 * at the homeland door — half the cast's final charged
 * energy (rounded up), +2 on the casting roll, the set
 * consumed the moment the cast is made, fizzle or not.
 * The pouch is the seat's bound Tender's own
 * tender_inventory — the very pouch Table claims land in
 * (claimPackDrop) — counted and spent through the
 * homeland's one reckoning (reagentSets.ts), never a
 * forked copy. The room's shared Pack is NEVER read and
 * NEVER consumed: the take belongs to everyone seated
 * until it is claimed, and only claimed stores empower.
 * An UNBOUND seat (a Discord guest with no Tender behind
 * the seat) holds no pouch: nothing is counted for it,
 * and its casts stand exactly as they always have —
 * unempowered, never gated, never refused for want of
 * reagents. And reagents never gate a Table cast for
 * anyone: without the full set, the cast is
 * byte-for-byte the cast it has always been. */
export function castEmpowermentFor(player: Player, spellKey: string): ReagentEmpowerment {
  if (!player.expKey) return { active: false, lines: [] };
  return reagentEmpowermentFor(player.expKey, spellKey);
}

/** Spend an active empowerment's set out of the caster's
 * own pouch. Called only at the moment a cast's charge
 * has landed — so a cast refused before its charge
 * (reach, caps, an empty purse) consumes nothing, as at
 * the homeland door. */
function spendCastEmpowerment(player: Player, empowerment: ReagentEmpowerment): void {
  if (empowerment.active && player.expKey) consumeReagentSet(player.expKey, empowerment.lines);
}

function rollCast(room: Room, player: Player, def: { kind: string; name: string; numbers?: Record<string, number> }, bonusMod = 0): { ok: boolean; roll: number; mod: number; dc: number; curse: number } {
  const school = def.kind;
  const curse = curseCastTerm(room, player);
  const mod = castModFor(player.classKey, player.tenderLevel, school) + curse + bonusMod;
  const dc = (def.numbers?.level ?? 1) + 10;
  const roll = dN(20);
  const ok = roll === 20 || (roll !== 1 && roll + mod >= dc);
  return { ok, roll, mod, dc, curse };
}
/** THE WITCH'S MISCAST MERCY AT THE TABLE (Nigel,
 *  2026-10-22; Recovery R8): a Witch whose cast unravels
 *  here is refunded the mercy's share of what the cast
 *  actually charged — witchMiscastRefundFor (skills.ts) is
 *  the one reckoning, read by the homeland too. The refund
 *  returns to the purse the charge was taken from: the
 *  campaign bank in a seeded campaign, the seat's own
 *  energy otherwise, or the bastion's one pool when the
 *  summon cast drew on it (fromBastionPool). Like every
 *  refund here it is uncapped, for it can never lift a
 *  purse above what it held before the cast. Returns the
 *  amount refunded (0 for every other class). */
function refundTableFizzle(room: Room, player: Player, paid: number, fromBastionPool = false): number {
  const refunded = witchMiscastRefundFor(player.classKey, paid);
  if (refunded <= 0) return 0;
  if (fromBastionPool && room.bastion) room.bastion.pool += refunded;
  else if (room.campaign && !room.campaign.over && room.campaign.seeded) room.campaign.bank += refunded;
  else player.energy += refunded;
  return refunded;
}

/** A fizzled cast (the Casting Law): the energy is already
 *  spent — the working simply does not happen. The tale names
 *  the unravel AND its reckoning, and the caster's gesture
 *  still plays. `paid` is what the cast actually charged
 *  (after every price reckoning that applied): a Witch's
 *  unravel refunds her mercy's share of it at once, and the
 *  tale names the return, so what she sees is what she got. */
function castUnravels(room: Room, player: Player, spellName: string, reck?: { roll: number; mod: number; dc: number; curse: number }, paid?: number): void {
  player.castAt = Date.now();
  const refunded = paid != null ? refundTableFizzle(room, player, paid) : 0;
  const mercy = refunded > 0 ? ` The Witch's mercy returns ✦${refunded} of the spent energy.` : "";
  tell(room, (reck
    ? `${player.name}'s ${spellName} unravels — rolled ${reck.roll} ${signedTerm(reck.mod)} against DC ${reck.dc}${reck.curse ? " (the curse presses −3)" : ""}: the roll falls short.`
    : `${player.name}'s ${spellName} unravels — the roll falls short.`) + mercy);
}
/** THE SUMMON CAST'S GIFT (Nigel, 2026-10-21 16:26; the
 *  Keeper's pencil, proceeding unstruck): summoning is not
 *  a Grimoire page, so the casting law's SCHOOL terms do not
 *  ride it — no in-school +2, no cross-school −3, no level
 *  ladder. What remains of the gift is the class truth that
 *  was never a school term: the Sage's −2 on EVERY cast. The
 *  rest of the summon reckoning — the summoner's power and
 *  the curse's −3 — is named at the cast road itself. */
function summonGiftFor(player: Player): number {
  return player.classKey === "sage" ? -2 : 0;
}
/** Is this seat a seated Sage? (Her company stands taller —
 *  keyed per-owner, so two sages in a room bless only their
 *  own companies.) */
function ownerIsSage(room: Room, ownerKey: string): boolean {
  return seatByKey(room, ownerKey)?.classKey === "sage";
}

/** AN AWOKIN'S ARMOR CLASS AT THE TABLE (the Company
 *  Bonuses, Nigel 2026-10-22 12:27; coded in 2026-10-23,
 *  Recovery R7): its toughness, plus acBonusOf's standing
 *  term, plus its Tender's COMPANY AC (companyAcBonusFor —
 *  the Warden's +4, the Sage's +2), plus the prepared
 *  bastion's +3 for the host's own Awokin behind walls
 *  raised in time. One reckoning, read by the dark's blow
 *  whole; exported so a proof can read it directly, as
 *  castModFor and shieldPoolFor are read. Fate's MITIGATION
 *  of a landed blow reads the same company term without
 *  the bastion's walls (the walls turn blows aside at the
 *  roll; they are not the Awokin's own hide) — see blowOnce. */
export function awokinAcFor(room: Room, victim: FieldUnit): number {
  return victim.card.toughness + acBonusOf(room, victim)
    + companyAcBonusFor(seatByKey(room, victim.ownerKey)?.classKey, seatByKey(room, victim.ownerKey)?.expKey)
    + (room.bastion?.prepared && seatByKey(room, victim.ownerKey)?.expKey === room.bastion.hostKey ? 3 : 0);
}

/** THE WITCH'S COMPANY PRICE (Nigel, 2026-10-22 12:27;
 *  Recovery R7): "party members she has cast grant a
 *  half-energy bonus to her casting until they dissipate."
 *  At the Table every standing Awokin arrived by its
 *  owner's summon cast — placeUnit has no other caller —
 *  and a cast Awokin stands in its Tender's party by the
 *  cast's own enrolment (Nigel, 2026-10-24 — following
 *  means in party, and a landed summon follows), so a cast
 *  party member stands exactly when one of her Awokin
 *  stands whose card is of her party (an unbound seat's
 *  company counts whole). The price of every cast she
 *  makes — the summon cast and the Grimoire doors alike —
 *  reads through witchCastCostFor with that standing. */
function witchCompanyPrice(room: Room, player: Player, cost: number): number {
  if (player.classKey !== "witch") return cost;
  // THE WITCH'S COMPANY SCOPE STARS (wi_b8, wi_k; wired
  // with the effects build): holding either, ANY Awokin
  // she has standing at the Table counts as a cast party
  // member for this price — "also covers the Awokin the
  // tender summons at the Table", the stars' own words.
  const scoped = player.expKey ? witchCompanyScopeFor(player.expKey) : false;
  const standing = [...room.field.values()].some(u => u.ownerKey === player.key
    && (scoped || u.card.awokenId == null || !player.expKey || isPartyMember(player.expKey, u.card.awokenId)));
  return witchCastCostFor(player.classKey, cost, standing);
}

/** One roster creature's Table card, built from its payload
 *  — the single shaping of a roster creature's card, wherever
 *  the Table needs it. Its id is STABLE — "roster-" + the
 *  creature's ledger id — because the campaign recast ledger
 *  (recastCount / noteDissipation) keys a creature's returns
 *  by card id: a fresh random id per build would mint a new
 *  face each time and the recast price could never gather. */
function cardFromPayload(payload: NonNullable<Awaited<ReturnType<typeof awakenedPayloadById>>>): TableCard {
  return {
    id: `roster-${payload.id}`,
    name: payload.name,
    power: payload.power,
    toughness: payload.toughness,
    element: dominantElement(payload.layers as { element?: string | null }[]),
    art: payload.image_url,
    level: payload.level,
    awokenId: payload.id,
    parts: ((payload.layers ?? []) as { category?: string; element?: string | null; power?: number | null }[])
      .filter(l => ["body", "arms", "head", "aura"].includes(l.category ?? ""))
      .map(l => ({ element: l.element ?? "neutral", power: l.power ?? 0 })),
    // The shield's parts: the payload's layers WHOLE — no
    // category filter, payload order kept — so background
    // and aspect layers roll their dice beside body, arms,
    // head and aura, as the homeland's rollShieldFor reads
    // parseLayers' output (every layer it returns, one die
    // of the layer's own element apiece).
    shieldParts: ((payload.layers ?? []) as { element?: string | null }[])
      .map(l => ({ element: l.element ?? "neutral" })),
    layers: ((payload.layers ?? []) as { source_id?: string; category?: string; imageUrl?: string | null }[])
      .map(l => ({ source_id: l.source_id ?? "", category: l.category ?? "", imageUrl: l.imageUrl ?? null })),
  };
}

/** THE WHEEL'S COMPANY FOR A BOUND SEAT (Nigel, 2026-10-21
 *  16:26 — the wheel summoning law, replacing the deal this
 *  function used to be): the summonable set, in the party's
 *  own order — the wheel LISTS it, so nothing is shuffled.
 *  The exclusions are the deal's old honesty, kept whole:
 *  a member standing on the homeland field cannot also stand
 *  here (Nigel, 2026-10-18; champions and the housed court
 *  are NOT field placements and stay callable, as the
 *  Territory dock promises); a member staged at the bastion
 *  is kept back for the instance that carries it; a creature
 *  still re-coalescing from a fall is callable nowhere. THE
 *  COMPANY IS THE WHEEL'S FAN, NOT THE GATE (Nigel,
 *  2026-10-24): this listing still names the party — the
 *  branch's fan and every other reader read it as they
 *  always have — but the summon cast itself no longer
 *  refuses a non-member: any Awokin of the Tender's deck
 *  may be named at the cast (the summonCast door builds its
 *  card from the roster, under this function's own
 *  exclusions), and the gate lives on the following. A
 *  Tender who keeps no party has an empty company fan —
 *  and a full deck at the cast all the same. An instance's staged
 *  company (stagedOnly) stands apart, as its own exception.
 *  Members currently FIELDED at this Table are set aside by
 *  the caller — the company is who can still be called. */
export async function companyForTender(tenderId: number, opts?: { stagedOnly?: boolean }): Promise<TableCard[]> {
  const ownerKey = tenderOwnerKey(tenderId);
  const placedRows = await db.select().from(schema.fieldPlacements)
    .where(eq(schema.fieldPlacements.ownerKey, ownerKey)).catch(() => [] as { awakenedId: number }[]);
  const placedIds = new Set(placedRows.map(r => r.awakenedId));
  const stagedAll = stagedIdsFor(ownerKey);
  const stagedSet = new Set(stagedAll);
  const nowMs = Date.now();
  const ids: number[] = opts?.stagedOnly ? stagedAll : partyIdsFor(ownerKey);
  const cards: TableCard[] = [];
  for (const id of ids.slice(0, 120)) {
    if (placedIds.has(id)) continue;
    if (!opts?.stagedOnly && stagedSet.has(id)) continue;
    const row = sqlite.prepare("SELECT dispersed_until FROM awakened WHERE id = ?").get(id) as { dispersed_until: number | null } | undefined;
    if (row?.dispersed_until && row.dispersed_until > nowMs) continue;
    const payload = await awakenedPayloadById(id).catch(() => null);
    if (!payload) continue;
    cards.push(cardFromPayload(payload));
  }
  return cards;
}

/** What a seat's company was built from, in one string: the
 *  summonable set's source (the party's ids, the staged set,
 *  or the stand-in pool) and which of it this seat currently
 *  has fielded. When the string turns, the company is stale. */
function companySignature(room: Room, player: Player): string {
  const fielded = [...room.field.values()]
    .filter(u => u.ownerKey === player.key)
    .map(u => u.card.awokenId ?? u.card.id)
    .sort()
    .join(",");
  const source = player.expKey
    ? player.stagedDeal
      ? `staged:${stagedIdsFor(player.expKey).join(",")}`
      : `party:${partyIdsFor(player.expKey).join(",")}`
    : "pool";
  return `${source}|fielded:${fielded}`;
}

/** Rebuild a seat's company from its source, the fielded set
 *  aside. Bound seats read the ledger (companyForTender);
 *  unbound seats set the fielded aside from the pool they
 *  brought. The signature is stamped at the end, so a send
 *  racing the build keeps the old company for one push and
 *  the next push carries the new. */
async function refreshCompany(room: Room, player: Player): Promise<void> {
  const sig = companySignature(room, player);
  const fieldedIds = new Set([...room.field.values()].filter(u => u.ownerKey === player.key).map(u => u.card.awokenId).filter((x): x is number => typeof x === "number"));
  const fieldedCardIds = new Set([...room.field.values()].filter(u => u.ownerKey === player.key).map(u => u.card.id));
  if (player.expKey) {
    const tenderId = Number(player.expKey.replace("tender:", "")) || 0;
    const full = tenderId ? await companyForTender(tenderId, player.stagedDeal ? { stagedOnly: true } : undefined).catch(() => [] as TableCard[]) : [];
    player.company = full.filter(cd => !(typeof cd.awokenId === "number" && fieldedIds.has(cd.awokenId)));
  } else if (player.companySource) {
    player.company = player.companySource.filter(cd => !fieldedCardIds.has(cd.id));
  }
  player.companySig = sig;
  player.companyAt = Date.now();
}

/** What a seat's reinforcement deck was built from, in
 *  one string: the Tender's whole roster (ids), the party,
 *  the roads in flight, and this seat's fielded — the deck
 *  is what falls out of that reckoning, so when any of it
 *  turns, the deck is stale. (Recovery R6.) */
function reinforcementsSignature(room: Room, player: Player): string {
  if (!player.expKey) return "none";
  const roster = (sqlite.prepare("SELECT id FROM awakened WHERE owner_key = ? ORDER BY id").all(player.expKey) as { id: number }[]).map(r => r.id).join(",");
  const party = partyIdsFor(player.expKey).join(",");
  const incoming = (player.incoming ?? []).map(i => i.awakenedId).join(",");
  const fielded = [...room.field.values()].filter(u => u.ownerKey === player.key).map(u => u.card.awokenId ?? "").join(",");
  return `${roster}|party:${party}|in:${incoming}|fielded:${fielded}`;
}

/** Rebuild a seat's reinforcement deck (Recovery R6): the
 *  Tender's owned Awoken the wheel can call in — the whole
 *  roster, minus the party (they ride the summon cast),
 *  minus the roads already in flight, minus what stands on
 *  this field, minus what a post keeps (the homeland field,
 *  the bastion's staging, a fall's re-coalescence — the
 *  company's own exclusions, mirrored from
 *  companyForTender). Each entry carries the road's
 *  price: its summon price, as the road always charged. */
async function refreshReinforcements(room: Room, player: Player): Promise<void> {
  const sig = reinforcementsSignature(room, player);
  player.reinforcementsSig = sig;
  player.reinforcementsAt = Date.now();
  if (!player.expKey) { player.reinforcements = []; return; }
  const expKey = player.expKey;
  const party = new Set(partyIdsFor(expKey));
  const incoming = new Set((player.incoming ?? []).map(i => i.awakenedId));
  const fielded = new Set([...room.field.values()].filter(u => u.ownerKey === player.key).map(u => u.card.awokenId).filter((x): x is number => typeof x === "number"));
  const placed = new Set((sqlite.prepare("SELECT awakened_id AS id FROM field_placements WHERE owner_key = ?").all(expKey) as { id: number }[]).map(r => r.id));
  const staged = new Set(stagedIdsFor(expKey));
  const rows = sqlite.prepare("SELECT id, dispersed_until FROM awakened WHERE owner_key = ? ORDER BY id").all(expKey) as { id: number; dispersed_until: number | null }[];
  const now = Date.now();
  const out: NonNullable<Player["reinforcements"]> = [];
  for (const row of rows) {
    if (party.has(row.id) || incoming.has(row.id) || fielded.has(row.id)) continue;
    if (placed.has(row.id) || staged.has(row.id)) continue;
    if (row.dispersed_until && row.dispersed_until > now) continue;
    const payload = await awakenedPayloadById(row.id).catch(() => null);
    if (!payload) continue;
    out.push({
      awakenedId: row.id,
      name: payload.name ?? "An Awokin",
      art: payload.image_url ?? null,
      power: payload.power ?? 1,
      cost: Math.max(1, payload.power ?? 1),
    });
  }
  player.reinforcements = out;
}

/** sendState's freshness watch: a company whose signature
 *  turned, or whose build is a few seconds old (a member's
 *  re-coalescence can end without any signature moving), is
 *  rebuilt in the background; the completed build pushes a
 *  fresh state of its own, so no caller waits on the ledger.
 *  The reinforcement deck rides the same watch (Recovery
 *  R6): its signature is the whole roster against the party,
 *  the roads and the field. */
function maybeRefreshCompany(room: Room, player: Player): void {
  if (player.watcher) return;
  const stale = player.companySig !== companySignature(room, player)
    || (player.companyAt ?? 0) < Date.now() - 10_000;
  const reinfStale = !!player.expKey
    && (player.reinforcementsSig !== reinforcementsSignature(room, player)
      || (player.reinforcementsAt ?? 0) < Date.now() - 10_000);
  if (!stale && !reinfStale) return;
  // Stamp the attempt now so a slow build is not started
  // again by the very next push; refreshCompany re-stamps
  // both marks when it lands.
  if (stale) {
    player.companySig = companySignature(room, player);
    player.companyAt = Date.now();
    void refreshCompany(room, player).then(() => sendState(room)).catch(() => {});
  }
  if (reinfStale) {
    player.reinforcementsSig = reinforcementsSignature(room, player);
    player.reinforcementsAt = Date.now();
    void refreshReinforcements(room, player).then(() => sendState(room)).catch(() => {});
  }
}

/** The company this Tender can NOT call, with where each
 *  one stands instead — the honest margin (the Table Fix
 *  Pass, 2026-10-20). The summoning law stands untouched
 *  (companyForTender above): a body standing on the homeland
 *  field, or staged at the bastion, cannot also be called
 *  here. What changes is only that the absence is NAMED —
 *  every roster member kept back for place comes back with
 *  its whereabouts, for the client's satchel to show beside
 *  the wheel's company. (The Keeper's reading: the silence
 *  was the defect, not the law.) An instance host is dealt
 *  the staged company itself, so for his company the staged
 *  are callable, not elsewhere; the fielded are out of every
 *  company. */
export async function elsewhereForTender(tenderId: number, opts?: { stagedOnly?: boolean }): Promise<{ name: string; element: string; where: "fielded" | "staged" }[]> {
  const ownerKey = tenderOwnerKey(tenderId);
  const placedRows = await db.select().from(schema.fieldPlacements)
    .where(eq(schema.fieldPlacements.ownerKey, ownerKey)).catch(() => [] as { awakenedId: number }[]);
  const placedIds = new Set(placedRows.map(r => r.awakenedId));
  const stagedIds = new Set(stagedIdsFor(ownerKey));
  const rows = await db.select().from(schema.awakened)
    .where(eq(schema.awakened.ownerKey, ownerKey));
  const out: { name: string; element: string; where: "fielded" | "staged" }[] = [];
  for (const row of rows) {
    const fielded = placedIds.has(row.id);
    const staged = stagedIds.has(row.id);
    if (!fielded && !staged) continue;
    if (!fielded && opts?.stagedOnly) continue;
    const payload = await awakenedPayloadById(row.id).catch(() => null);
    out.push({
      name: payload?.name ?? "An Awokin",
      element: payload ? dominantElement(payload.layers as { element?: string | null }[]) : "neutral",
      where: fielded ? "fielded" : "staged",
    });
  }
  return out;
}

/** ── THE PARTY AT THE TABLE (build 2, 2026-10-21; the
 *  wheel build, 2026-10-21) ───────────────────────────────
 *  The company above reads the membership ledger; what
 *  follows is the rest of the party's meeting with the
 *  Table: the seat's own party display, the calling of
 *  reinforcements (the road re-ruled by Nigel, 2026-10-23 —
 *  Recovery R6, below) and their settling, and the
 *  battle-end law. Membership itself lives in
 *  server/src/party.ts; these are its Table roads only. */

/** Every seat a room holds, live and held (away) alike. */
function allSeats(room: Room): Player[] {
  return [...room.players.values(), ...[...room.away.values()].map(h => h.player)];
}

export interface PartySeatView {
  cap: number;
  /** A member's standing for this Table: "field" — standing
   *  on it; "ready" — in the wheel's company, callable by
   *  the summon cast (the state the retired hand's name used
   *  to carry, translated by the wheel law: party members
   *  not currently fielded); "post" — keeping a post the
   *  company could not bring. */
  members: { awakenedId: number; name: string; standing: "field" | "ready" | "post" }[];
  /** Open spots after the members and any reinforcements
   *  still on the road. */
  openSpots: number;
  /** Who is on the road to this party, and when each
   *  arrives (Recovery R6: roads start again at the wheel
   *  when no bastion plays; with a bastion, and between
   *  battles, a fill lands at once and no road stands). */
  incoming: { awakenedId: number; name: string; arrivesAt: number; cost: number }[];
}

/** The seat's party as its own display reads it: who stands
 *  in the party and where each member stands for this Table
 *  (on the field, ready at the wheel, or keeping a post the
 *  company could not bring — the homeland field, the
 *  bastion, a re-coalescence), what spots stand open, and
 *  who is still on the road to the party. Choosing a
 *  member is the Zodiac deck screen's work, and calling a
 *  reinforcement is the wheel's — not this display's. */
function partySeatView(room: Room, player: Player): PartySeatView | null {
  const expKey = player.expKey;
  if (!expKey) return null;
  const nameOf = (id: number): string => {
    const row = sqlite.prepare("SELECT name FROM awakened WHERE id = ?").get(id) as { name: string } | undefined;
    return row?.name ?? "An Awokin";
  };
  const ids = partyIdsFor(expKey);
  const inCompany = new Set((player.company ?? []).map(c => c.awokenId).filter((x): x is number => typeof x === "number"));
  const onField = new Set([...room.field.values()].filter(u => u.ownerKey === player.key).map(u => u.card.awokenId).filter((x): x is number => typeof x === "number"));
  const members = ids.map(id => ({
    awakenedId: id,
    name: nameOf(id),
    standing: (onField.has(id) ? "field" : inCompany.has(id) ? "ready" : "post") as "field" | "ready" | "post",
  }));
  const incoming = (player.incoming ?? []).map(i => ({ awakenedId: i.awakenedId, name: i.name, arrivesAt: i.arrivesAt, cost: i.cost }));
  const cap = partyCapFor(expKey, player.tenderLevel);
  return { cap, members, openSpots: Math.max(0, cap - ids.length - incoming.length), incoming };
}

/** Return a closed road's price to the purse it was charged
 *  from — the seat's own energy, or the campaign bank in a
 *  seeded campaign. A road that LANDS keeps its price spent;
 *  only a road that never lands is refunded, and refunded
 *  whole (the Keeper's pencil, 2026-10-21). */
function refundReinforcement(room: Room, player: Player, inc: { cost: number; fromBank: boolean }): void {
  if (inc.fromBank && room.campaign) room.campaign.bank += inc.cost;
  else player.energy += inc.cost;
}

/** DOES A BASTION PLAY AT THIS TABLE? (Recovery R6): the
 *  room carries a claimed bastion battle — begun or still
 *  gathering — or this seat itself was dealt the bastion's
 *  staged company. Either way the flying bastion is in play
 *  for this seat, and the companies law answers: the air
 *  drop is INSTANT, with no reinforcement time, and the
 *  dropped company does not count against party size beyond
 *  the membership itself — the join below is the plain
 *  at-once fill, charged nothing. */
function bastionPlays(room: Room, player: Player): boolean {
  return (!!room.bastion && !room.bastion.resolved) || !!player.stagedDeal;
}

/** CALL A REINFORCEMENT (Nigel, 2026-10-23 07:21–07:25 —
 *  the re-ruling; Recovery R6). HISTORY: the road was built
 *  2026-10-20 (build 2), retired by the wheel law of
 *  2026-10-21 16:26 — the Keeper's reading, flagged at that
 *  build's release — and Nigel re-ruled it on 2026-10-23:
 *  "the action wheel was meant to be able to set party
 *  members and call reinforcements" — on the homeland too;
 *  reinforcement travel time applies ONLY at the Table when
 *  NO bastion plays; with a bastion the air drop is instant;
 *  on the homeland reinforcements are instant. From play the
 *  same morning (2026-10-23 11:12): "i have 60 awoken in my
 *  deck that could be reinforcements but i see no way to
 *  access them." This is the door.
 *  THE DOOR: the wheel names a deck Awoken that is NOT in
 *  the party (party members ride the summon cast already)
 *  and calls it in. Where a bastion plays, it AIR-DROPS:
 *  membership lands at once, free, exactly as a fill lands.
 *  Where no bastion plays, it walks THE ROAD: its summon
 *  price is charged from the seat's purse at the choosing
 *  (the campaign bank in a seeded campaign), it rides
 *  `incoming[]` for REINFORCEMENT_MS, and settleReinforce-
 *  ments lands its membership when the road completes —
 *  the wheel's summon cast is then the gate to the field,
 *  and the price is paid twice over, as the road always
 *  said: once to call it, and its summon price again to
 *  summon it when it arrives. A battle's end closes the
 *  road and returns the price whole (endBattle). The party
 *  cap counts members and roads together, as it always did. */
async function startReinforcement(room: Room, player: Player, awakenedId: number): Promise<{ ok: boolean; reason?: string }> {
  const expKey = player.expKey;
  if (!expKey) return { ok: false, reason: "Only a bound Tender can call reinforcements — an unbound seat brings its stand-in company whole." };
  const row = sqlite.prepare("SELECT name, dispersed_until FROM awakened WHERE id = ? AND owner_key = ?").get(awakenedId, expKey) as { name: string; dispersed_until: number | null } | undefined;
  if (!row) return { ok: false, reason: "That Awoken is not in your deck." };
  const name = row.name ?? "An Awokin";
  if (row.dispersed_until && row.dispersed_until > Date.now()) {
    return { ok: false, reason: `${name} is still re-coalescing from a fall — it cannot answer a call yet.` };
  }
  if (isPartyMember(expKey, awakenedId)) {
    return { ok: false, reason: `${name} already stands in your party — the wheel's summon cast calls it to the field.` };
  }
  if ((player.incoming ?? []).some(i => i.awakenedId === awakenedId)) {
    return { ok: false, reason: `${name} is already on the road to your party.` };
  }
  if ([...room.field.values()].some(u => u.ownerKey === player.key && u.card.awokenId === awakenedId)) {
    return { ok: false, reason: `${name} already stands on this field.` };
  }
  if (partyIdsFor(expKey).length + (player.incoming ?? []).length >= partyCapFor(expKey, player.tenderLevel)) {
    return { ok: false, reason: "Your party is full — a reinforcement takes a party spot, as a member does." };
  }
  // THE AIR DROP: a bastion plays — the reinforcement lands
  // at once, no road, no road price (the companies law,
  // Nigel 2026-10-22: a company assigned to a flying bastion
  // air-drops anywhere with NO reinforcement time).
  if (bastionPlays(room, player)) {
    const r = await tryAddPartyMember(expKey, awakenedId, player.tenderLevel);
    if (!r.ok) return { ok: false, reason: r.reason };
    tell(room, `🪂 ${name} air-drops to ${player.name}'s party — the bastion carries it, and it stands in the party at once, callable by the wheel's summon cast.`);
    return { ok: true };
  }
  // THE ROAD: no bastion plays, so the reinforcement walks —
  // and a road is walked only while a battle stands to
  // receive it (between battles, the Party tab's fill lands
  // at once and costs nothing, as it always has).
  if (!room.battle.active) {
    return { ok: false, reason: "Reinforcements are called while a battle stands — between battles, fill your party from the Party tab of your Zodiac, and it lands at once." };
  }
  const payload = await awakenedPayloadById(awakenedId).catch(() => null);
  if (!payload) return { ok: false, reason: `${name}'s face could not be read — the call cannot be made.` };
  const cost = Math.max(1, payload.power ?? 1);
  const fromBank = !!(room.campaign && !room.campaign.over && room.campaign.seeded);
  if (!chargePurse(room, player, cost)) {
    return { ok: false, reason: `Not enough energy — the road to ${name} costs ✦${cost}.` };
  }
  (player.incoming ??= []).push({ awakenedId, name, arrivesAt: Date.now() + REINFORCEMENT_MS, cost, fromBank });
  tell(room, `🚶 ${name} is called to ${player.name}'s party — ✦${cost} paid for the road. The road takes ${REINFORCEMENT_MINUTES} minute${REINFORCEMENT_MINUTES === 1 ? "" : "s"}, and it lands only while the battle stands. The price is paid twice over, as the road has always charged: ✦${cost} to call it, and its summon price again to summon it when it arrives.`);
  return { ok: true };
}

/** The seat of a Tender standing in a RUNNING battle at any
 *  Table, live or held — the Zodiac's bench door asks this
 *  before it returns a member to the deck, because a party
 *  standing in a running battle is not benched out from
 *  under it (build 2's pencil, untouched by the wheel law:
 *  its rationale was never the road — the party stands in
 *  the battle, and only an order to the creature itself ends
 *  its standing there). */
export function partyBattleSeatFor(ownerKey: string): { room: Room; player: Player } | null {
  for (const room of rooms.values()) {
    if (!room.battle.active) continue;
    for (const p of allSeats(room)) {
      if (p.expKey === ownerKey && !p.watcher && !p.storytender) return { room, player: p };
    }
  }
  return null;
}

/** Land the roads whose time has come — called on the room's
 *  standing pulse. A road lands
 *  only while its battle still stands (endBattle closes the
 *  roads of a finished battle before this ever sees them).
 *  Membership lands; NO card is dealt — under wheel law the
 *  landed member simply stands in the party, and so in the
 *  wheel's company, callable by the summon cast — unless the
 *  elsewhere law keeps it at a post (the homeland field, the
 *  bastion's staging, a fall's re-coalescence fallen across
 *  the road, or a standing on this very field), where it
 *  joins the party and keeps its post. */
function settleReinforcements(room: Room): void {
  if (!room.battle.active) return;
  const now = Date.now();
  for (const player of allSeats(room)) {
    if (!player.incoming?.length || !player.expKey) continue;
    const due = player.incoming.filter(i => i.arrivesAt <= now);
    if (!due.length) continue;
    player.incoming = player.incoming.filter(i => i.arrivesAt > now);
    const expKey = player.expKey;
    for (const inc of due) {
      void (async () => {
        const already = isPartyMember(expKey, inc.awakenedId);
        if (!already) {
          const r = await tryAddPartyMember(expKey, inc.awakenedId, player.tenderLevel);
          if (!r.ok) {
            // The road completed but the joining was refused:
            // the creature never lands, so its price returns
            // whole, as for a road the battle closed.
            refundReinforcement(room, player, inc);
            tell(room, `${inc.name} reached ${player.name}'s party too late — ${r.reason} The ✦${inc.cost} paid for its road is returned whole.`);
            sendState(room);
            return;
          }
        }
        const placed = sqlite.prepare("SELECT 1 AS one FROM field_placements WHERE owner_key = ? AND awakened_id = ?").get(expKey, inc.awakenedId) as { one: number } | undefined;
        const staged = stagedIdsFor(expKey).includes(inc.awakenedId);
        const row = sqlite.prepare("SELECT dispersed_until FROM awakened WHERE id = ?").get(inc.awakenedId) as { dispersed_until: number | null } | undefined;
        const dispersed = !!row?.dispersed_until && row.dispersed_until > Date.now();
        const onField = [...room.field.values()].some(u => u.ownerKey === player.key && u.card.awokenId === inc.awakenedId);
        const keptAtPost = !!placed || staged || dispersed || onField;
        tell(room, keptAtPost
          ? `👣 ${inc.name} arrives — it joins ${player.name}'s party, and keeps the post it already stands at.`
          : `👣 ${inc.name} arrives — it joins ${player.name}'s party, and answers the wheel's call from here.`);
        sendState(room);
      })();
    }
  }
}

async function currentSky(): Promise<Room["sky"]> {
  try {
    const rows = await db.select().from(schema.settings)
      .where(eq(schema.settings.key, "world_mood")).limit(1);
    if (rows.length) {
      const data = JSON.parse(rows[0].value) as { mood: string; description?: string; endsAt?: string };
      if (data?.mood) return { mood: data.mood, description: data.description ?? "", endsAt: data.endsAt ?? null };
    }
  } catch { /* the sky is a display truth; never let it break the room */ }
  return { mood: "quiet", description: "", endsAt: null };
}

async function loadProfile(key: string, name: string): Promise<{ notes: string; inventory: string[] }> {
  const rows = await db.select().from(schema.tableProfiles)
    .where(eq(schema.tableProfiles.playerKey, key)).limit(1);
  if (rows.length) {
    let inventory: string[] = [];
    try { const parsed = JSON.parse(rows[0].inventory); if (Array.isArray(parsed)) inventory = parsed.filter(x => typeof x === "string"); } catch {}
    return { notes: rows[0].notes, inventory };
  }
  await db.insert(schema.tableProfiles)
    .values({ playerKey: key, displayName: name, notes: "", inventory: "[]" })
    .onConflictDoNothing();
  return { notes: "", inventory: [] };
}

async function saveProfile(player: Player): Promise<void> {
  await db.insert(schema.tableProfiles)
    .values({
      playerKey: player.key,
      displayName: player.name,
      notes: player.notes.slice(0, 8000),
      inventory: JSON.stringify(player.inventory.slice(0, 100)),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.tableProfiles.playerKey,
      set: {
        displayName: player.name,
        notes: player.notes.slice(0, 8000),
        inventory: JSON.stringify(player.inventory.slice(0, 100)),
        updatedAt: new Date(),
      },
    });
}

/** A Tender's AC as the Table's one reckoning knows it:
 *  10, plus the runic weapon's guard read live (the Sword &
 *  Shield's Signature adds its one on the bare path), plus
 *  the zodiac's tenderAc clauses, plus a prepared bastion's
 *  walls for its host. The bare-Tender strike path below
 *  rolls against this same number, and the storyteller's
 *  party cards read it — one helper, so the card can never
 *  promise a different number than the blow will meet. */
function tenderAcFor(room: Room, p: Player): number {
  const wac = (WEAPON_AC[p.weaponKey ?? ""] ?? 0)
    + (p.weaponKey === "swordshield" && p.weaponSignature ? 1 : 0);
  return 10 + wac + (p.expKey ? fxSum(p.expKey, "tenderAc") : 0)
    + (room.bastion?.prepared && p.expKey === room.bastion.hostKey ? 3 : 0);
}

function sharedState(room: Room) {
  const seated = [...room.players.values()].filter(p => !p.watcher);
  // Held seats stand in the party too (marked away), so an
  // absent Tender's figure stays on their hex for those who
  // remain — the room does not pretend they were never here.
  const awaySeated = [...room.away.values()].map(h => h.player).filter(p => !p.watcher);
  const awayKeys = new Set(awaySeated.map(p => p.key));
  // THE LIGHTING SYSTEM (2026-10-26): the room's one light
  // reckoning, stamped onto every tile as it is served —
  // the client renders exactly this and computes none.
  const light = tableLightMap(room);
  return {
    room: room.id,
    mode: room.mode,
    sky: room.campaign?.skyNote ? { ...room.sky, description: room.campaign.skyNote } : room.sky,
    round: room.roundNo,
    threat: [...room.dark.values()].reduce((sum, e) => sum + e.power, 0),
    players: [...seated, ...awaySeated].map(p => ({ key: p.key, name: p.name, companyCount: (p.company ?? []).length, energy: Math.floor(room.campaign && !room.campaign.over && room.campaign.seeded ? room.campaign.bank : p.energy), maxEnergy: p.maxEnergy, tenderHp: p.tenderHp, maxTenderHp: p.maxTenderHp, fallen: p.fallen, storytender: !!p.storytender, hex: p.hex ?? null, pos: p.pos ? roundPos(p.pos) : null, tgt: p.target ? roundPos(p.target) : null, moving: p.pos ? isMoving(p as any) : false, weaponKills: p.weaponKills ?? 0, castAt: p.castAt ?? 0, away: awayKeys.has(p.key), classKey: p.classKey ?? null, weaponKey: p.weaponKey ?? null, weaponLevel: p.weaponLevel ?? 1, weaponElement: p.weaponElement ?? null, weaponDepth: p.weaponDepth ?? 0, weaponManifest: !!p.weaponManifest, weaponSignature: !!p.weaponSignature, ac: tenderAcFor(room, p) })),
    watcherCount: [...room.players.values()].filter(p => p.watcher).length,
    campaign: room.campaign ? {
      bank: Math.floor(room.campaign.bank),
      bankStart: room.campaign.bankStart,
      seeded: room.campaign.seeded,
      over: room.campaign.over,
      storytenderName: room.campaign.storytenderName,
      storytellerKey: room.campaign.storytellerKey,
      panelAccess: [...room.campaign.panelAccess],
      stage: room.campaign.stage,
      deals: room.campaign.deals,
    } : null,
    tale: room.tale.slice(-TALE_CAP),
    map: [...room.map.values()].map(t => ({
      id: t.id, q: t.q, r: t.r, cursed: t.cursed, element: t.element,
      points: { ...t.points },
      curseHp: Math.ceil(t.curseHp), curseMaxHp: t.curseMaxHp,
      // PURIFY (the Purify correction, 2026-11-16): the
      // names of the Awokin whose purify orders stand on
      // this tile — the tile's purifiers, as the
      // homeland's tile card names them.
      purifiers: (room.purifies ?? []).filter(o => o.tileId === t.id).map(o => room.field.get(o.unitKey)?.card.name).filter((n): n is string => !!n),
      landing: t.landingFor ? (seatByKey(room, t.landingFor)?.name ?? null) : null,
      light: light.get(t.id) ?? LIGHT_DARK,
    })),
    dark: [...room.dark.values()].map(e => ({ ...e, pos: roundPos(e.pos), target: e.target ? roundPos(e.target) : null, moving: isMoving(e) })),
    workings: room.workings.map(w => ({ ...w })),
    battle: { active: room.battle.active, wave: room.battle.wave },
    // THE DM's LIGHT OVERRIDES, served in a campaign room
    // and nowhere else (2026-10-26): hex → the level the
    // Storytender set. A casual room serves null — it holds
    // no override and exposes no hand on the light.
    lightOverrides: room.campaign ? [...(room.lightOverrides ?? new Map<string, number>()).entries()] : null,
    // THE LAID LAND, served in a campaign room and nowhere
    // else (Build 2): hex → the pool tile laid there, and
    // hex → the building piece standing on it. Every seat
    // sees the board — the placements are the room's shared
    // ground, not the storyteller's private furniture. A
    // casual room serves null: its land is dealt, never laid.
    tile3d: room.campaign ? [...(room.tile3d ?? new Map<string, string>()).entries()] : null,
    bld3d: room.campaign ? [...(room.bld3d ?? new Map<string, string>()).entries()] : null,
    props3d: room.campaign ? [...(room.props3d ?? new Map<string, string>()).entries()] : null,
    backdrop: room.campaign ? room.campaign.backdrop : null,
    veils: room.campaign ? { ...room.campaign.veils } : null,
    propsPool: room.campaign ? room.campaign.propsPool.map(e => ({ key: e.key, name: e.name, objText: e.objText })) : null,
    // THE STARSEED AT THE TABLE (the battle port): the
    // room's seed and its growth by feeding — the level, the
    // stage the level wears, the fed energy banked, and the
    // fed measure of the next stage while one stands.
    seed: {
      level: room.seedGrowth.level,
      stage: seedStageForLevel(room.seedGrowth.level),
      fedEnergy: room.seedGrowth.fedEnergy,
      nextStageAt: room.seedGrowth.level < 2 ? SEED_FED_FOR_LEVEL_2 : room.seedGrowth.level < 3 ? SEED_FED_FOR_LEVEL_3 : null,
    },
    // HOSTED LAND (Twelve #2): whose land this room stands
    // on, its door, and the lighthouse's served face — the
    // keeper's exact purse rides their own payload; here the
    // room sees the light and the banked minutes whole.
    // Null on the instanced world.
    hosted: room.hosted ? {
      hostName: room.hosted.hostName,
      privacy: room.hosted.privacy,
      source: room.hosted.source,
      beacon: {
        lit: room.beacon?.lit ?? false,
        standing: room.beacon?.standing ?? false,
        bankMinutes: Math.floor((room.beacon?.bankMs ?? 0) / 60000),
      },
    } : null,
    field: [...room.field.values()].map(u => ({
      hex: u.hex, cardId: u.card.id, awokenId: u.card.awokenId ?? null, name: u.card.name, art: u.card.art ?? null, layers: u.card.layers ?? [], element: u.card.element,
      power: u.card.power, toughness: u.card.toughness, hp: u.hp, maxHp: u.maxHp,
      shield: u.shield, maxShield: u.maxShield,
      pos: roundPos(u.pos), tgt: u.target ? roundPos(u.target) : null, moving: isMoving(u),
      follow: !!u.follow,
      // THE ORDERS (the battle port; the Attack order
      // struck by the Purify correction, 2026-11-16): her
      // standing order — only the two ordered postures are
      // served as orders; absent, or a legacy stored
      // "attack", reads as standing, as on the homeland.
      stance: (u.stance === "defense" || u.stance === "binding") ? u.stance : "standing",
      // PURIFY (the Purify correction): the cursed tile
      // this unit's purify order stands on, or null.
      purifyTile: (room.purifies ?? []).find(o => o.unitKey === unitKeyOf(u))?.tileId ?? null,
      level: u.card.level ?? null, ownerKey: u.ownerKey, ownerName: u.ownerName,
    })),
    enemies: room.enemies,
    strikes: room.strikes,
    worldEvents: [...(room.worldEvents ?? []),
      ...(room.hosted ? recentWorldEvents(room.hosted.ownerKey).map(e => ({ ...e, tileId: `${e.q},${e.r}` })) : [])]
      .filter(x => x.at >= Date.now() - 120000),
    // THE SHARED PACK (the loot table fix, 2026-10-25):
    // the room's unclaimed drops, seen by every seat,
    // and each casual fell's visible spring for the
    // clients' flight.
    pack: room.pack ?? [],
    dropFx: (room.dropFx ?? []).filter(f => Date.now() - f.at < 3000),
    // Falls are served for the fall's whole moment — the
    // demo's 3700 ms window (2026-11-03 correction), so a
    // client can draw the gif's full play, not a cut of it.
    rainFalls: (room.rainFalls ?? []).filter(f => Date.now() - f.at < 3700),
    // WATER (Nigel, 2026-12-22): the hosted land's water
    // rides the room snapshot — one game, every face.
    water: room.hosted ? waterView(room.hosted.ownerKey) : { cells: [], rain: [], falls: [], moisture: [] },
    // FLOATING ISLANDS (Nigel, 2026-12-22): the island
    // entities and their marches ride the room snapshot —
    // one game, every face.
    islands: room.hosted ? islandEntities(room.hosted.ownerKey,
      (sqlite.prepare("SELECT id, q, r, z, cursed, sprigs FROM territory_tiles WHERE owner_key = ?").all(room.hosted.ownerKey) as any[])) : [],
    islandMarches: room.hosted ? islandMarchRows(room.hosted.ownerKey) : [],
    bladeFlights: (room.bladeFlights ?? []).filter(f => Date.now() - f.at < 3000),
    bladeCasts: (room.bladeCasts ?? []).filter(f => Date.now() - f.at < 3000),
    manifests: (room.manifests ?? []).filter(m => m.expiresAt > Date.now()).map(m => ({ ownerKey: m.ownerKey, weaponKey: m.weaponKey, count: m.count, expiresAt: m.expiresAt })),
    bastion: room.bastion ? {
      callId: room.bastion.callId, kind: room.bastion.kind, hostName: room.bastion.hostName,
      ambush: room.bastion.ambush, pool: Math.floor(room.bastion.pool), poolMax: room.bastion.poolMax,
      begun: room.bastion.begun, resolved: room.bastion.resolved, size: room.bastion.size,
      prepared: room.bastion.prepared,
    } : null,
  };
}

function sendState(room: Room): void {
  settleTenders(room);
  // The wheel's companies keep themselves fresh: a membership
  // written in the Zodiac, a summon, a recall — each turns a
  // signature somewhere, and the rebuild rides the next push.
  for (const p of room.players.values()) maybeRefreshCompany(room, p);
  const state = sharedState(room);
  for (const [ws, player] of room.players) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    ws.send(JSON.stringify({
      type: "state",
      state,
      // THE privacy law: a company (and the notes and inventory)
      // travels only inside its owner's own payload. Other
      // sockets never receive it — not hidden, absent.
      you: player.watcher ? null : {
        key: player.key,
        name: player.name,
        // THE VEIL ON THIS SEAT (Build 2): how far the
        // Storytender's party-card slider has faded this
        // player's story screen toward black — 0 clear,
        // 1 blacked out. The seat's own screen wears it.
        veil: room.campaign ? (room.campaign.veils[player.key] ?? 0) : 0,
        // HOSTED LAND (Twelve #2): this seat is the standing
        // land's keeper (the light and the door answer to
        // their hand alone); the keeper's lighthouse purse
        // while their land stands open here; and this Tender's
        // own door as their land's record keeps it — the
        // beacon popup's starting shape. Unbound seats hold
        // no land and are served none of it.
        landHost: !!(room.hosted && player.expKey && player.expKey === room.hosted.ownerKey),
        // JOIN BY CODE: the code is the host's to share, so
        // it rides the host's payload alone — guests never
        // receive it from the room (they arrived carrying it).
        joinCode: room.hosted && player.expKey && player.expKey === room.hosted.ownerKey
          ? ensureJoinCode(room)
          : null,
        beaconPurse: room.hosted && player.expKey && player.expKey === room.hosted.ownerKey
          ? { shadow: room.beacon?.shadow ?? 0, bankMinutes: Math.floor((room.beacon?.bankMs ?? 0) / 60000) }
          : null,
        landDoor: player.expKey ? servedLandDoor(room, player.expKey) : null,
        company: player.company ?? [],
        // SUMMONER'S POWER, served with the seat (Nigel,
        // 2026-10-21): the wheel's summon preview shows the
        // cast's shape before the tap — the term is computed
        // here, by the one helper the cast itself rolls with,
        // so the preview can never promise a different number.
        summonersPower: summonersPowerFor(player.expKey, player.tenderLevel, player.classKey),
        // ATTUNEMENT REACH, served with the seat (Nigel,
        // 2026-10-21): the wheel's Attune branch shows the
        // reach it will enforce — the Tender's hex, its
        // ring, and this skill bonus beyond it (the zodiac's
        // "attuneReach" clauses; no stars carry it yet, so
        // the bonus reads 0 until the effects build). Read
        // by the one helper the door itself reckons with.
        attuneReach: attuneReachFor(player.expKey),
        elsewhere: player.elsewhere ?? [],
        notes: player.notes,
        inventory: player.inventory,
        bound: player.bound ?? null,
        energy: Math.floor(room.bastion?.begun && !room.bastion.resolved ? room.bastion.pool : room.campaign && !room.campaign.over && room.campaign.seeded ? room.campaign.bank : player.energy),
        recasts: room.campaign ? (room.campaign.recasts[player.key] ?? {}) : {},
        storytender: player.storytender && room.campaign ? {
          reserve: room.campaign.reserve,
          reserveThreat: room.campaign.reserve.reduce((s, k) => s + (ENEMY_STATS[k]?.power ?? 0), 0),
          partyPower: [...room.field.values()].reduce((s, u) => s + u.card.power, 0),
          deals: room.campaign.deals,
          bank: Math.floor(room.campaign.bank),
          seeded: room.campaign.seeded,
          over: room.campaign.over,
          // THE DICE BOX (Build 2): her last cast, served to
          // her alone — the console's furniture is hers; the
          // room hears the cast in the Tale's one line.
          dice: room.campaign.lastDice ?? null,
        } : null,
        yourCall: (() => {
          if (!player.expKey) return null;
          try {
            const c = sqlite.prepare("SELECT id, kind, column_id, seed_id, join_key FROM bastion_calls WHERE owner_key = ? AND state = 'open' ORDER BY created_at ASC LIMIT 1").get(player.expKey) as any;
            return c ? { id: c.id, kind: c.kind, columnId: c.column_id, seedId: c.seed_id, joinKey: c.join_key } : null;
          } catch { return null; }
        })(),
        maxEnergy: player.maxEnergy,
        band: [...room.field.values()].filter(u => u.ownerKey === player.key).length,
        landing: [...room.map.values()].find(t => t.landingFor === player.key)?.id ?? null,
        bandCap: companyCapFor(player.expKey, player.tenderLevel),
        // THE PARTY (Nigel, 2026-10-20; built 2026-10-21):
        // the creature ids standing in this seat's Tender's
        // party — read fresh from the membership ledger at
        // every send, so an order given here (or a fill made
        // in the Zodiac) shows at once. Unbound seats hold
        // no party.
        party: player.expKey ? partyIdsFor(player.expKey) : [],
        // THE PARTY'S SEAT DISPLAY (build 2): the members
        // with their standings for this Table, the open
        // spots, and any reinforcements still on the road —
        // this seat's eyes only, as the company itself is.
        partyView: player.expKey && !player.storytender ? partySeatView(room, player) : null,
        // THE REINFORCEMENT DECK (Recovery R6): the deck
        // Awoken this seat's wheel can call in — served with
        // the seat, refreshed beside the company, this seat's
        // eyes only.
        reinforcements: player.expKey && !player.storytender ? (player.reinforcements ?? []) : [],
        tenderLevel: player.tenderLevel,
        healTier: player.healTier,
        healAmount: player.healAmount,
        wardRuneUnlocked: player.wardRuneUnlocked,
        startingSpellKey: player.startingSpellKey ?? null,
        tutorialHomeWaiting: !!player.tutorialHomeWaiting,
        unlockedSpells: player.unlockedSpells ?? null,
        classKey: player.classKey ?? null,
        weaponKey: player.weaponKey ?? null,
        weaponLevel: player.weaponLevel ?? 1,
        weaponElement: player.weaponElement ?? null,
        weaponDepth: player.weaponDepth ?? 0,
        weaponManifest: !!player.weaponManifest,
        weaponSignature: !!player.weaponSignature,
        tenderHp: player.tenderHp,
        maxTenderHp: player.maxTenderHp,
        pools: player.pools ?? null,
        castHues: player.castHues ?? {},
      },
    }));
  }
}

function tell(room: Room, text: string): void {
  room.tale.push({ at: Date.now(), text });
  if (room.tale.length > TALE_CAP * 2) room.tale = room.tale.slice(-TALE_CAP);
}

async function getRoom(id: string): Promise<Room> {
  let room = rooms.get(id);
  if (!room) {
    // The Dark's faces resolve once, at the room's making, under
    // the game's current-art law; null means the bundled face.
    const { art } = await resolveCurrentEnemyArt().catch(() => ({ art: {} as Record<string, { url: string } | null> }));
    const campaignMode = id.startsWith("campaign");
    room = {
      id, players: new Map(), away: new Map(), manifests: [], tale: [], sky: await currentSky(),
      mode: campaignMode ? "campaign" : "casual",
      campaign: campaignMode ? loadCampaign(id) : null,
      hosted: null,
      field: new Map(),
      map: freshInstanceMap(campaignMode),
      board: STANDARD_BOARD,
      workings: [],
      enemies: ENEMY_ROSTER.map(e => ({ ...e, art: art[e.name]?.url ?? null })),
      dark: new Map(),
      pendingDark: [],
      bastion: null,
      strikes: [],
      battle: { active: false, wave: 1, timer: null, ticking: false },
      roundNo: 0,
      seedGrowth: { level: 1, fedEnergy: 0 },
      lightOverrides: new Map(),
      dmgBy: new Map(),
      pack: [],
      dropFx: [],
    };
    rooms.set(id, room);
    if (campaignMode) restoreCampaignTale(room);
    // The standing pulse starts with the room (see roomPulse):
    // the curse's withering is standing law, owed even when
    // no battle has been called.
    const madeRoom = room;
    madeRoom.pulseTimer = setInterval(() => { withWriteContext("table:pulse", () => roomPulse(madeRoom)); }, 250);
    madeRoom.pulseTimer.unref?.();
  }
  return room;
}

// ── The Referee (P1, 2026-10-16) ────────────────────────
// The battle loop, run by the room itself. Damage is always
// the attacker's filed Power; Tenders are shielded by their
// standing company and hurt only when nothing stands (or by
// the Hollow, which drains energy instead of blood). Class
// flavor lives in targeting, exactly as the Compendium files
// it: the Unraveler hunts the strongest standing, the Fray
// swarm the weakest, the Tangle pins.

function hexDist(a: string, b: string): number {
  return axialDist(a, b);
}

function seatByKey(room: Room, key: string): Player | undefined {
  for (const p of room.players.values()) if (p.key === key) return p;
  // A held (away) seat is still its owner's seat: landings keep
  // their names and a working still knows whose it is.
  return room.away.get(key)?.player;
}

/** Pay battle EXP to a seat's Tender (bound seats) and keep
 *  the seat's standing true when a level is crossed. */
async function payBattleExp(room: Room, seat: Player, amount: number, why: string): Promise<void> {
  if (!seat.expKey || amount <= 0) return;
  const before = seat.tenderLevel;
  const view = await awardTenderExp(seat.expKey, amount).catch(() => null);
  if (!view) return;
  // SPELL POINTS (Nigel, 2026-11-03): the seat's reading of
  // the book rides the same refresh, so an unlock spent at
  // home shows on the wheel without a rebind.
  seat.startingSpellKey = view.startingSpellKey;
  seat.unlockedSpells = view.unlockedSpells;
  if (view.level > before) {
    const gained = view.level - before;
    seat.tenderLevel = view.level;
    seat.healTier = view.healTier;
    seat.healAmount = view.healAmount;
    seat.wardRuneUnlocked = view.wardRuneUnlocked;
    seat.maxTenderHp = view.maxTenderHp;
    seat.tenderHp = Math.min(view.maxTenderHp, seat.tenderHp + 5 * gained);
    tell(room, `${seat.name} has reached Tender Lv ${view.level} — ${why} The party feels it.`);
  }
}


// ── The Written Light at the Table (2026-10-17) ─────────
// Nigel's ruling brought the glyphs and their functions to
// the Table: WARDS stand on the edge between two hexes,
// RUNES are written on a hex's ground, and BINDING covers
// the whole hex — a sprung rune holds everything standing
// on it, never a chosen one. Workings are written for one
// battle; when the battle ends the light fades (after any
// unfed Crown Shard has fallen where it must).

function neighborsOf(hex: string, board?: BoardDef): string[] {
  const b = board ?? STANDARD_BOARD;
  const t = b.byId.get(hex);
  if (!t) return [];
  return TILE_DIRS.map(([dq, dr]) => `${t.q + dq},${t.r + dr}`).filter(id => b.byId.has(id));
}

// ── The instance map's keepers ─────────────────────────────
/** A fresh instance map. The casual Table keeps its old
 *  law — every tile cursed at its ring's full corruption but
 *  the seed's own ground, the party's first purified earth.
 *  A CAMPAIGN map is born under the default-curse law (Nigel,
 *  2026-10-21 15:45: the default tile of every map is the
 *  curse, prevailing unless held back by some means) — all
 *  127 hexes cursed, the seed's included, corruption by
 *  ring, held-back ground arriving only through play (a
 *  tender's arrival purifies their landing; storyteller
 *  placement in later builds). Existing rooms are made, not
 *  remade: this applies to maps created from this build on. */
function freshInstanceMap(allCursed = false): Map<string, MapTile> {
  const map = new Map<string, MapTile>();
  for (const t of TILE_DEFS) {
    const ring = ringOf(t.id);
    const seed = t.id === SEED_TILE && !allCursed;
    map.set(t.id, {
      id: t.id, q: t.q, r: t.r,
      cursed: !seed, element: seed ? "sky" : null, points: {}, attuneAcc: {},
      curseHp: seed ? 0 : curseHpForRing(ring), curseMaxHp: seed ? 0 : curseHpForRing(ring),
      landingFor: null,
    });
  }
  return map;
}

/** The field is keyed by unit, not by tile — the stack law. */
function unitKeyOf(u: FieldUnit): string { return `${u.ownerKey}|${u.card.id}`; }
function unitsAt(room: Room, tileId: string): FieldUnit[] {
  return [...room.field.values()].filter(u => u.hex === tileId);
}
function unitStanding(room: Room, u: FieldUnit): boolean {
  return room.field.get(unitKeyOf(u)) === u;
}
function placeUnit(room: Room, u: FieldUnit): void { room.field.set(unitKeyOf(u), u); reckonSeatEnergy(room, u.ownerKey); }
function removeUnit(room: Room, u: FieldUnit): void { room.field.delete(unitKeyOf(u)); reckonSeatEnergy(room, u.ownerKey); }

/** One Awokin's share of the one energy law, by the power
 *  band calculateMaxEnergy counts it in: 1–3 → +2, 4–6 → +4,
 *  7–9 → +6, 10+ → +8. The bands are the law's own; this is
 *  only their reading for a single creature. */
function awokinEnergyShare(power: number): number {
  if (power >= 10) return 8;
  if (power >= 7) return 6;
  if (power >= 4) return 4;
  if (power >= 1) return 2;
  return 0;
}

/** THE BONUS FOR THE UNFIELDED (Nigel, 2026-10-21 12:11 —
 *  ruled as the in-hand bonus: "party size 'in hand' on the
 *  zodiac wheel raises your total energy. when they are
 *  summoned, they no longer provide that bonus" — and
 *  TRANSLATED by the wheel law the same day, 16:26: the hand
 *  is retired, so "in hand" now reads "party members NOT
 *  currently fielded"; the numbers never moved, only the
 *  state's name). A bound seat's maximum is a LIVING
 *  reckoning: the standing maximum (calculateMaxEnergy,
 *  which counts every owned Awokin's share, fielded and
 *  unfielded alike, plus the Heart's Deep Breath where it
 *  stands) MINUS the shares of the Awokin this seat currently
 *  has FIELDED at this Table. It is re-reckoned at the
 *  field's only two seams — a unit placed, a unit removed
 *  (placeUnit / removeUnit, verified in this build) — so a
 *  summon lowers it, and every road off the field (a fall, a
 *  curse-unbinding, a recall, a battle-end dissipation)
 *  raises it again; members still standing when a battle
 *  ends keep their shares held back, as they stand. The
 *  readings, stated plainly: when the maximum DROPS, the
 *  seat's current energy CLAMPS to it; when the maximum
 *  RISES, the current energy does NOT fill to meet it — what
 *  returns is room, not energy. Unbound seats carry no
 *  standing reckoning and keep their flat portion untouched.
 *  The campaign bank and the bastion pool keep their own
 *  reckonings — this law governs the seat's own purse only. */
function reckonSeatEnergy(room: Room, ownerKey: string): void {
  const seat = seatByKey(room, ownerKey);
  if (!seat || seat.standingMaxEnergy == null) return;
  let held = 0;
  for (const u of room.field.values()) if (u.ownerKey === ownerKey) held += awokinEnergyShare(u.card.power);
  seat.maxEnergy = Math.max(0, seat.standingMaxEnergy - held);
  if (seat.energy > seat.maxEnergy) seat.energy = seat.maxEnergy;
}
/** CONTINUOUS MOVEMENT (Phase B): a thing moves while it has a
 *  target further than a step away. There are no roads on
 *  entities any more — only a position and a destination. */
function isMoving(e: { pos: Pt; target: Pt | null }): boolean {
  return !!e.target && distPx(e.pos, e.target) > 2;
}
/** The standing light: fielded, arrived, and able to be met. */
function standingUnits(room: Room): FieldUnit[] {
  return [...room.field.values()].filter(u => !isMoving(u));
}
/** TENDER PACE LAW (Nigel, 2026-10-20): the Tender's glide
 *  at the Table runs at a QUARTER of its old 120 px/s. And
 *  cursed ground halves the pace again — for the Tender and
 *  for every Awoken, on both grounds (the dark is NOT
 *  slowed; the ruling names the light). The homeland keeps
 *  its own stride law, halved the same day.
 *  THE QUICKNESS LADDER ON THE GLIDE (Nigel, 2026-10-22;
 *  Recovery R14): the 30 px/s above is the WARDEN rung's
 *  pace — a Tender's glide is raised from it by her class's
 *  ladder ratio (quicknessSpeedFor, server/src/skills.ts:
 *  165/195/225/255/285 against the base 165), so a Sage
 *  glides at 30 × 285/165 and a classless seat at the plain
 *  30. The cursed halving rides on top, unchanged. */
const TENDER_GLIDE_PX = 30;
/** Step one entity toward its target at `speedPx` px/s over `dt`
 *  seconds; on arrival the position is the target's copy and the
 *  target clears. */
function stepToward(e: { pos: Pt; target: Pt | null }, speedPx: number, dt: number): void {
  if (!e.target) return;
  const d = distPx(e.pos, e.target);
  const step = speedPx * dt;
  if (d <= 2 || step >= d) { e.pos = { ...e.target }; e.target = null; return; }
  e.pos = { x: e.pos.x + (e.target.x - e.pos.x) / d * step, y: e.pos.y + (e.target.y - e.pos.y) / d * step };
}
/** BULWARK (Nigel, 2026-10-23 — Recovery R12): the nearest
 *  standing Bulwark shield to a point, across every line on
 *  the field (a wall is a wall, whoever raised it — the
 *  passive walls' own law at this Table), or null when no
 *  shield stands within `reach` px. The shields are the
 *  working's body: a shield at 0 HP is no shield at all.
 *  THE BLACK GATE'S WALL stands in this same reckoning
 *  (2026-10-24, the no-hex-lock build): its one node is a
 *  wall body exactly as a shield is — the dark halts at it,
 *  strikes it, and is shoved back from it — so the scan
 *  reads both bodies and names which it found. */
function nearestStandingWall(room: Room, pos: Pt, reach: number): { w: Working; s: { x: number; y: number; hp: number; maxHp: number }; gate: boolean; d: number } | null {
  let best: { w: Working; s: { x: number; y: number; hp: number; maxHp: number }; gate: boolean; d: number } | null = null;
  for (const w of room.workings) {
    if (w.engine === "bulwark" && w.shields) {
      for (const s of w.shields) {
        if (s.hp <= 0) continue;
        const d = distPx(pos, s);
        if (d <= reach && (!best || d < best.d)) best = { w, s, gate: false, d };
      }
    } else if (w.engine === "blackgate" && w.wall && w.wall.hp > 0) {
      const d = distPx(pos, w.wall);
      if (d <= reach && (!best || d < best.d)) best = { w, s: w.wall, gate: true, d };
    }
  }
  return best;
}

/** BLUEPRINTS AT THE TABLE (Nigel, 2026-12-20 19:46:
 *  "disord is supposed to be the same game it should also
 *  be effected by the blueprint system"). The kind a
 *  behaviour graph is given to, read off a Table body:
 *  a cursed species at any size wears its species graph
 *  (walker_m/l -> walker, as the homeland settle reads
 *  species off the kind word); the Table's own dealt kinds
 *  (hollow/unraveler/tangle) wear their own; the ghost
 *  walker wears none, exactly as the homeland's ghost
 *  stands outside species graphs. */
function blueprintTargetOf(kind: string): string | null {
  const parsed = parseCursedKind(kind);
  if (parsed) return parsed.species;
  if (kind === "hollow" || kind === "unraveler" || kind === "tangle") return kind;
  return null;
}
/** Boldness reckoned from Table state, the homeland's law:
 *  same kind chain-linked within CURSED_GROUP_LINK hexes,
 *  group at the species threshold (old kinds: Keeper
 *  measures — hollow/unraveler dare alone, tangle in a
 *  pair); a purify defender is bold by its errand, as at
 *  home. */
const TABLE_OLD_BOLDNESS: Record<string, number> = { hollow: 1, unraveler: 1, tangle: 2 };
function tableBold(room: Room, e: EnemyUnit): boolean {
  if (e.defendTileId) return true;
  const target = blueprintTargetOf(e.kind);
  if (!target) return false;
  const threshold = (CURSED_BOLDNESS as Record<string, number>)[target] ?? TABLE_OLD_BOLDNESS[target] ?? 1;
  if (threshold <= 1) return true;
  const kin = [...room.dark.values()].filter(o => blueprintTargetOf(o.kind) === target);
  const seen = new Set<string>([e.id]);
  const queue = [e];
  while (queue.length) {
    const cur = queue.pop()!;
    for (const o of kin) {
      if (seen.has(o.id)) continue;
      if (distPx(cur.pos, o.pos) <= CURSED_GROUP_LINK * HEX_PX) { seen.add(o.id); queue.push(o); }
    }
  }
  return seen.size >= threshold;
}
/** Run this body's behaviour graph against Table state.
 *  Null with no graph — standing Table law untouched. */
function tableBehaviourIntent(room: Room, e: EnemyUnit, standing: FieldUnit[]): BehaviourIntent | null {
  const target = blueprintTargetOf(e.kind);
  if (!target) return null;
  let nearD = Infinity;
  for (const u of standing) nearD = Math.min(nearD, distPx(e.pos, u.pos));
  return behaviourIntentFor(target, {
    nearDist: nearD === Infinity ? Infinity : nearD / HEX_PX,
    hpFrac: e.maxHp > 0 ? e.hp / e.maxHp : 1,
    bold: tableBold(room, e),
  });
}


/** BLUEPRINT EVENT ROADS at the Table (Nigel, 2026-12-21):
 *  When it is hurt / When it dies, same graph and values
 *  as the homeland. Summon/Launch machinery shared with
 *  the acts road below. */
function bpTableSummon(room: Room, e: EnemyUnit, sm: BehaviourIntent["summons"][number], now: number): void {
  const standingMine = [...room.dark.values()].filter(x => x.bpParent === e.id).length;
  const want = Math.min(sm.count, sm.cap - standingMine);
  if (want <= 0) return;
  if (!blueprintActionReady(`table:${room.id}:${e.id}:${sm.nodeId}`, now, sm.cooldownSec)) return;
  const suffix = sm.size === "large" ? "_l" : sm.size === "medium" ? "_m" : "";
  const kind = ENEMY_STATS[sm.kind + suffix] ? sm.kind + suffix : sm.kind;
  const base = ENEMY_STATS[kind] ?? { power: 1, hp: 3 };
  const hp = sm.ghost ? Math.max(1, Math.ceil(base.hp / 2)) : base.hp;
  for (let i = 0; i < want; i++) {
    const pos = { x: e.pos.x + (Math.random() - 0.5) * 40, y: e.pos.y + (Math.random() - 0.5) * 40 };
    const foe: EnemyUnit = {
      id: nextDarkId(), hex: nearestTileId(pos, boardOf(room)), kind,
      label: `${sm.ghost ? "Ghost " : ""}${kind.replace(/_m$/, " (medium)").replace(/_l$/, " (large)").replace(/^./, c => c.toUpperCase())}`,
      art: null, power: base.power, hp, maxHp: hp, pinnedUntil: 0,
      pos, target: null, lastTile: e.hex, homePos: { ...pos },
      armor: enemyACFor(kind), lvl: e.lvl, speedGauge: 0,
      bpGhost: sm.ghost, bpParent: e.id, bpExpiresAt: sm.ghost ? now + 40_000 : undefined,
    };
    room.dark.set(foe.id, foe);
  }
  tell(room, `The ${e.label} summons ${want} ${sm.ghost ? "ghost " : ""}${sm.kind}${want > 1 ? "s" : ""}!`);
}
function bpTableLaunch(room: Room, e: EnemyUnit, ln: BehaviourIntent["launches"][number], now: number): void {
  const targets = standingUnits(room).filter(u => distPx(e.pos, u.pos) <= columnPx(ln.range))
    .sort((a, b) => distPx(e.pos, a.pos) - distPx(e.pos, b.pos));
  if (!targets.length) return;
  if (!blueprintActionReady(`table:${room.id}:${e.id}:${ln.nodeId}`, now, ln.cooldownSec)) return;
  room.bpShots ??= [];
  for (let i = 0; i < ln.count; i++) {
    const victim = targets[i % targets.length];
    const travel = Math.round((distPx(e.pos, victim.pos) / HEX_PX) * 220) + i * 120;
    room.bpShots.push({ at: now + travel, unitKey: unitKeyOf(victim), harm: ln.harm,
      projectile: ln.projectile, from: { ...e.pos } });
    witnessStrike(room, { at: now, from: roundPos(e.pos), to: roundPos(victim.pos),
      element: ln.projectile === "shard" ? "dark" : ln.projectile, side: "dark", hit: true, killed: false, fx: ln.fx });
  }
}
function bpTableEventRoad(room: Room, e: EnemyUnit, event: "hurt" | "dies", now: number): void {
  const target = blueprintTargetOf(e.kind);
  if (!target) return;
  const key = `table:${room.id}:${e.id}:${event}`;
  if (!blueprintEventEnter(key)) return;
  try {
    const standing = standingUnits(room);
    let nearD = Infinity;
    for (const u of standing) nearD = Math.min(nearD, distPx(e.pos, u.pos));
    const intent = behaviourIntentFor(target, {
      nearDist: nearD === Infinity ? Infinity : nearD / HEX_PX,
      hpFrac: e.maxHp > 0 ? Math.max(0, e.hp) / e.maxHp : 1,
      bold: tableBold(room, e),
    }, event);
    if (!intent) return;
    for (const sm of intent.summons) bpTableSummon(room, e, sm, now);
    for (const ln of intent.launches) bpTableLaunch(room, e, ln, now);
    if (intent.attack) {
      const atk = intent.attack;
      const victim = standing.filter(u => distPx(e.pos, u.pos) <= columnPx(atk.reach))
        .sort((a, b) => distPx(e.pos, a.pos) - distPx(e.pos, b.pos))[0];
      if (victim && blueprintActionReady(`table:${room.id}:${e.id}:${atk.nodeId}`, now, Math.max(atk.cooldownSec, 1))) {
        let wound = Math.max(1, Math.ceil(e.power * atk.mult));
        if (victim.shield > 0) { const absorbed = Math.min(victim.shield, wound); victim.shield -= absorbed; wound -= absorbed; }
        victim.hp -= wound;
        witnessStrike(room, { at: now, from: roundPos(e.pos), to: roundPos(victim.pos),
          element: "dark", side: "dark", hit: true, killed: victim.hp <= 0,
          fx: { style: "cluster", trail: 3, burst: intent.attack.fxBurst } });
        if (victim.hp <= 0) { noteDissipation(room, victim); removeUnit(room, victim);
          tell(room, `${victim.card.name} dissipates to its Tender's roster.`); }
      }
    }
    if (event === "hurt") {
      if (intent.mendPerSec > 0) e.hp = Math.min(e.maxHp, e.hp + intent.mendPerSec);
      if (intent.action) { e.bpMoveAction = intent.action; e.bpMovePace = intent.paceMult; e.bpMoveUntil = now + 3000; }
    }
    e.bpHpSeen = e.hp;
  } finally { blueprintEventLeave(key); }
}

/** WORLD-EVENT GRAPHS at the Table (Nigel, 2026-12-22):
 *  the same world graph, its road running at the place
 *  the happening happened — Summon/Launch/Attack aim
 *  from that place through the standing machinery. */
let tableWorldSeq = 0;
function recordTableWorldEvent(room: Room, kind: string, tile: { id: string; q: number; r: number }, burst?: number, colour?: string): void {
  room.worldEvents ??= [];
  room.worldEvents.push({ id: ++tableWorldSeq, kind, tileId: tile.id, q: tile.q, r: tile.r, at: Date.now(), burst, colour });
  room.worldEvents = room.worldEvents.filter(x => x.at >= Date.now() - 120000).slice(-256);
}
function fireTableWorldEvent(room: Room, kind: WorldEventKind, tile: { id: string; q: number; r: number }): void {
  recordTableWorldEvent(room, kind, tile);
  const intent = worldIntentFor(kind);
  if (!intent) return;
  const key = `world:table:${room.id}:${kind}`;
  if (!blueprintEventEnter(key)) return;
  try {
    const now = Date.now();
    for (const b of intent.bursts) recordTableWorldEvent(room, "burst", tile, b.count, b.colour);
    const centre = tileCenter(tile.id) ?? { x: 0, y: 0 };
    const anchor = { id: -1, hex: tile.id, kind: "walker", label: "The world", art: null, power: 2,
      hp: 1, maxHp: 1, pinnedUntil: 0, pos: { ...centre }, target: null, lastTile: tile.id,
      homePos: { ...centre }, armor: 0, lvl: 1, speedGauge: 0 } as unknown as EnemyUnit;
    for (const sm of intent.summons) bpTableSummon(room, anchor, sm, now);
    for (const ln of intent.launches) bpTableLaunch(room, anchor, ln, now);
    if (intent.attack) {
      const atk = intent.attack;
      const victim = standingUnits(room).filter(u => distPx(centre, u.pos) <= columnPx(atk.reach))
        .sort((a, b) => distPx(centre, a.pos) - distPx(centre, b.pos))[0];
      if (victim && blueprintActionReady(`world:table:${room.id}:${atk.nodeId}`, now, Math.max(atk.cooldownSec, 1))) {
        let harm = Math.max(1, Math.ceil(2 * atk.mult));
        if (victim.shield > 0) { const absorbed = Math.min(victim.shield, harm); victim.shield -= absorbed; harm -= absorbed; }
        victim.hp -= harm;
        witnessStrike(room, { at: now, from: roundPos(centre), to: roundPos(victim.pos),
          element: "dark", side: "dark", hit: true, killed: victim.hp <= 0,
          fx: { style: "cluster", trail: 3, burst: atk.fxBurst } });
        if (victim.hp <= 0) { noteDissipation(room, victim); removeUnit(room, victim);
          tell(room, `${victim.card.name} dissipates to its Tender's roster.`); }
      }
    }
  } finally { blueprintEventLeave(key); }
}
/** A blow landed on this dark: fire its hurt road now,
 *  unless the blow felled it (the death road speaks). */
function bpTableHurt(room: Room, e: EnemyUnit, now: number = Date.now()): void {
  if (e.hp > 0 && room.dark.has(e.id)) bpTableEventRoad(room, e, "hurt", now);
  e.bpHpSeen = e.hp;
}

/** THE INTEGRATOR: advance every position by the time since the
 *  last integration, steer the dark (in battle), then derive
 *  every entity's hex from its position. Enemies crossing into
 *  a new tile spring its runes. */
function integrate(room: Room, now: number): void {
  const dt = Math.min(1, Math.max(0, (now - (room.integrateAt ?? now)) / 1000));
  room.integrateAt = now;
  for (const p of room.players.values()) {
    if (p.watcher || p.storytender || !p.pos) continue;
    if (p.target) stepToward(p as { pos: Pt; target: Pt | null }, TENDER_GLIDE_PX * (quicknessSpeedFor(p.classKey) / 165) * (p.hex && room.map.get(p.hex)?.cursed ? 0.5 : 1), dt);
  }
  for (const u of room.field.values()) {
    if (u.target) stepToward(u, (u.speedPx ?? 110) * (u.hex && room.map.get(u.hex)?.cursed ? 0.5 : 1), dt);
  }
  if (room.battle.active) {
    // BLUEPRINT LAUNCH arrivals land here, shield first.
    if (room.bpShots?.length) {
      const due = room.bpShots.filter(x => x.at <= now);
      room.bpShots = room.bpShots.filter(x => x.at > now);
      for (const shot of due) {
        const victim = room.field.get(shot.unitKey);
        if (!victim || victim.hp <= 0) continue;
        let wound = shot.projectile === "web" ? Math.max(1, Math.ceil(shot.harm / 2)) : shot.harm;
        if (victim.shield > 0) { const absorbed = Math.min(victim.shield, wound); victim.shield -= absorbed; wound -= absorbed; }
        victim.hp -= wound;
        if (victim.hp > 0 && shot.projectile === "web") victim.pinnedUntil = Math.max(victim.pinnedUntil ?? 0, now + 2000);
        if (victim.hp > 0 && shot.projectile === "stone") {
          const len = Math.hypot(victim.pos.x - shot.from.x, victim.pos.y - shot.from.y) || 1;
          victim.pos = { x: victim.pos.x + ((victim.pos.x - shot.from.x) / len) * 34,
            y: victim.pos.y + ((victim.pos.y - shot.from.y) / len) * 34 };
          victim.target = null;
        }
        if (victim.hp > 0 && shot.projectile === "fire") {
          room.bpShots.push({ at: now + 2000, unitKey: shot.unitKey,
            harm: Math.max(1, Math.ceil(shot.harm / 2)), projectile: "burn", from: shot.from });
        }
        if (victim.hp <= 0) { noteDissipation(room, victim); removeUnit(room, victim);
          tell(room, `${victim.card.name} dissipates to its Tender's roster.`); }
      }
    }
    const standing = standingUnits(room);
    // PURIFY — THE DEFENCE (the Purify correction,
    // 2026-11-16): the standing purifiers of each tile
    // under purify, read once for this pass — a marked
    // defender walks on its tile's purifier, as the
    // homeland's defenders walk on theirs.
    const purifiersByTile = new Map<string, FieldUnit[]>();
    for (const o of room.purifies ?? []) {
      const u = room.field.get(o.unitKey);
      if (u && standing.includes(u)) {
        const arr = purifiersByTile.get(o.tileId) ?? [];
        arr.push(u);
        purifiersByTile.set(o.tileId, arr);
      }
    }
    const seedCenter = tileCenter(SEED_TILE)!;
    // THE LIGHTING SYSTEM (2026-10-26): the room's light,
    // reckoned once for this pass — the burn below falls on
    // what stands in FIGHTING light, and the walk below
    // never steps onto it.
    const lightMap = tableLightMap(room);
    // PURIFIED WATER (Nigel, 2026-12-24): the hosted
    // land's purified standing water, refreshed once a
    // second — the tick in the dark's walk below bites
    // cursed beings standing in it, as at home.
    if (room.hosted && now - (room.purifiedWaterAt ?? 0) >= 1000) {
      room.purifiedWaterAt = now;
      room.purifiedWaterCells = new Map(waterView(room.hosted.ownerKey).cells
        .filter(c => c.purified && c.level > 0.01)
        .map(c => [`${c.i},${c.j}`, { i: c.i, j: c.j }]));
    }
    for (const e of room.dark.values()) {
      const hereHex = nearestTileId(e.pos, boardOf(room));
      // BLUEPRINTS: the same graph that steers this kind on
      // the homeland steers it here. Mend rides every beat
      // (pin and wall halt feet, not mending, as at home);
      // movement is decided below, past those halts.
      if (!e.homePos) e.homePos = { ...e.pos };
      if (e.bpGhost && e.bpExpiresAt && now >= e.bpExpiresAt) { room.dark.delete(e.id); continue; }
      // Hurt roads for blows through doors without their
      // own hook (thorn, light burn, spells): hp fell
      // since last reckoning — the road runs this beat.
      if (e.bpHpSeen != null && e.hp < e.bpHpSeen && e.hp > 0) bpTableHurt(room, e, now);
      e.bpHpSeen = e.hp;
      let bpIntent = tableBehaviourIntent(room, e, standing);
      if (e.bpMoveAction && now <= (e.bpMoveUntil ?? 0)) {
        if (!bpIntent) bpIntent = { action: e.bpMoveAction as any, paceMult: e.bpMovePace ?? 1, powerMult: 1,
          mendPerSec: 0, attack: null, summons: [], launches: [] };
        else { bpIntent.action = e.bpMoveAction as any; bpIntent.paceMult *= e.bpMovePace ?? 1; }
      }
      if (bpIntent && bpIntent.mendPerSec > 0) e.hp = Math.min(e.maxHp, e.hp + bpIntent.mendPerSec * dt);
      // SUMMON / LAUNCH action nodes — same graph, same
      // values as the homeland (one-map law).
      if (bpIntent) {
        for (const sm of bpIntent.summons) bpTableSummon(room, e, sm, now);
        for (const ln of bpIntent.launches) bpTableLaunch(room, e, ln, now);
      }
      // DEFENCE WORKS (the battle port — Twelve #1):
      // bramble ground hinders the walk. While any living
      // node or mote of a standing bramble stands within
      // 0.6 of a hex of the dark, its pace halves (the step
      // below) and the thorns accrue — one harm per 2.8 s
      // spent underfoot, as the homeland's walk reckons it.
      // A thorn felling rides the one door with the work's
      // owner as the felling seat and no striking Awokin —
      // the homeland's thorn harm names no killer either;
      // the fell ledger alone divides.
      let onBramble: Working | null = null;
      for (const w of room.workings) {
        if (w.engine !== "bramble" || !w.nodes) continue;
        if (w.nodes.some(n => n.hp > 0 && distPx(e.pos, n) <= 0.6 * 69)) { onBramble = w; break; }
      }
      if (onBramble) {
        e.thornAcc = (e.thornAcc ?? 0) + dt;
        while ((e.thornAcc ?? 0) >= 2.8 && e.hp > 0) {
          e.thornAcc! -= 2.8;
          e.hp -= 1;
        }
        if (e.hp <= 0) { fellDark(room, e, seatByKey(room, onBramble.ownerKey) ?? null); continue; }
      }
      // THE BURN (the Lighting System, 2026-10-26): a dark
      // standing on FIGHTING-lit ground takes 1d10 per
      // settled second — accrued here beside the bramble's
      // thorn, on this same reckoning's clock — through the
      // engine's one damage road (its hp, as every harm to
      // the dark lands; the shield pool is the Awoken's own
      // law, shieldPoolFor, and the dark carry none), and a
      // fell rides the one door with NO killer named: the
      // light itself made it — a land-defence fell, as the
      // homeland's light-fells settle. FAINT never burns.
      if ((lightMap.get(hereHex) ?? LIGHT_DARK) === LIGHT_FIGHTING) {
        e.lightAcc = (e.lightAcc ?? 0) + dt;
        while ((e.lightAcc ?? 0) >= LIGHT_BURN_TICK_S && e.hp > 0) {
          e.lightAcc! -= LIGHT_BURN_TICK_S;
          e.hp -= 1 + Math.floor(Math.random() * LIGHT_BURN_DIE);
        }
        if (e.hp <= 0) { fellDark(room, e, null); continue; }
      }
      // PURIFIED WATER BITES (Nigel, 2026-12-24): a cursed
      // being standing in the hosted land's purified water
      // takes the homeland's tick (Keeper 1 HP/s accrued by
      // settled time); flying kinds are above it, not in
      // it. The fell rides fellDark with no killer named.
      if (room.hosted && room.purifiedWaterCells?.size && e.kind !== "moth" && e.kind !== "dougie") {
        const at = axialOfPoint(e.pos);
        const col = axialRound(at.q * COLUMNS_PER_TERRITORY, at.r * COLUMNS_PER_TERRITORY);
        const cell = room.purifiedWaterCells.get(`${col.q},${col.r}`);
        if (cell) {
          const dmg = dt * PURIFIED_WATER_DAMAGE_PER_SEC;
          e.hp -= dmg;
          e.purifiedWaterAcc = (e.purifiedWaterAcc ?? 0) + dmg;
          if (e.purifiedWaterAcc >= 1 || e.hp <= 0) {
            recordPurifiedWaterHit(room.hosted.ownerKey, { at: now, wandererId: e.id, kind: e.kind,
              i: cell.i, j: cell.j, q: at.q, r: at.r,
              dmg: Math.round(e.purifiedWaterAcc * 100) / 100, felled: e.hp <= 0 });
            e.purifiedWaterAcc = 0;
          }
          if (e.hp <= 0) { fellDark(room, e, null); continue; }
        }
      }
      // THE PIN HOLDS THE FEET TOO (audit of 2026-10-20): a
      // dark the Lattice has bound "stands pinned" — the
      // book's own words — but the glide below never asked
      // after the pin, so a bound dark went on walking to
      // the seed while only its strike was held. A pinned
      // dark does not step.
      if ((e.pinnedUntil ?? 0) > now) { e.target = null; continue; }
      // BULWARK (Recovery R12): the line HALTS the dark as
      // the homeland's line does — a dark come up against a
      // standing shield (within half a hex of one) goes no
      // farther this beat; the strike pass below is where
      // it hits the shield and is shoved back. (The Table's
      // older wards never blocked movement — the passive
      // walls' note stands for them; Bulwark's ruling is
      // its own: a line of shields, in the Rock Wall's
      // working fashion, and the Rock Wall blocks.)
      if (nearestStandingWall(room, e.pos, 46)) { e.target = null; continue; }
      // DEFENCE WORKS (the battle port): a rockwall bars
      // the step as the homeland's wall bars it — a dark
      // within 0.55 of a hex of a living stone goes no
      // farther this beat; the strike pass below is where
      // it hacks the stone down, one harm at a time.
      if (room.workings.some(w => w.engine === "rockwall" && !!w.nodes && w.nodes.some(n => n.hp > 0 && distPx(e.pos, n) <= 0.55 * 69))) { e.target = null; continue; }
      // STEERING: the nearest standing light, if it can be clawed
      // or is nearer than the seed; otherwise the seed itself —
      // but at the gate (ring 1) it halts and assaults.
      let light: FieldUnit | null = null;
      let lightD = Infinity;
      for (const u of standing) {
        const d = distPx(e.pos, u.pos);
        if (d < lightD) { lightD = d; light = u; }
      }
      // A defender born of a purify walks on that tile's
      // purifier — the nearest Awokin purifying its tile —
      // in place of the generic nearest light above.
      if (e.defendTileId) {
        const ps = purifiersByTile.get(e.defendTileId);
        if (ps?.length) {
          let best: FieldUnit | null = null;
          let bestD = Infinity;
          for (const u of ps) { const d = distPx(e.pos, u.pos); if (d < bestD) { bestD = d; best = u; } }
          if (best) { light = best; lightD = bestD; }
        }
      }
      if (bpIntent) {
        // The graph decides the road, node for node as the
        // homeland settle reads it: first movement node
        // wins; hold — or no movement node — stands.
        if (bpIntent.action === "chase" && light) {
          e.target = lightD <= 69 ? null : { ...light.pos }; // claw halt, as standing law
        } else if (bpIntent.action === "flee" && light) {
          const len = Math.hypot(e.pos.x - light.pos.x, e.pos.y - light.pos.y) || 1;
          e.target = { x: e.pos.x + ((e.pos.x - light.pos.x) / len) * 6 * HEX_PX, y: e.pos.y + ((e.pos.y - light.pos.y) / len) * 6 * HEX_PX };
        } else if (bpIntent.action === "go_home") {
          e.target = distPx(e.pos, e.homePos!) <= 2 ? null : { ...e.homePos! };
        } else if (bpIntent.action === "wander") {
          const here = room.map.get(hereHex);
          if (!here?.cursed) {
            e.bpWander = null;
            e.target = distPx(e.pos, e.homePos!) <= 2 ? null : { ...e.homePos! };
          } else {
            if (!e.bpWander || distPx(e.pos, e.bpWander) <= 2) {
              const nbrs = neighborsOf(hereHex, boardOf(room)).filter(h => room.map.get(h)?.cursed);
              e.bpWander = nbrs.length ? { ...tileCenter(nbrs[Math.floor(Math.random() * nbrs.length)])! } : null;
            }
            e.target = e.bpWander ? { ...e.bpWander } : null;
          }
        } else {
          e.target = null; // hold, flee/chase with no light standing, or no movement node: it stands
        }
        if (bpIntent.action !== "wander") e.bpWander = null;
      } else if (light && lightD <= 69) {
        e.target = null; // clawHalt: in reach — it fights where it stands
      } else if (light && lightD < distPx(e.pos, seedCenter)) {
        e.target = { ...light.pos };
      } else if (distPx(e.pos, seedCenter) <= 69) {
        // THE GATE HALT: within claw reach of the seed's heart
        // it stops and claws. The halt is measured in px from
        // the seed's center, NOT at the derived ring's edge —
        // a dark that stopped at the ring-1 cell's outer edge
        // stood ~96px out, beyond a root light's answer and
        // clawing nothing, and a dealt wave could hang
        // unresolved forever (probe41's stalemate).
        e.target = null;
      } else {
        e.target = { ...seedCenter };
      }
      if (e.target) {
        const fromPos = { ...e.pos };
        stepToward(e, (69 / (DARK_GAIT[e.kind] ?? 2.8)) * (onBramble ? 0.5 : 1) * (bpIntent?.paceMult ?? 1), dt);
        // FIGHTING light bars the step (the Lighting
        // System, 2026-10-26): the dark never walks onto
        // ground held bright — it halts at the light's
        // edge, as it halts at a rockwall's line, and its
        // hex does not change, so no written ground springs
        // falsely under it. The step's DESTINATION is what
        // is judged: a dark the light rose under may still
        // walk out of it — and burns while it stands there.
        const destHex = nearestTileId(e.pos, boardOf(room));
        if (destHex !== hereHex && (lightMap.get(destHex) ?? LIGHT_DARK) === LIGHT_FIGHTING) {
          e.pos = fromPos;
          e.target = null;
        }
      }
    }
  }
  // THE SEED AS A PILLAR (Nigel, 2026-10-26 — beacons as
  // pillars, on this ground too): once the room's seed has
  // GROWN (Sapling and beyond), its base is a pillar's
  // footprint — no body ends this reckoning standing inside
  // it; each is set out to its rim, beside the trunk. The
  // radii are PENCILS from the drawn faces the client seats
  // (client/src/Table.tsx: the Sapling drawn 24 px wide, the
  // Beacon 41): sapling 12 px, beacon and bastion 20 px. A
  // Starseed (level 1) lies on the ground and pillars
  // nothing — feeding it still means standing on its hex,
  // and the rim of a grown seed still stands ON that hex
  // (the hex spans 40 px), so the feeding road is unbroken.
  // The dark is untouched in practice: its claw halt at the
  // seed is 69 px, far outside the rim.
  // DELIBERATELY SEPARATE FROM THE HOMELAND RADII (FLOP fix,
  // 2026-10-26): these rims live in the Table's own pixel
  // units, measured off the Table's own drawn faces — they
  // are NOT the homeland registry's Sapling/Beacon radii
  // (server/src/actions.ts, axial units) times any scale, and
  // retuning the homeland radii does not move them. The two
  // grounds draw their seeds at different sizes; each ground's
  // rim follows its own drawing.
  if (room.seedGrowth.level >= 2) {
    const c = tileCenter(SEED_TILE);
    if (c) {
      const rim = room.seedGrowth.level >= 3 ? 20 : 12;
      const pushOut = (e: { pos: Pt | null }) => {
        if (!e.pos) return;
        const d = distPx(e.pos, c);
        if (d >= rim) return;
        if (d < 0.001) { e.pos = { x: c.x + rim, y: c.y }; return; }
        e.pos = { x: c.x + (e.pos.x - c.x) / d * rim, y: c.y + (e.pos.y - c.y) / d * rim };
      };
      for (const p of room.players.values()) pushOut(p as { pos: Pt | null });
      for (const u of room.field.values()) pushOut(u);
      for (const e of room.dark.values()) pushOut(e);
    }
  }
  for (const p of room.players.values()) {
    if (p.pos) p.hex = nearestTileId(p.pos, boardOf(room));
  }
  for (const u of room.field.values()) u.hex = nearestTileId(u.pos, boardOf(room));
  for (const e of room.dark.values()) {
    const hex = nearestTileId(e.pos, boardOf(room));
    e.hex = hex;
    if (hex !== e.lastTile) { e.lastTile = hex; springHex(room, hex, new Set()); }
  }
}
/** A seated Tender stands somewhere: their landing tile first,
 *  any purified ground for a fallback. Called once a landing is
 *  assigned (and reset when a seat answers a call elsewhere). */
function ensureTenderHex(room: Room, player: Player): void {
  if (player.watcher || player.storytender || player.hex) return;
  const landing = [...room.map.values()].find(t => t.landingFor === player.key);
  if (landing) { player.hex = landing.id; player.pos = { ...tileCenter(landing.id)! }; player.target = null; return; }
  const any = [...room.map.values()].find(t => !t.cursed && t.id !== SEED_TILE);
  if (any) { player.hex = any.id; player.pos = { ...tileCenter(any.id)! }; player.target = null; }
}
/** The formation ground around a Tender: their own tile and
 *  its ring, the seed never among them — ordered so the
 *  company builds up BEHIND the Tender (nearest the ground
 *  they came from first), emptier tiles before fuller. */
function followSlots(room: Room, tender: Player, originId: string | null): string[] {
  if (!tender.hex) return [];
  const cands = [tender.hex, ...neighborsOf(tender.hex, boardOf(room))]
    .filter((id, i, arr) => id !== SEED_TILE && boardOf(room).byId.has(id) && arr.indexOf(id) === i);
  cands.sort((a, b) => {
    const da = originId ? axialDist(a, originId) : 0;
    const db = originId ? axialDist(b, originId) : 0;
    if (da !== db) return da - db;
    return unitsAt(room, a).length - unitsAt(room, b).length;
  });
  return cands;
}
/** Positions settle before any state is read: integrate first,
 *  then the muster — a standing Tender's following Awokin that
 *  are not already at their side glide to a formation slot.
 *  A follower already within a tile rests: no shuffling. */
function settleTenders(room: Room, now = Date.now()): void {
  integrate(room, now);
  for (const p of room.players.values()) {
    if (p.watcher || p.storytender || !p.pos || p.target) continue;
    if (!p.hex) continue;
    const slots = followSlots(room, p, null);
    if (!slots.length) continue;
    for (const u of room.field.values()) {
      if (u.ownerKey !== p.key || !u.follow || u.target || !unitStanding(room, u)) continue;
      if (axialDist(u.hex, p.hex) <= 1) continue;
      const slot = slots.find(id => id !== u.hex && unitsAt(room, id).length < STACK_CAP);
      if (!slot) break;
      u.target = { ...tileCenter(slot)! };
      u.speedPx = 110;
    }
  }
  ensureDrift(room);
}
function stopDrift(room: Room): void {
  if (room.driftTimer) { clearInterval(room.driftTimer); room.driftTimer = null; }
}
/** THE DRIFT: while anything glides at a quiet table (no battle
 *  timer running), a light 250ms pulse keeps the room's state
 *  flowing so the movement is seen. It stops itself when every
 *  target is spent and no battle runs. */
function ensureDrift(room: Room): void {
  const anyMovers = () =>
    [...room.players.values()].some(p => !!p.target)
    || [...room.field.values()].some(u => !!u.target)
    || [...room.dark.values()].some(e => !!e.target);
  if (!anyMovers() || room.driftTimer || room.battle.timer) return;
  room.driftTimer = setInterval(() => {
    if (!rooms.get(room.id)) { stopDrift(room); return; }
    sendState(room);
    if (!anyMovers() && !room.battle.active) stopDrift(room);
  }, 250);
  room.driftTimer.unref?.();
}
/** The dark registry is keyed by id (see EnemyUnit.id); the
 *  tile lookups scan, as springHex always has. */
let darkSeq = 0;
function nextDarkId(): string { return `dk${++darkSeq}`; }
function darkAt(room: Room, hex: string): EnemyUnit | undefined {
  return [...room.dark.values()].find(e => e.hex === hex);
}
function darkOn(room: Room, hex: string): boolean {
  return [...room.dark.values()].some(e => e.hex === hex);
}

// ════════════════════════════════════════════════════════════
// HOSTED LAND (Nigel, ruled 2026-10-24; Twelve #2) — a host's
// land lives at their Table: guests come to the host's land
// and change it FOR REAL, BOTH WAYS — what a guest's company
// wins, purifies, feeds or loses there counts on the host's
// land exactly as the host's own play would. There is no
// guest sandbox copy and no way back. The record rides
// ui_config (the campaign furniture's own shelf), keyed by
// the host's owner key:
//
//   table.hosted.<ownerKey> → { v, hostName, privacy,
//   passwordHash, tiles, seedGrowth, updatedAt }
//
// The land is the instance shape (radius 6, 127 tiles): the
// homeland's own territory is an unbounded frontier and is
// NOT re-rendered — player worlds live on the Table beside
// the instanced world (the lighthouse ruling, 2026-10-24
// 17:19), dealt fresh the first time a land is opened.
// ════════════════════════════════════════════════════════════

interface HostedLandRecord {
  v: 1;
  hostName: string;
  privacy: "public" | "password";
  passwordHash: string | null;
  tiles: { id: string; cursed: boolean; element: string | null; points: Record<string, number>; attuneAcc: Record<string, number>; curseHp: number; curseMaxHp: number; landingFor: string | null }[];
  seedGrowth: { level: number; fedEnergy: number };
  updatedAt: number;
}

function hostedLandKey(ownerKey: string): string { return `table.hosted.${ownerKey}`; }

function loadHostedLand(ownerKey: string): HostedLandRecord | null {
  try {
    const row = db.select().from(schema.uiConfig).where(eq(schema.uiConfig.key, hostedLandKey(ownerKey))).get();
    if (!row?.value) return null;
    const rec = JSON.parse(row.value) as HostedLandRecord;
    if (!rec || rec.v !== 1 || !Array.isArray(rec.tiles)) return null;
    return rec;
  } catch { return null; }
}

function storeHostedLand(ownerKey: string, rec: HostedLandRecord): void {
  rec.updatedAt = Date.now();
  const value = JSON.stringify(rec);
  db.insert(schema.uiConfig).values({ key: hostedLandKey(ownerKey), value })
    .onConflictDoUpdate({ target: schema.uiConfig.key, set: { value } }).run();
}

/** Deal a brand-new land record for a Tender opening their
 *  land for the first time — the instance shape, fresh. */
function dealHostedLand(ownerKey: string, hostName: string): HostedLandRecord {
  const map = freshInstanceMap(false);
  const rec: HostedLandRecord = {
    v: 1, hostName, privacy: "public", passwordHash: null,
    tiles: [...map.values()].map(t => ({
      id: t.id, cursed: t.cursed, element: t.element, points: { ...t.points },
      attuneAcc: { ...(t.attuneAcc ?? {}) }, curseHp: t.curseHp, curseMaxHp: t.curseMaxHp, landingFor: null,
    })),
    seedGrowth: { level: 1, fedEnergy: 0 }, updatedAt: Date.now(),
  };
  storeHostedLand(ownerKey, rec);
  return rec;
}

/** Write the room's standing land state through to its
 *  record — the write-through law of hosted land: called at
 *  the choke points where land changes (a tile purified, a
 *  curse thinned, a point laid, a landing claimed), by the
 *  room's pulse for the roads that wear the land on a clock,
 *  and at every door act. Unhosted rooms pay nothing. */
export function saveHostedLand(room: Room): void {
  if (!room.hosted) return;
  // THE HOMELAND PORT writes to the homeland's own tables —
  // never into the ui_config table-land record.
  if (room.hosted.source === "homeland") { saveHomelandPort(room); return; }
  const rec: HostedLandRecord = {
    v: 1,
    hostName: room.hosted.hostName,
    privacy: room.hosted.privacy,
    passwordHash: room.hosted.passwordHash,
    tiles: [...room.map.values()].map(t => ({
      id: t.id, cursed: t.cursed, element: t.element, points: { ...t.points },
      attuneAcc: { ...(t.attuneAcc ?? {}) }, curseHp: t.curseHp, curseMaxHp: t.curseMaxHp, landingFor: t.landingFor ?? null,
    })),
    seedGrowth: { level: room.seedGrowth.level, fedEnergy: room.seedGrowth.fedEnergy },
    updatedAt: Date.now(),
  };
  storeHostedLand(room.hosted.ownerKey, rec);
  room.landDirty = false;
}

// ════════════════════════════════════════════════════════════
// THE HOMELAND PORT (Nigel, commissioned 2026-10-25 — the
// beacon button beside "The Table" on the main page, and its
// two choices): a casual room can stand on the host's
// ORIGINAL HOMELAND — her territory_tiles around the first
// seed, the seed's own growth read from star_seeds — with
// every land and seed change written back into those
// tables. This supersedes, for this door only, the
// 2026-10-24 note above that the homeland is not
// re-rendered: the table-land record remains the OTHER
// choice (hunt a new starseed), untouched.
//
// THE BOARD, AND NO RIM LIMIT (Nigel, ruled 2026-10-25
// 18:23: "if necessary the table board grows to fit the
// heartland"; and 19:14: "remove the limit holes can just
// be filled"): the board is a disc centred on the seed
// whose radius is the largest ring the homeland occupies —
// the standard radius-6 disc of 127 tiles when the homeland
// fits inside it, a wider disc when it does not, so every
// homeland tile stands on the board and none is left at
// home. There is NO rim limit: no completeness is demanded
// of any ring, at any radius. A record that stands short —
// holes inside its own extent, coordinates within the
// dealt disc where no ground-plane row stands — is not
// refused: the loader FILLS the holes, minting fresh
// cursed tiles into territory_tiles in the frontier's own
// birth shape, so the fill stands at home too and the
// dealt board stands complete. (An earlier reading demanded
// the ring-6 window stand whole and refused a short record
// in words; Nigel struck the limit by the words above, and
// that refusal is gone.)
//
// ATTUNEMENT, HONESTLY: the two grounds keep different
// books. The homeland holds ONE bank per tile (attune_points
// pressing as attune_element, resolved in 10-point stages,
// plus its tray stacks); the Table holds a per-element
// points ledger. The port projects the bank onto the board
// as the pressing element's pile, and writes a changed
// ledger back as the largest pile that is not the standing
// element — the same "points resting" reading in reverse.
// A tile purified or lost to the curse at the Table writes
// the homeland's own purified/fallen shapes (bank and
// trays bared, as the homeland's own falls write them).
// Landing claims are a room's seating, not the land's, and
// are never written home. Buildings, field standings and
// the homeland's other furniture are not the port's cargo:
// the room fights over the ground itself.
//
// THE LIVE FRONT: no lock keeps the homeland's own lazy
// settlement out while a port stands open, so the write-
// back is defensive — per tile it writes only what the
// room changed against the snapshot the port opened with,
// and only if the homeland row still stands AS that
// snapshot on the shared fields (cursed, element, curse
// HP). A row the homeland moved mid-sitting is marked
// superseded and the room writes nothing to it again. The
// seed is written as a DELTA: the energy fed at this Table
// is added to the seed row as it stands at save time, and
// its level only ever rises — two fronts can never unfeed
// or unraise it.
// ════════════════════════════════════════════════════════════

type HomelandTileBase = { cursed: boolean; element: string | null; curseHp: number | null; curseMaxHp: number | null; points: Record<string, number> };

function homelandDoorKey(ownerKey: string): string { return `table.homelandDoor.${ownerKey}`; }

/** The homeland's door at the Table, kept apart from the
 *  table-land record's door: opening one ground never
 *  rewrites the other's word. Default: open to all. */
function loadHomelandDoor(ownerKey: string): { privacy: "public" | "password"; passwordHash: string | null } {
  try {
    const row = db.select().from(schema.uiConfig).where(eq(schema.uiConfig.key, homelandDoorKey(ownerKey))).get();
    if (!row?.value) return { privacy: "public", passwordHash: null };
    const d = JSON.parse(row.value) as { privacy?: string; passwordHash?: string | null };
    return { privacy: d.privacy === "password" ? "password" : "public", passwordHash: typeof d.passwordHash === "string" ? d.passwordHash : null };
  } catch { return { privacy: "public", passwordHash: null }; }
}

function storeHomelandDoor(ownerKey: string, door: { privacy: "public" | "password"; passwordHash: string | null }): void {
  const value = JSON.stringify(door);
  db.insert(schema.uiConfig).values({ key: homelandDoorKey(ownerKey), value })
    .onConflictDoUpdate({ target: schema.uiConfig.key, set: { value } }).run();
}

/** The door a seat is served in its own payload: the keeper
 *  of the land standing open is served THAT land's door
 *  (whichever ground it is); anyone else is served their own
 *  table-land door, the beacon popup's standing shape. */
function servedLandDoor(room: Room, expKey: string): { privacy: "public" | "password"; hasPassword: boolean } {
  if (room.hosted && room.hosted.ownerKey === expKey) {
    return { privacy: room.hosted.privacy, hasPassword: !!room.hosted.passwordHash };
  }
  return landDoorOf(expKey);
}

type HomelandPortLoad =
  | { ok: true; map: Map<string, MapTile>; seedGrowth: { level: number; fedEnergy: number }; seedId: number; tileIds: Map<string, number>; baseTiles: Map<string, HomelandTileBase>; outsideCount: number; totalTiles: number; radius: number; filledCount: number }
  | { ok: false; refusal: string };

/** Build the room's board onto a Tender's homeland from
 *  its own tables. The homeland seed is the FIRST seed (the
 *  first_seed_events row names it) — the seed the beacon
 *  gate itself is read from. The only refusals are a
 *  missing seed or a missing seed tile, spoken in words; a
 *  record standing short is filled, never refused (Nigel,
 *  2026-10-25: "remove the limit holes can just be
 *  filled"). */
function loadHomelandPort(ownerKey: string): HomelandPortLoad {
  const ev = sqlite.prepare("SELECT seed_id FROM first_seed_events WHERE owner_key = ?").get(ownerKey) as { seed_id: number } | undefined;
  const seed = (ev
    ? sqlite.prepare("SELECT id, tile_id, level, fed_energy FROM star_seeds WHERE id = ? AND owner_key = ?").get(ev.seed_id, ownerKey)
    : sqlite.prepare("SELECT id, tile_id, level, fed_energy FROM star_seeds WHERE owner_key = ? AND state IN ('fallen','held','first') ORDER BY id LIMIT 1").get(ownerKey)
  ) as { id: number; tile_id: number; level: number; fed_energy: number } | undefined;
  if (!seed) return { ok: false, refusal: "No first seed stands on your homeland to carry here — wake the Awokin, go to the cursed lands, and raise your first seed there." };
  const seedTile = sqlite.prepare("SELECT id, q, r FROM territory_tiles WHERE id = ? AND owner_key = ?").get(seed.tile_id, ownerKey) as { id: number; q: number; r: number } | undefined;
  if (!seedTile) return { ok: false, refusal: "Your first seed's ground is missing from your homeland's record — step onto your land at home first, and it will stand whole." };
  const rows = sqlite.prepare("SELECT id, q, r, element, cursed, curse_hp, curse_max_hp, attune_points, attune_element FROM territory_tiles WHERE owner_key = ? AND COALESCE(z, 0) = 0").all(ownerKey) as
    { id: number; q: number; r: number; element: string | null; cursed: number; curse_hp: number | null; curse_max_hp: number | null; attune_points: number | null; attune_element: string | null }[];
  // THE BOARD GROWS TO FIT THE HEARTLAND (Nigel, 2026-10-25:
  // "if necessary the table board grows to fit the
  // heartland"): the board this port deals is as wide as the
  // homeland itself — its radius is the largest ring the
  // homeland occupies around its first seed, never smaller
  // than the standard disc. Every homeland tile is dealt;
  // none is counted outside, none is cropped. A homeland
  // within ring 6 deals the standard board, exactly as it
  // dealt before this law.
  let maxRing = 0;
  for (const t of rows) {
    const dq = t.q - seedTile.q, dr = t.r - seedTile.r;
    const ring = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
    if (ring > maxRing) maxRing = ring;
  }
  const board = boardForRadius(Math.max(MAP_RADIUS, maxRing));
  // HOLES ARE FILLED (Nigel, 2026-10-25: "remove the limit
  // holes can just be filled"): every coordinate inside the
  // dealt disc where no ground-plane row stands is minted
  // into her homeland record NOW, in the frontier's own
  // birth shape — a fresh cursed tile, its element and
  // relief read off the frontier field (CURSED FRONTIER
  // RINGS, Nigel, 2026-12-15: one map, the same mountains
  // at home as here), its curse reckoned by the standing
  // ring law this loader already falls back to for rows
  // without stored HP. The fill is a homeland row like any
  // other: it persists at home, joins `rows` below, and
  // rides the same write-back as every tile she brought.
  // filledCount reports how many were minted, so the
  // opening can be proven whole.
  const present = new Set(rows.map(t => `${t.q},${t.r}`));
  const mintHole = sqlite.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, curse_hp, curse_max_hp, created_at, last_passive_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)");
  const frontierSeed = frontierSeedFor(ownerKey);
  let filledCount = 0;
  const nowMs = Date.now();
  for (let dq = -board.radius; dq <= board.radius; dq++) {
    for (let dr = -board.radius; dr <= board.radius; dr++) {
      const ring = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
      if (ring > board.radius) continue;
      const q = seedTile.q + dq, r = seedTile.r + dr;
      if (present.has(`${q},${r}`)) continue;
      const element = frontierElementAt(frontierSeed, q, r);
      const hp = curseHpForRing(ring);
      const id = Number(mintHole.run(ownerKey, q, r, element, hp, hp, nowMs, nowMs).lastInsertRowid);
      stampFrontierRelief(ownerKey, id, q, r);
      rows.push({ id, q, r, element, cursed: 1, curse_hp: hp, curse_max_hp: hp, attune_points: 0, attune_element: null });
      present.add(`${q},${r}`);
      filledCount++;
    }
  }
  const map = new Map<string, MapTile>();
  const tileIds = new Map<string, number>();
  const baseTiles = new Map<string, HomelandTileBase>();
  const outsideCount = 0;
  for (const t of rows) {
    const dq = t.q - seedTile.q, dr = t.r - seedTile.r;
    const ring = Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
    const id = `${dq},${dr}`;
    // The bank, projected: the pressing element's points
    // rest on the board as its pile.
    const points: Record<string, number> = {};
    if (t.attune_element && (t.attune_points ?? 0) > 0) points[t.attune_element] = Number(t.attune_points);
    const cursed = !!t.cursed;
    const curseHp = cursed ? (t.curse_hp ?? curseHpForRing(ring)) : 0;
    const curseMaxHp = cursed ? (t.curse_max_hp ?? curseHp) : 0;
    map.set(id, {
      id, q: dq, r: dr, cursed, element: t.element ?? "neutral",
      points: { ...points }, attuneAcc: {}, curseHp, curseMaxHp, landingFor: null,
    });
    tileIds.set(id, t.id);
    baseTiles.set(id, { cursed, element: t.element ?? "neutral", curseHp: cursed ? curseHp : null, curseMaxHp: cursed ? curseMaxHp : null, points: { ...points } });
  }
  // No completeness is demanded of any ring (Nigel,
  // 2026-10-25: "remove the limit holes can just be
  // filled"): the holes were minted above, the rim stands
  // exactly as it stands, and the board deals whole.
  return {
    ok: true, map, tileIds, baseTiles, outsideCount, totalTiles: rows.length, radius: board.radius, filledCount,
    seedId: seed.id,
    seedGrowth: { level: Math.max(1, seed.level || 1), fedEnergy: Math.max(0, seed.fed_energy || 0) },
  };
}

/** Write the room's standing homeland state back into the
 *  homeland's own tables — the port's choke point, riding
 *  the same saveHostedLand calls every land change already
 *  makes. Delta and guarded, per the header above. */
function saveHomelandPort(room: Room): void {
  const hp = room.homeland;
  if (!hp || !room.hosted) return;
  const ownerKey = room.hosted.ownerKey;
  const readTile = sqlite.prepare("SELECT cursed, element, curse_hp, curse_max_hp FROM territory_tiles WHERE id = ? AND owner_key = ?");
  const writeFell = sqlite.prepare("UPDATE territory_tiles SET cursed = ?, element = ?, curse_hp = ?, curse_max_hp = ?, attune_points = ?, attune_element = ?, sealed_trays = ?, grow_points = ?, top_points = ?, height = ? WHERE id = ? AND owner_key = ?");
  const writeSteady = sqlite.prepare("UPDATE territory_tiles SET cursed = ?, element = ?, curse_hp = ?, curse_max_hp = ? WHERE id = ? AND owner_key = ?");
  const writeSteadyBank = sqlite.prepare("UPDATE territory_tiles SET cursed = ?, element = ?, curse_hp = ?, curse_max_hp = ?, attune_points = ?, attune_element = ? WHERE id = ? AND owner_key = ?");
  for (const tile of room.map.values()) {
    const rowId = hp.tileIds.get(tile.id);
    const base = hp.baseTiles.get(tile.id);
    if (rowId === undefined || !base || hp.superseded.has(tile.id)) continue;
    const now = readTile.get(rowId, ownerKey) as { cursed: number; element: string | null; curse_hp: number | null; curse_max_hp: number | null } | undefined;
    if (!now) { hp.superseded.add(tile.id); continue; }
    // The homeland moved this tile under the sitting: the
    // room's older picture never overwrites it.
    if (!!now.cursed !== base.cursed
      || (now.element ?? "neutral") !== (base.element ?? "neutral")
      || (now.curse_hp ?? null) !== base.curseHp
      || (now.curse_max_hp ?? null) !== base.curseMaxHp) { hp.superseded.add(tile.id); continue; }
    const element = tile.element ?? base.element ?? "neutral";
    const curseHp = tile.cursed ? Math.max(0, Math.round(tile.curseHp || 0)) : null;
    const curseMaxHp = tile.cursed ? Math.max(curseHp ?? 0, Math.round(tile.curseMaxHp || 0)) : null;
    const pointsNow = tile.points ?? {};
    const pointsChanged = JSON.stringify(pointsNow) !== JSON.stringify(base.points);
    const coreChanged = tile.cursed !== base.cursed || element !== (base.element ?? "neutral")
      || (tile.cursed && (curseHp !== base.curseHp || curseMaxHp !== base.curseMaxHp));
    if (!coreChanged && !pointsChanged) continue;
    if (tile.cursed !== base.cursed) {
      // A fall or a turning writes the homeland's own shape
      // for it: the bank and the trays are bared either way;
      // a purified tile stands at height 1, a fallen at 0.
      writeFell.run(tile.cursed ? 1 : 0, element, curseHp, curseMaxHp, 0, null, 0, 0, null, tile.cursed ? 0 : 1, rowId, ownerKey);
    } else if (pointsChanged) {
      // The ledger, read back as a bank: the largest pile
      // that is not the standing element presses; no such
      // pile, no bank.
      let bankEl: string | null = null; let bankPts = 0;
      for (const [el, pts] of Object.entries(pointsNow)) {
        if (el !== element && pts > bankPts) { bankEl = el; bankPts = pts; }
      }
      writeSteadyBank.run(tile.cursed ? 1 : 0, element, curseHp, curseMaxHp, bankEl ? bankPts : 0, bankEl, rowId, ownerKey);
    } else {
      writeSteady.run(tile.cursed ? 1 : 0, element, curseHp, curseMaxHp, rowId, ownerKey);
    }
    hp.baseTiles.set(tile.id, {
      cursed: tile.cursed, element,
      curseHp: tile.cursed ? curseHp : null, curseMaxHp: tile.cursed ? curseMaxHp : null,
      points: { ...pointsNow },
    });
  }
  // The seed: what was fed at this Table is added to the
  // seed row as it stands now; its level only ever rises.
  const fedNow = Math.max(0, Math.round(room.seedGrowth.fedEnergy));
  const dFed = fedNow - hp.baseFed;
  if (dFed !== 0) {
    const row = sqlite.prepare("SELECT fed_energy, level FROM star_seeds WHERE id = ? AND owner_key = ?").get(hp.seedId, ownerKey) as { fed_energy: number; level: number } | undefined;
    if (row) {
      const newFed = Math.max(0, (row.fed_energy ?? 0) + dFed);
      const newLevel = Math.max(row.level ?? 1, room.seedGrowth.level, seedLevelForFed(newFed));
      sqlite.prepare("UPDATE star_seeds SET fed_energy = ?, level = ?, feed_anchor_at = ? WHERE id = ? AND owner_key = ?")
        .run(newFed, newLevel, Date.now(), hp.seedId, ownerKey);
    }
    hp.baseFed = fedNow;
    hp.baseLevel = room.seedGrowth.level;
  }
  room.landDirty = false;
}

/** Lay a land record back onto the room's board: the tiles
 *  and the seed, whole. */
function layHostedLand(room: Room, rec: HostedLandRecord): void {
  room.board = STANDARD_BOARD; // a table land is always dealt on the standard disc
  const map = new Map<string, MapTile>();
  for (const t of rec.tiles) {
    const base = TILE_BY_ID.get(t.id);
    if (!base) continue;
    map.set(t.id, {
      id: t.id, q: base.q, r: base.r, cursed: t.cursed, element: t.element,
      points: { ...t.points }, attuneAcc: { ...t.attuneAcc },
      curseHp: t.curseHp, curseMaxHp: t.curseMaxHp, landingFor: t.landingFor ?? null,
    });
  }
  room.map = map;
  room.seedGrowth = { level: rec.seedGrowth.level, fedEnergy: rec.seedGrowth.fedEnergy };
}

/** Dismiss a room's standing play whole — the field, the
 *  dark, the written light — when the ground itself swaps
 *  (a land opened or folded away). Seats, purses and the
 *  tale stay; only the ground's furniture goes. */
function clearRoomGround(room: Room): void {
  for (const u of [...room.field.values()]) removeUnit(room, u);
  room.dark.clear();
  room.workings = [];
  room.manifests = [];
  room.writtenEdges?.clear();
  room.prevWardEdges?.clear();
  room.pendingEchoes = [];
  room.rainFalls = [];
  room.bladeFlights = [];
  room.bladeCasts = [];
  room.dmgBy.clear();
}

/** Fold a room's standing hosted ground away, writing it
 *  through to its kept record first — the one fold body,
 *  shared by beaconClose and by beaconOpen's fold-and-open
 *  (the homeland door fix): saveHostedLand writes through
 *  for BOTH sources (tableland into its ui_config record,
 *  homeland via saveHomelandPort), so the kept record
 *  persists by construction before the room's ground is
 *  let go. Returns the folded host's name and which ground
 *  stood, for the caller's tale. Callers hold the guards. */
function foldHostedGround(room: Room): { hostName: string; wasHomeland: boolean } {
  saveHostedLand(room); // the land keeps every change, written through one last time
  const hostName = room.hosted?.hostName ?? "";
  const wasHomeland = room.hosted?.source === "homeland";
  killJoinCode(room); // the code dies with the open world
  room.hosted = null;
  room.homeland = undefined;
  room.beacon = undefined;
  room.landDirty = false;
  clearRoomGround(room);
  room.map = freshInstanceMap(false);
  room.board = STANDARD_BOARD;
  room.seedGrowth = { level: 1, fedEnergy: 0 };
  return { hostName, wasHomeland };
}

/** A Tender's own door, as their land's record keeps it —
 *  the beacon popup's starting shape. A Tender who has never
 *  opened a land holds the open door: public, no word. */
function landDoorOf(ownerKey: string): { privacy: "public" | "password"; hasPassword: boolean } {
  const rec = loadHostedLand(ownerKey);
  return { privacy: rec?.privacy ?? "public", hasPassword: !!rec?.passwordHash };
}

/** The door of a hosted land (Nigel, 2026-10-24 19:05):
 *  the table's privacy is the HOST'S SETTING — PUBLIC (anyone
 *  may sit; the seed of "massive community worlds") or
 *  PASSWORD, the word OUR layer checks when a guest sits,
 *  never Discord's. Reads a beacon door act's settings onto
 *  a privacy/hash pair; returns the room's spoken refusal
 *  when the act cannot be honored, else null. A public door
 *  strikes the word: open to all, no word stands. A password
 *  door with no new word spoken keeps the word it holds. */
function readDoorAct(msg: any, cur: { privacy: "public" | "password"; passwordHash: string | null }): string | null {
  const privacy = msg.privacy === "password" ? "password" : "public";
  if (privacy === "public") { cur.privacy = "public"; cur.passwordHash = null; return null; }
  const word = typeof msg.password === "string" ? msg.password : "";
  if (word) {
    if (word.length < 4 || word.length > 64) return "The land's word must be between four and sixty-four letters — speak another.";
    cur.privacy = "password"; cur.passwordHash = hashPassword(word); return null;
  }
  if (cur.passwordHash) { cur.privacy = "password"; return null; }
  return "A kept land needs a word guests can speak — set the word, and the door will keep it.";
}

/** THE LIGHTHOUSE AT THE TABLE (the whole homeland mechanism,
 *  Twelve #2): the hosted land's light is the host's ONE
 *  homeland lighthouse — the same tender_progress row, the
 *  same bank, the same Shadow hoard — so its upkeep is the
 *  homeland's own reckoning (LIGHTHOUSE_SHADOW_UPKEEP_PER_MINUTE,
 *  standing at zero — the dark matter cost removed until
 *  the rebalance, Nigel 2026-12-23) and its burn is reckoned only
 *  across the keeper's PRESENCE at this Table: the homeland
 *  settles its burn across presence gaps no longer than five
 *  minutes (PROTECTION_ONLINE_GAP_MS), and the Table keeps
 *  the same measure — while the keeper is away the burn
 *  waits, and a gap longer than five minutes burns nothing
 *  when they return. Bank spent, the light gutters out,
 *  as at home; an empty Shadow hoard never does. Unlike
 *  the homeland's settle,
 *  this one never touches wave intensity and never pushes
 *  standing dark back: the light's Table work is the bank,
 *  the timer and spawns held — one Tender's hand does not
 *  end a shared room's standing battle. Refreshes the room's
 *  served beacon face; returns true when that face changed. */
function refreshHostedBeacon(room: Room): boolean {
  if (!room.hosted) return false;
  const ownerKey = room.hosted.ownerKey;
  const hostPresent = [...room.players.values()].some(p => p.expKey === ownerKey);
  let row: { shadowMatter: number; protectionBankMs: number; lighthouseLit: number; lighthouseSettledAt: number | null } | undefined;
  try {
    row = sqlite.prepare("SELECT shadow_matter AS shadowMatter, protection_bank_ms AS protectionBankMs, lighthouse_lit AS lighthouseLit, lighthouse_settled_at AS lighthouseSettledAt FROM tender_progress WHERE owner_key = ?").get(ownerKey) as typeof row;
  } catch { row = undefined; }
  if (!row) {
    const face = { lit: false, standing: false, bankMs: 0, shadow: 0 };
    const changed = JSON.stringify(room.beacon ?? null) !== JSON.stringify(face);
    room.beacon = face;
    return changed;
  }
  let lit = !!row.lighthouseLit;
  let bankMs = Math.max(0, Math.round(row.protectionBankMs ?? 0));
  let shadow = row.shadowMatter ?? 0;
  if (lit && hostPresent) {
    const now = Date.now();
    const last = row.lighthouseSettledAt ?? now;
    const gapMs = Math.max(0, now - last);
    if (gapMs > 0) {
      if (gapMs <= PROTECTION_ONLINE_GAP_MS) {
        let burnMs = Math.min(gapMs, bankMs);
        if (LIGHTHOUSE_SHADOW_UPKEEP_PER_MINUTE > 0) {
          const fuelMs = (shadow / LIGHTHOUSE_SHADOW_UPKEEP_PER_MINUTE) * 60000;
          burnMs = Math.floor(Math.min(burnMs, fuelMs));
        }
        if (burnMs > 0) {
          bankMs -= burnMs;
          shadow = Math.max(0, shadow - Math.floor((burnMs / 60000) * LIGHTHOUSE_SHADOW_UPKEEP_PER_MINUTE));
        }
        if (bankMs <= 0) { lit = false; // bank dry: the light gutters out, as at home (no Shadow cost until the rebalance)
          const seedTile = room.map.get(SEED_TILE); if (seedTile) fireTableWorldEvent(room, "beacon_unlit", seedTile); }
      }
      // The reckoning rides the homeland's own columns — bank,
      // the lit word and its stamp — and nothing else.
      try {
        sqlite.prepare("UPDATE tender_progress SET shadow_matter = ?, protection_bank_ms = ?, lighthouse_lit = ?, lighthouse_settled_at = ? WHERE owner_key = ?")
          .run(shadow, bankMs, lit ? 1 : 0, now, ownerKey);
      } catch { /* the purse outlives a missed write */ }
    }
  }
  const face = { lit, standing: lit && hostPresent, bankMs, shadow };
  const changed = JSON.stringify(room.beacon ?? null) !== JSON.stringify(face);
  room.beacon = face;
  return changed;
}

/** The light STANDS over this room: lit, and its keeper
 *  present — the ground no dark may be dealt onto. */
function hostedLightStanding(room: Room): boolean {
  return !!(room.hosted && room.beacon?.standing);
}

/** One PURIFY ORDER standing in a room (the Purify
 *  correction, 2026-11-16): the cursed tile being drained,
 *  the purifying unit's field key, the ordering seat's
 *  key, and the settle anchor the drain is reckoned from.
 *  The homeland keeps the same order in its purifies
 *  table; this referee's rooms are memory, so the order
 *  stands on the room. */
interface TablePurifyOrder {
  tileId: string;
  unitKey: string;
  seatKey: string;
  settledAt: number;
}

/** PURIFY (Nigel, 2026-11-15, the homeland's law carried
 *  to this ground by the Purify correction, 2026-11-16):
 *  Purify replaced Attack whole. It is an ORDER, not a
 *  stance and not a blow: a sustained drain on a cursed
 *  tile at the homeland's own measures — one point of
 *  curse thickness per 600 settled seconds of the
 *  purifier standing in reach (adjacency, the tile itself
 *  included) while its Tender is present; the purifier
 *  never fights back; a purifying tile draws defenders
 *  in proportion to the thickness it still stands at
 *  (share = round(thickness / 4), at least one while the
 *  purify runs). The measures are the homeland's numbers,
 *  named once here as actions.ts names them there. */
const PURIFY_SECONDS_PER_HP = 600;
const PURIFY_DEFENDER_SHARE_DIVISOR = 4;
const PURIFY_DEFENDER_RANGE_HEXES = 15;
/** The presence grace the drain is judged by: the
 *  homeland's own five minutes (its
 *  PROTECTION_ONLINE_GAP_MS), read here on the ordering
 *  seat's standing in this room — seated now, or stepped
 *  away within the grace. (The room's longer held-seat
 *  grace, AWAY_GRACE_MS, is the seat-keeping law, a
 *  different measure for a different office.) */
const PURIFY_PRESENCE_GRACE_MS = 5 * 60 * 1000;

function purifyOrdersOf(room: Room): TablePurifyOrder[] {
  return room.purifies ?? (room.purifies = []);
}

/** Is the seat that gave this order present for the
 *  drain? Seated at this room now, or stepped away
 *  within the presence grace — the homeland's online-only
 *  law read on this referee's seats. */
function purifySeatPresent(room: Room, seatKey: string, now: number): boolean {
  for (const p of room.players.values()) if (p.key === seatKey) return true;
  const held = room.away.get(seatKey);
  return !!held && now - held.leftAt <= PURIFY_PRESENCE_GRACE_MS;
}

/** The drain held whole: on hosted land the host's
 *  lighthouse switch is the same light the homeland
 *  reads — while it burns, no ground is gained under it
 *  and the drain pauses, as the homeland's beaconHeld
 *  pauses it there. The instanced world carries no such
 *  switch, and no pause stands there. */
function purifyBeaconHeld(room: Room): boolean {
  return !!(room.hosted && room.beacon?.lit);
}

/** The units PURIFYING NOW in this room: a live order
 *  standing, its tile still cursed, the purifier itself
 *  standing within reach of the tile (adjacency, the
 *  tile itself included) and not on the move. These are
 *  the Awokin the battle's answer pass passes over whole
 *  — a purifying Awoken never strikes back, and never
 *  answers with thorns; the homeland computes the same
 *  set from its placements and orders. Keyed by field
 *  key (unitKeyOf). */
function purifyingUnitKeys(room: Room): Set<string> {
  const out = new Set<string>();
  for (const o of room.purifies ?? []) {
    const tile = room.map.get(o.tileId);
    if (!tile || !tile.cursed) continue;
    const unit = room.field.get(o.unitKey);
    if (!unit || !unitStanding(room, unit) || isMoving(unit)) continue;
    if (axialDist(unit.hex, o.tileId) > 1) continue;
    out.add(o.unitKey);
  }
  return out;
}

/** SETTLE THE PURIFY ORDERS (the homeland's settlePurify
 *  carried to this referee's pulse): every order is
 *  reckoned from its anchor, and the anchor walks at
 *  every reckoning so absent time banks nothing. An
 *  order whose tile has turned (by any road) or whose
 *  purifier has left the field ends where it stands —
 *  the drain stays on the tile. A purifier on the move
 *  under its order's own road, or standing out of reach,
 *  waits: nothing accrues. Presence and the held beacon
 *  pause the drain whole. What accrues wears the tile's
 *  curseHp down fractionally — this referee's tiles hold
 *  the fraction themselves, so progress persists across
 *  pauses and across purifiers, and several purifiers'
 *  rates add on the one tile. At nothing the tile turns
 *  outright through purifyTile, this referee's standing
 *  turn, in the purifier's dominant element (none → the
 *  standing default, root). When the last order on a
 *  tile ends, its defenders' marks clear — they stand
 *  as ordinary dark. Returns true when anything moved. */
function settleTablePurifies(room: Room, now: number): boolean {
  const orders = room.purifies;
  if (!orders || !orders.length) return false;
  let changed = false;
  const keep: TablePurifyOrder[] = [];
  for (const o of orders) {
    const tile = room.map.get(o.tileId);
    const unit = room.field.get(o.unitKey);
    if (!tile || !tile.cursed || !unit) { changed = true; continue; }
    const spanMs = now - o.settledAt;
    o.settledAt = now;
    if (spanMs > 0 && !isMoving(unit) && axialDist(unit.hex, o.tileId) <= 1
      && purifySeatPresent(room, o.seatKey, now) && !purifyBeaconHeld(room)) {
      tile.curseHp -= spanMs / 1000 / PURIFY_SECONDS_PER_HP;
      changed = true;
      // HOSTED LAND (Twelve #2): the drain is the land's
      // own change, written through on the pulse's roads
      // like the grind's wear (room.landDirty).
      if (room.hosted) room.landDirty = true;
      if (tile.curseHp <= 0) {
        // The purifier's dominant element claims the tile;
        // parts that claim none fall to the purify DEFAULT
        // — root (Nigel, 2026-10-25), as at home.
        const el = dominantElement(partsOf(unit.card) as { element?: string | null }[]);
        purifyTile(room, tile, el === "neutral" ? "root" : el);
        changed = true;
        continue; // the order ends with the turn
      }
    }
    keep.push(o);
  }
  room.purifies = keep;
  const liveTiles = new Set(keep.map(o => o.tileId));
  for (const e of room.dark.values()) {
    if (e.defendTileId && !liveTiles.has(e.defendTileId)) { e.defendTileId = undefined; changed = true; }
  }
  return changed;
}

/** End one unit's purify order, settling the drain to
 *  this moment first — the homeland's
 *  endPurifyForAwakened read on this referee: another
 *  order (a stance, a march, a recall, a new purify)
 *  supersedes, and the tile keeps what was worn off. */
function endTablePurifyForUnit(room: Room, unit: FieldUnit): void {
  if (!room.purifies?.some(o => o.unitKey === unitKeyOf(unit))) return;
  settleTablePurifies(room, Date.now());
  room.purifies = (room.purifies ?? []).filter(o => o.unitKey !== unitKeyOf(unit));
  const liveTiles = new Set((room.purifies ?? []).map(o => o.tileId));
  for (const e of room.dark.values()) {
    if (e.defendTileId && !liveTiles.has(e.defendTileId)) e.defendTileId = undefined;
  }
}

/** A tile turns to the light: felled dark frees it at once,
 *  or the standing light grinds its corruption to nothing.
 *  The turn is a rebirth for the tile's point ledger too:
 *  whatever attunement rested on the cursed ground is gone
 *  with the curse, and the tile is born BARE of points —
 *  its element is the turning light's by birthright until
 *  a Tender lays points on it. */
function purifyTile(room: Room, tile: MapTile, element: string): void {
  if (!tile.cursed) return;
  tile.cursed = false;
  tile.element = element;
  tile.points = {};
  tile.attuneAcc = {};
  tile.curseHp = 0;
  tell(room, `🌿 The land turns — ${element} ground joins the light.`);
  // Territory completed (Nigel, 2026-12-22): gold ember
  // burst, and the world graph's road runs at the tile.
  recordTableWorldEvent(room, "burst", tile, 60, "gold");
  fireTableWorldEvent(room, "tile_purified", tile);
  // HOSTED LAND (Twelve #2): a turned tile is the land's own
  // change — written through to the host's record at once,
  // whoever's hand turned it. This is the choke point every
  // purify road rides (fells, landings, the grind, the seed's
  // rise, the purify order's drain), so they all persist by it.
  saveHostedLand(room);
}

/** The element a tile's resting points make it hold: the
 *  element with the most points on the tile. A tie leaves the
 *  standing element as it is (ties hold — the homeland's
 *  habit with its trays and press alike), and bare ground
 *  keeps whatever it already holds. */
function elementFromPoints(tile: MapTile): string | null {
  let best: string | null = null;
  let bestPts = 0;
  for (const [el, pts] of Object.entries(tile.points)) {
    if (pts > bestPts) { best = el; bestPts = pts; }
  }
  if (!best) return tile.element;
  const standing = tile.element ? (tile.points[tile.element] ?? 0) : 0;
  return standing >= bestPts ? tile.element : best;
}

/** ONE PURIFIED TILE PER PLAYER (Nigel, 2026-10-18): when a
 *  Tender takes a seat and holds no landing yet, a tile of the
 *  second ring purifies for them — spread as far from the
 *  other landings as the map allows — in the element of their
 *  first Awokin's aspect. Late seats land the same way. The
 *  land remembers: a landing stays purified when its Tender
 *  rises, and another may claim it after. */
function assignLanding(room: Room, player: Player): void {
  if (player.watcher || player.storytender) return;
  if ([...room.map.values()].some(t => t.landingFor === player.key)) return;
  const claimed = [...room.map.values()].find(t => !t.cursed && t.landingFor === null && t.id !== SEED_TILE && !darkOn(room, t.id) && unitsAt(room, t.id).length === 0);
  if (claimed) { claimed.landingFor = player.key; saveHostedLand(room); return; }
  for (const ring of [2, 1, 3]) {
    const taken = [...room.map.values()].filter(t => t.landingFor && t.landingFor !== player.key);
    const candidates = [...room.map.values()].filter(t => t.cursed && ringOf(t.id) === ring && !darkOn(room, t.id));
    if (!candidates.length) continue;
    candidates.sort((a, b) => {
      const spread = (t: MapTile) => taken.length ? Math.min(...taken.map(o => axialDist(t.id, o.id))) : 99;
      return spread(b) - spread(a);
    });
    const tile = candidates[0];
    // The landing wears the element of the company's first
    // member (the hand's first card, before the wheel law) —
    // the seat's company is built before its landing is
    // assigned, at the join.
    const first = (player.company ?? [])[0];
    const claimed = first ? dominantElement(partsOf(first) as { element?: string | null }[]) : "neutral";
    // A first member whose parts claim no element (or no first
    // member at all): the landing takes the purify DEFAULT —
    // root since Nigel's ruling, 2026-10-25; before, neutral.
    const element = claimed === "neutral" ? "root" : claimed;
    purifyTile(room, tile, element);
    tile.landingFor = player.key;
    saveHostedLand(room);
    tell(room, `🌱 ${player.name}'s light takes root — a first tile of ${element} ground is theirs to stand on.`);
    return;
  }
}

/** THE LIGHTING SYSTEM AT THE TABLE (Nigel's word,
 *  2026-10-26 — "i would want light on all tables"): the
 *  same system as the homeland's, from the same constants
 *  (actions.ts), reckoned over the room's own records: a
 *  Map of tile id → level for every lit tile; unlit tiles
 *  are absent and read DARK. The sources are the closed
 *  list (Nigel, corrected 2026-10-26 17:01 — only the
 *  things MADE OF LIGHT give light), read in the Table's
 *  own furniture:
 *    · the room's seed GROWN to a beacon-class stage
 *      (seedGrowth level 3+) — FIGHTING over its hex and
 *      the six around it (LIGHT_BEACON_RADIUS). An ungrown
 *      seed and a sapling give NO light: a seed shines only
 *      once grown into a beacon-class structure.
 *    · runes standing on a hex — FAINT on that hex; wards
 *      standing on an edge (a working's hexA/hexB) — FAINT
 *      on the edge's first-named hex, as the homeland's ward
 *      lights the tile its record is kept under. Defence
 *      works (bramble, rockwall) are not of the Written
 *      Light's rune/ward kinds and give no light, as on the
 *      homeland, where they stand outside the rune/ward
 *      tables entirely.
 *  NOT sources here, as anywhere: the Tender herself (she
 *  does not glow), her standing Awoken, and ordinary
 *  buildings. The Table keeps NO standing tile-buildings
 *  at all (its beacon-class structure is the grown seed
 *  alone), so the building clause of the source law —
 *  beacon-class and the glowing Dream Shrooms — has
 *  nothing to read here: no bastion building stands on a
 *  Table land, and no Dream Shroom grows on one. Stated
 *  plainly, not silently skipped.
 *  Spread is hex to hex and judged per edge: a WARD standing
 *  on the edge between a throwing hex and its neighbour
 *  blocks the throw across that edge — the Table's edge
 *  record is the ward working's hexA/hexB pair. THE TABLE
 *  KEEPS NO DOORWAY RECORDS: there is no gap in its edge
 *  data for a throw to thread, and none is invented here.
 *  Last, in a campaign room, THE DM's OVERRIDES replace the
 *  reckoned light outright, hex by hex: raised fighting
 *  light bars and burns exactly like a beacon's, and a
 *  darkened hex loses its natural light while the override
 *  stands. The room's hosted lighthouse face (room.beacon)
 *  is its own standing law and is NOT this system. */
function tableLightMap(room: Room): Map<string, number> {
  const light = new Map<string, number>();
  const raise = (id: string, level: number): void => {
    if (!room.map.has(id)) return;
    if ((light.get(id) ?? LIGHT_DARK) < level) light.set(id, level);
  };
  const edgeBlocked = (a: string, b: string): boolean => {
    const key = edgeKeyOf(a, b);
    return room.workings.some(w => w.kind === "ward" && w.hexA != null && w.hexB != null && edgeKeyOf(w.hexA, w.hexB) === key);
  };
  const castLight = (id: string, level: number, radius: number): void => {
    if (level <= LIGHT_DARK || !room.map.has(id)) return;
    raise(id, level);
    let frontier = [id];
    const reached = new Set<string>([id]);
    for (let ring = 1; ring <= radius; ring++) {
      const next: string[] = [];
      for (const f of frontier) {
        for (const nb of neighborsOf(f, boardOf(room))) {
          if (reached.has(nb) || !room.map.has(nb)) continue;
          if (edgeBlocked(f, nb)) continue;
          reached.add(nb);
          raise(nb, level);
          next.push(nb);
        }
      }
      frontier = next;
    }
  };
  if (room.seedGrowth.level >= 3) castLight(SEED_TILE, LIGHT_FIGHTING, LIGHT_BEACON_RADIUS);
  for (const w of room.workings) {
    if (w.kind === "rune" && w.hex) raise(w.hex, LIGHT_FAINT);
    else if (w.kind === "ward" && w.hexA) raise(w.hexA, LIGHT_FAINT);
  }
  if (room.campaign && room.lightOverrides) {
    for (const [id, level] of room.lightOverrides) {
      if (room.map.has(id)) light.set(id, level);
    }
  }
  return light;
}

/** Where the dark is dealt: THE FURTHEST RING OF THE CURSE,
 *  and nowhere else (Nigel, 2026-10-25: "enemies should
 *  always spawn at the further post ring of the curse and
 *  slowly make their way in from there. On all tables. Not
 *  spawning randomly in any cursed tile"). The picker reads
 *  the greatest ring that currently holds cursed ground and
 *  offers only that ring's free tiles — randomness may
 *  choose among them, nowhere else. A deal that asks for
 *  more than the ring holds gets only what the ring holds;
 *  the rest is the dealing door's to hold (placeDark's
 *  callers queue it in room.pendingDark), never spilled
 *  inward to nearer cursed ground. */
function darkGround(room: Room, count: number): string[] {
  // THE LIGHT HOLDS THE GROUND (Twelve #2): while the host's
  // lighthouse stands lit over hosted land — one bank, one
  // Shadow hoard, the whole homeland mechanism — NO dark is
  // dealt onto it, by any door: bastion calls, the
  // storyteller's deals and the free field's own entry alike
  // ride this one ground-picker.
  if (hostedLightStanding(room)) return [];
  // THE BEACON'S PROTECTION (the battle port — Twelve #1):
  // a seed fed to level 3 bars every birth within one ring
  // of it — the homeland's footprint, standing here as it
  // stands there (settleWanderers' exclusion). Every spawn
  // door at the Table rides this ground, so the bar covers
  // them all.
  const guarded = room.seedGrowth.level >= 3;
  // THE LIGHTING SYSTEM's bar stands beside the Beacon's
  // own (2026-10-26): no deal lands on FIGHTING-lit ground,
  // whichever beacon-class source — or, in a campaign, the
  // DM's raised hand — holds it bright. The union only
  // widens the bar.
  const spawnLight = tableLightMap(room);
  const cursed = [...room.map.values()].filter(t => t.cursed && !darkOn(room, t.id) && !(guarded && axialDist(t.id, SEED_TILE) <= 1) && (spawnLight.get(t.id) ?? LIGHT_DARK) !== LIGHT_FIGHTING);
  if (!cursed.length) return [];
  const rim = Math.max(...cursed.map(t => ringOf(t.id)));
  const ringTiles = cursed.filter(t => ringOf(t.id) === rim);
  // SPAWN SPREAD (Nigel, 2026-12-10: "all enemies are
  // spawning from the same spot every time"): the old
  // comparator shuffle was biased toward the stored order,
  // so deals kept landing on the same arc. Picks are now
  // spaced around the whole ring by bearing, from a random
  // starting bearing — a deal arrives from all around the
  // curse's edge, distinct free tiles while the ring holds
  // them (darkOn already barred occupied ground above).
  const bearing = (id: string) => { const c = tileCoordOf(id); return c ? Math.atan2((Math.sqrt(3) / 2) * c.r, c.q + c.r / 2) : 0; };
  const byBearing = [...ringTiles].sort((a, b) => bearing(a.id) - bearing(b.id));
  const want = Math.min(count, byBearing.length);
  const start = Math.floor(Math.random() * byBearing.length);
  const picks: string[] = [];
  const used = new Set<string>();
  for (let i = 0; i < want; i++) {
    let idx = (start + Math.floor((i * byBearing.length) / want)) % byBearing.length;
    while (used.has(byBearing[idx].id)) idx = (idx + 1) % byBearing.length;
    used.add(byBearing[idx].id);
    picks.push(byBearing[idx].id);
  }
  return picks;
}

/** Stand dealt dark on the field: as many of the struck
 *  foes as the furthest cursed ring currently holds, each
 *  on ring ground picked by darkGround; the written ground
 *  is then sprung under the standing dark, as the dealing
 *  doors before this one sprang it (a sprung rune is
 *  spent, so no ground springs twice). Returns how many
 *  stood; the caller holds the rest (the held deal) —
 *  placing deeper is not done here or anywhere. */
function placeDark(room: Room, foes: PendingDark[]): number {
  if (!foes.length) return 0;
  const spots = darkGround(room, foes.length);
  let placed = 0;
  for (const hex of spots) {
    const f = foes[placed];
    if (!f) break;
    const foe: EnemyUnit = {
      id: nextDarkId(),
      hex, kind: f.kind, label: f.label, art: f.art,
      power: f.power, hp: f.hp, maxHp: f.hp, pinnedUntil: 0, pos: { ...tileCenter(hex)! }, target: null, lastTile: hex, homePos: { ...tileCenter(hex)! },
      armor: f.armor, lvl: f.lvl, speedGauge: 0,
    };
    room.dark.set(foe.id, foe);
    placed++;
  }
  if (placed > 0) for (const hex of new Set([...room.dark.values()].map(e => e.hex))) springHex(room, hex, new Set());
  return placed;
}

/** THE HELD DEAL, DEALT IN (Nigel, 2026-10-25): "if a deal
 *  can't fit it sends another after the first begins to
 *  move." On the room's standing pulse the referee retries
 *  what a deal could not place: as furthest-ring ground
 *  frees — the first foes walking inward off it, or
 *  falling — the next held foe steps onto the ring. Held
 *  dark is never placed deeper and never dropped; while
 *  the host's lighthouse stands lit, darkGround offers no
 *  ground at all and the held deal simply waits. Foes
 *  standing on the field means the battle is joined, as
 *  every dealing door before this one has held. */
function settlePendingDark(room: Room): boolean {
  const pending = room.pendingDark ?? (room.pendingDark = []);
  if (!pending.length) return false;
  if (!room.battle.active && ![...room.players.values()].some(p => !p.watcher)) return false;
  const placed = placeDark(room, pending);
  if (placed <= 0) return false;
  room.pendingDark = pending.slice(placed);
  if (!room.battle.active) {
    room.battle.active = true;
    startBattleTimer(room);
  }
  return true;
}

/** THE FREE FIELD'S OWN ENTRY (Nigel, 2026-10-25: the
 *  beginning-of-waves button is removed "and enemies just
 *  start at intensity one like they do on homeland"; and
 *  the same morning's refinement, 10:41: "they dont start
 *  doing that until the tenders start attacking the
 *  curse"). No hand begins the casual field's Unraveling,
 *  and no clock does either: the entry begins only once
 *  the room's Tenders have engaged the curse (the
 *  PROVOKE, room.curseStruck — stood by the strikeCurse
 *  act until the Purify correction of 2026-11-16, and by
 *  the purify order since) — before that engagement the
 *  room stands quiet while Tenders gather, summon and
 *  prepare. After it, while a standing
 *  Tender sits at a free (non-campaign, no-call) table,
 *  the dark presses in on its own — a trickle at a
 *  time, on the homeland cradle's own measures: its ~45 s
 *  beat (the cradle's SPAWN_BEAT_MS), its intensity-one
 *  standing cap (8 + 2×(intensity−1), read at intensity
 *  one: eight of the dark, no more, however long the field
 *  stands), and every foe at its base, intensity-one body
 *  — filed power and health, level one, the kind's own AC,
 *  no ladder of any kind riding on it. The kinds are the
 *  Table's own dealt mix, as the removed wave door dealt
 *  them. Entry deals only onto the furthest cursed ring
 *  (darkGround), and only while the ring has room: a beat
 *  that finds the ring blocked is spent unbanked, and the
 *  next pulse retries the moment ground frees — the held
 *  deal's own law, spoken for the field itself. */
const ENTRY_BEAT_MS = 45000, ENTRY_CAP = 8, ENTRY_PER_BEAT = 2;
const ENTRY_KINDS = ["fray", "fray", "fray", "tangle", "tangle", "hollow", "unraveler"];

/** PURIFY — THE DEFENCE'S BIRTH GROUND (the Purify
 *  correction, 2026-11-16; the homeland's birth rule read
 *  on this referee's bars): the nearest cursed tile
 *  within PURIFY_DEFENDER_RANGE_HEXES of the purifying
 *  tile where birth is legal — not the purifying tile
 *  itself, no dark already standing on it, outside the
 *  grown seed's protection ring, and not held at
 *  FIGHTING light (darkGround's own bars, which every
 *  dealing door at this Table already rides). */
function purifyDefenderBirthTile(room: Room, target: MapTile): MapTile | null {
  const guarded = room.seedGrowth.level >= 3;
  const spawnLight = tableLightMap(room);
  const cands = [...room.map.values()].filter(t => t.cursed && t.id !== target.id
    && axialDist(t.id, target.id) <= PURIFY_DEFENDER_RANGE_HEXES
    && !darkOn(room, t.id)
    && !(guarded && axialDist(t.id, SEED_TILE) <= 1)
    && (spawnLight.get(t.id) ?? LIGHT_DARK) !== LIGHT_FIGHTING);
  if (!cands.length) return null;
  // SPAWN SPREAD (2026-12-10): not the single nearest tile
  // every birth — that one tile was the same spot, birth
  // after birth. Random on the near ground around the
  // purifying tile, within two hexes of the nearest legal
  // distance, inside the standing range and bars.
  const nearest = Math.min(...cands.map(t => axialDist(t.id, target.id)));
  const nearGround = cands.filter(t => axialDist(t.id, target.id) <= nearest + 2);
  return nearGround[Math.floor(Math.random() * nearGround.length)] ?? null;
}

/** PURIFY — THE DEFENCE, SERVED FIRST (Nigel, 2026-11-15
 *  on the homeland; carried here 2026-11-16): on the
 *  entry beat, before the ambient trickle takes its
 *  share, each tile under purify whose standing
 *  defenders (the dark carrying its mark) number fewer
 *  than its share — round(the thickness it still stands
 *  at / 4), at least one while the purify runs and
 *  thickness stands above 0 — births ONE more defender,
 *  of this field's own dealt kinds at their base bodies,
 *  always under the standing field cap: the cap binds
 *  over the share exactly as it binds over the trickle.
 *  The share governs births only and never despawns; a
 *  born defender is a real enemy, and its mark clears
 *  only when the purify ends (settleTablePurifies stands
 *  the defence down). Returns how many were born. */
function servePurifyDefenders(room: Room): number {
  if (!room.purifies?.length) return 0;
  const tileIds = [...new Set(room.purifies.map(o => o.tileId))];
  let placed = 0;
  for (const tileId of tileIds) {
    if (room.dark.size >= ENTRY_CAP) break;
    const tile = room.map.get(tileId);
    if (!tile || !tile.cursed || tile.curseHp <= 0) continue;
    const share = Math.max(1, Math.round(tile.curseHp / PURIFY_DEFENDER_SHARE_DIVISOR));
    const assigned = [...room.dark.values()].filter(e => e.defendTileId === tileId).length;
    if (assigned >= share) continue;
    const birthTile = purifyDefenderBirthTile(room, tile);
    if (!birthTile) continue;
    const kind = ENTRY_KINDS[Math.floor(Math.random() * ENTRY_KINDS.length)];
    const base = ENEMY_STATS[kind];
    const face = room.enemies.find(e => e.name === kind);
    const foe: EnemyUnit = {
      id: nextDarkId(),
      hex: birthTile.id, kind, label: face?.label ?? kind, art: face?.art ?? null,
      power: base.power, hp: base.hp, maxHp: base.hp, pinnedUntil: 0, pos: { ...tileCenter(birthTile.id)! }, target: null, lastTile: birthTile.id, homePos: { ...tileCenter(birthTile.id)! },
      armor: enemyACFor(kind), lvl: 1, speedGauge: 0, defendTileId: tileId,
    };
    room.dark.set(foe.id, foe);
    springHex(room, birthTile.id, new Set());
    placed++;
  }
  return placed;
}

function settleCasualEntry(room: Room, now: number): boolean {
  if (room.campaign || room.bastion) return false;
  // THE PROVOKE (Nigel, 2026-10-25 10:41): the dark does
  // not begin entering until the Tenders start attacking
  // the curse — before this room's first engagement of
  // the curse (the purify order, since the Purify
  // correction), no ambient dark is dealt at all, however
  // long the room stands open.
  if (!room.curseStruck) return false;
  if (hostedLightStanding(room)) return false;
  if (room.dark.size >= ENTRY_CAP) return false;
  if (![...room.players.values()].some(p => !p.watcher && !p.fallen)) return false;
  if (room.entryAt != null && now - room.entryAt < ENTRY_BEAT_MS) return false;
  const fieldWasEmpty = room.dark.size === 0 && !room.battle.active;
  // PURIFY — THE DEFENCE IS SERVED FIRST from the field's
  // room on this beat, before the trickle below takes
  // its share (the homeland's cradle order, carried).
  const defenders = servePurifyDefenders(room);
  const want = Math.min(ENTRY_PER_BEAT, ENTRY_CAP - room.dark.size);
  const foes: PendingDark[] = [];
  for (let i = 0; i < want; i++) {
    const kind = ENTRY_KINDS[Math.floor(Math.random() * ENTRY_KINDS.length)];
    const base = ENEMY_STATS[kind];
    const face = room.enemies.find(e => e.name === kind);
    foes.push({ kind, label: face?.label ?? kind, art: face?.art ?? null, power: base.power, hp: base.hp, armor: enemyACFor(kind), lvl: 1 });
  }
  const placed = defenders + placeDark(room, foes);
  if (placed <= 0) return false;
  room.entryAt = now;
  if (!room.battle.active) {
    room.battle.active = true;
    room.roundNo = 0;
    startBattleTimer(room);
  }
  if (fieldWasEmpty && placed - defenders > 0) tell(room, `The dark presses in from the curse's edge — ${placed - defenders} of the dark take the field.`);
  else if (fieldWasEmpty) tell(room, `The dark answers the purify — it gathers to defend the cursed ground.`);
  return true;
}

/** The curse withers its guests (attrition, Nigel,
 *  2026-10-19): a standing Awokin on cursed ground pays the
 *  ring's share of its greatest health each beat — its shield
 *  drinks first, as for any harm; what gets through unbinds.
 *  THE RUNEWRIGHT'S COMPANY (Nigel, 2026-10-22 12:27;
 *  Recovery R7): her Awokin suffer less of it — the burn is
 *  relieved by curseReliefFor (1 to start, +1 per 3rd tender
 *  level) for every beat the reckoning spans, never below
 *  nothing. Her Tender's own withering, above, is not her
 *  Awokin's and takes no relief. */
function hurtByCurse(room: Room, u: FieldUnit, burn: number, beats = 1): void {
  const seat = seatByKey(room, u.ownerKey);
  const relief = curseReliefFor(seat?.classKey, seat?.tenderLevel ?? 1, seat?.expKey) * Math.max(0, beats);
  let wound = Math.max(0, burn - relief);
  if (u.shield > 0) {
    const absorbed = Math.min(u.shield, wound);
    u.shield -= absorbed;
    wound -= absorbed;
  }
  u.hp -= wound;
  if (u.hp <= 0) {
    noteDissipation(room, u);
    removeUnit(room, u);
    // No card returns anywhere — the hand is retired. The
    // member is simply un-fielded, and the wheel's company
    // names it again at the next refresh.
    tell(room, `The curse unbinds ${u.card.name} where it stood — it dissipates to its Tender's roster.`);
  }
}

/** THE CURSE WITHERS, THE LIGHT GRINDS (the Instance Map;
 *  attrition ruled 2026-10-19): every Awokin standing on
 *  cursed ground pays the ring's attrition — a share of
 *  its greatest health per beat — and its presence wears
 *  the tile's corruption down by its power, unless the
 *  dark itself holds that tile. A tile ground to nothing
 *  turns NEUTRAL: the grind is a freeing, not an
 *  attunement — ground the light frees by standing on it
 *  takes no element from the freeing itself. (The
 *  2026-10-20 reading that ONLY THE TENDER ATTUNES TILES
 *  was superseded by Nigel, 2026-10-21: Awokin standing
 *  on PURIFIED ground do attune it, slowly, in their own
 *  element — settleStandingAttunement. On cursed ground
 *  their presence is spent here, grinding and withering,
 *  and lays no points.)
 *  THE TENDER WITHERS TOO: he may walk the cursed land —
 *  it is his road as much as theirs — and it takes the
 *  same share of him, standing or gliding, until he
 *  falls where he stands.
 *  This settle once lived only inside runRound, whose
 *  gate is a called battle — so at a quiet table the
 *  cursed land never withered anyone (Nigel's report,
 *  2026-10-20: "the cursed lands are not doing any
 *  damage"). Attrition is standing law, not a battle
 *  effect: runRound still calls it on the battle clock,
 *  and the room's standing pulse calls it whenever no
 *  battle runs. Returns true when anything visibly
 *  changed — a guest burned, or a tile ground down. */
function settleCurseWithering(room: Room, dtSec: number): boolean {
  let changed = false;
  const grind = new Map<string, { dmg: number; best: FieldUnit | null }>();
  const rate = dtSec / (BEAT_MS / 1000); // the old round's share of this tick
  for (const p of room.players.values()) {
    if (p.watcher || p.storytender || p.fallen || !p.hex) continue;
    const tile = room.map.get(p.hex);
    if (!tile || !tile.cursed) continue;
    p.tenderHp -= p.maxTenderHp * curseAttritionPct(ringOf(tile.id)) * rate;
    changed = true;
    if (p.tenderHp <= 0) {
      p.tenderHp = 0;
      p.fallen = true;
      p.target = null;
      tell(room, `The curse's attrition takes ${p.name} — they fall where they stand. The Bastion mourns — and fights on.`);
    }
  }
  for (const u of standingUnits(room)) {
    const tile = room.map.get(u.hex);
    if (!tile || !tile.cursed) continue;
    changed = true;
    hurtByCurse(room, u, u.maxHp * curseAttritionPct(ringOf(tile.id)) * rate, rate);
    if (!unitStanding(room, u)) continue; // the burn unbound it
    if (darkOn(room, tile.id)) continue; // the dark holds this ground
    const g = grind.get(tile.id) ?? { dmg: 0, best: null };
    g.dmg += u.card.power * rate;
    if (!g.best || u.card.power > g.best.card.power) g.best = u;
    grind.set(tile.id, g);
  }
  for (const [tileId, g] of grind) {
    const tile = room.map.get(tileId);
    if (!tile || !tile.cursed || !g.best) continue;
    tile.curseHp -= g.dmg;
    changed = true;
    room.landDirty = true; // HOSTED LAND (Twelve #2): the ground-down curse is the land's loss, kept
    if (tile.curseHp <= 0) {
      // Ground down by standing pressure, claimed by no element:
      // the DEFAULT (root since Nigel's ruling, 2026-10-25;
      // before, neutral).
      purifyTile(room, tile, "root");
    }
  }
  return changed;
}

/** THE WRITTEN LIGHT WITHERS TOO (Nigel, 2026-10-20):
 *  wards and runes may now be cast ANYWHERE — and what
 *  stands on cursed ground suffers the curse's attrition,
 *  like the Tender: the ring's share of its greatest
 *  measure per beat, until it falls or the ground turns.
 *  A working's measure is the body the book gives it: its
 *  health rating where it carries one (the Seal, the
 *  Trees, the Lattice, the passive walls). A rune the book
 *  gives no health carries its CHARGES instead — they are
 *  its springs, the only endurance on its page — so the
 *  curse eats them at the same fractional rate, a whole
 *  charge at a time (the Keeper's reading, 2026-10-20:
 *  the wither accrues against charges exactly as against
 *  health, so a bodiless rune lives 1/rate beats on cursed
 *  ground, as a bodied one does). Workings with neither
 *  health nor charges (the Engine, the Standard, the
 *  Beacon) have no body for the curse to eat — the book
 *  gives them none, and none is invented here.
 *  A ward stands on the edge between two hexes: it pays
 *  for the worse of its two grounds, as a guest pays for
 *  the one tile he stands on (the Keeper's reading).
 *  Runs on the battle clock (runRound) and on the room's
 *  standing pulse alike. Returns true when a working's
 *  body visibly moved or a working fell. */
function settleWorkingWithering(room: Room, dtSec: number): boolean {
  const rate = dtSec / (BEAT_MS / 1000);
  if (rate <= 0) return false;
  let changed = false;
  for (const w of [...room.workings]) {
    if (w.kind === "grove") continue;
    // BULWARK (Recovery R12): its body is its shields' HP,
    // struck node by node in the battle pass — the curse
    // does not also eat the line through this ledger (the
    // homeland's defence works carry no wither either).
    // THE BLACK GATE stands the same way (2026-10-24): its
    // body is its wall node's HP, and the homeland's Gate
    // carries no wither either.
    if (w.engine === "bulwark" || w.engine === "blackgate") continue;
    const ground = w.kind === "rune"
      ? (w.hex ? [w.hex] : [])
      : [w.hexA, w.hexB].filter((h): h is string => !!h);
    let worst = -1;
    for (const hx of ground) {
      const t = room.map.get(hx);
      if (t && t.cursed) worst = Math.max(worst, ringOf(t.id));
    }
    if (worst < 0) continue;
    const pct = curseAttritionPct(worst);
    if (w.maxHp > 0) {
      w.wither = (w.wither ?? 0) + w.maxHp * pct * rate;
      const whole = Math.floor(w.wither);
      if (whole >= 1) {
        w.wither -= whole;
        w.hp -= whole;
        changed = true;
        if (w.hp <= 0) {
          room.workings = room.workings.filter(x => x !== w);
          tell(room, `The curse eats ${w.name} where it stands — unwritten by the ground it was written on.`);
        }
      }
    } else if (w.charges > 0) {
      w.wither = (w.wither ?? 0) + w.charges * pct * rate;
      const whole = Math.floor(w.wither);
      if (whole >= 1) {
        w.wither -= whole;
        w.charges -= whole;
        changed = true;
        if (w.charges <= 0) {
          room.workings = room.workings.filter(x => x !== w);
          tell(room, `The curse eats ${w.name} where it stands — unwritten by the ground it was written on.`);
        } else {
          tell(room, `The curse thins ${w.name} — ${w.charges} spring${w.charges === 1 ? "" : "s"} of it remain.`);
        }
      }
    }
  }
  return changed;
}

/** STANDING ATTUNEMENT (Nigel, 2026-10-21: "awoken still
 *  attune tiles by standing on the[m], creating elemental
 *  attunement points and the tender can use the attune
 *  ability to make attunement faster or instant"). An
 *  Awokin standing on purified ground lays its OWN
 *  element's points onto that tile — slowly, into the
 *  same resting ledger the Attune act spends into
 *  (tile.points), so the tile's held element turns by the
 *  one plurality law (elementFromPoints) whichever road
 *  laid the points. THE RATE IS A KEEPER'S CALL, unruled:
 *  one point per Awokin per twenty beats — 56 seconds of
 *  standing — in the homeland's spirit: its press accrues
 *  slowly (net points divided by 16/3, per hour) and only
 *  with presence; here, no presence, no accrual, and a
 *  tile vacated keeps the fractions it had gathered (as a
 *  homeland tray keeps its growth) but gathers no more.
 *  Cursed ground takes none: there the standing light's
 *  presence is already spent — grinding the curse down
 *  and withering under it (settleCurseWithering) — and
 *  attunement rests only on purified land, the act's own
 *  law. The seed tile takes none either: the act refuses
 *  it, and standing honors the same seal. Runs wherever
 *  the withering runs — the room's standing pulse and the
 *  battle clock alike. Returns true when a whole point
 *  landed (the only change a watcher can see). */
const STANDING_ATTUNE_BEATS_PER_POINT = 20;
function settleStandingAttunement(room: Room, dtSec: number): boolean {
  if (dtSec <= 0) return false;
  let changed = false;
  const touched = new Set<MapTile>();
  for (const u of standingUnits(room)) {
    const tile = room.map.get(u.hex);
    if (!tile || tile.cursed || tile.id === SEED_TILE) continue;
    const el = u.card.element;
    if (!(el in ELEMENT_REACH)) continue;
    const acc = tile.attuneAcc ?? (tile.attuneAcc = {});
    acc[el] = (acc[el] ?? 0) + (dtSec / (BEAT_MS / 1000)) / STANDING_ATTUNE_BEATS_PER_POINT;
    touched.add(tile);
  }
  for (const tile of touched) {
    const acc = tile.attuneAcc;
    if (!acc) continue;
    for (const [el, frac] of Object.entries(acc)) {
      const whole = Math.floor(frac);
      if (whole <= 0) continue;
      acc[el] = frac - whole;
      tile.points[el] = (tile.points[el] ?? 0) + whole;
      tile.element = elementFromPoints(tile);
      changed = true;
    }
  }
  return changed;
}

/** THE ROOM'S STANDING PULSE (the fix of 2026-10-20): a
 *  light 250 ms heartbeat every room keeps from its
 *  making, so the curse's standing law — the withering
 *  of guests and of the written light, and the light's
 *  grind — runs whenever a seated Tender is present,
 *  battle or no battle. While a battle runs, runRound's
 *  clock owns the settling and the pulse stands aside;
 *  when the room is put away the pulse stops itself.
 *  State is pushed only when the settling changed
 *  something — a quiet room stays quiet. */
function roomPulse(room: Room): void {
  if (!rooms.get(room.id)) {
    if (room.pulseTimer) { clearInterval(room.pulseTimer); room.pulseTimer = null; }
    return;
  }
  // The cast colours a seat is SERVED (player.castHues) are
  // refreshed off the book at a slow cadence — a Tender who
  // fills a slot in the Grimoire between battles sees the
  // new colour here within seconds. The cast doors derive
  // fresh regardless; this only keeps the label true.
  {
    const nowH = Date.now();
    for (const p of room.players.values()) {
      if (!p.expKey || nowH - (p.castHuesAt ?? 0) < 5000) continue;
      p.castHuesAt = nowH;
      const expKey = p.expKey;
      void castHuesFor(expKey).then((hues) => {
        if (JSON.stringify(hues) !== JSON.stringify(p.castHues ?? {})) { p.castHues = hues; sendState(room); }
      }).catch(() => {});
    }
  }
  // Reinforcements land on this pulse while their battle
  // still stands (build 2) — before the battle check below
  // hands the settling to runRound's clock, whose rounds
  // call sendState but never this pulse's landing.
  settleReinforcements(room);
  // THE DEALING HAND (Nigel, 2026-10-25): the same pulse is
  // where held deals are retried and where the free field's
  // dark enters on its own — in battle and out, for both
  // are the room's standing weather, not any battle's act.
  // A placing starts the battle clock itself (placeDark's
  // doors do), and runRound's own sendState carries the
  // news; a pulse that placed nothing changed nothing.
  settlePendingDark(room);
  settleCasualEntry(room, Date.now());
  // PURIFY (the Purify correction, 2026-11-16): the purify
  // orders settle on this same pulse, in battle and out —
  // the drain runs while the dark answers, as the
  // homeland's settle rides its reads and its slow gear
  // alike. In battle the round's own clock pushes the
  // state; out of battle a moved drain pushes it below.
  const purifyChanged = settleTablePurifies(room, Date.now());
  // THE SEED'S FEEDING (the battle port — Twelve #1): the
  // room's seed drinks on this pulse, in battle and out —
  // only the seats present feed it, and only while their
  // company stands near. In battle the round's own clock
  // pushes the state; out of battle a changed seed pushes
  // it below.
  const seedChanged = settleTableSeedFeeding(room);
  // HOSTED LAND (Twelve #2): the lighthouse's burn settles
  // on this pulse — in battle and out, for the light burns
  // while its keeper is present either way — and the land's
  // record is written through whenever the seed's feeding
  // changed it (the rise itself rides purifyTile's hook).
  const beaconChanged = refreshHostedBeacon(room);
  if (room.hosted && seedChanged) saveHostedLand(room);
  if (room.battle.active) { room.witherAt = undefined; return; }
  if (![...room.players.values()].some(p => !p.watcher)) { room.witherAt = undefined; return; }
  const now = Date.now();
  const dtMs = Math.min(1000, Math.max(0, now - (room.witherAt ?? now)));
  room.witherAt = now;
  if (dtMs <= 0) return;
  integrate(room, now);
  const changed = settleCurseWithering(room, dtMs / 1000) || settleWorkingWithering(room, dtMs / 1000);
  const attuned = settleStandingAttunement(room, dtMs / 1000);
  // The new workings keep their clocks at a quiet table too
  // (a swarm loosed before the wave is called still flies).
  const transient = room.workings.some(w => w.engine === "bats" || w.engine === "holdrune" || w.engine === "shatter");
  if (transient) processTransientWorkings(room, now, dtMs / 1000);
  // HOSTED LAND (Twelve #2): the pulse's wearing roads —
  // standing attunement laid, the curse ground down — write
  // the land through on the same beat they change it.
  if (room.hosted && (attuned || room.landDirty)) saveHostedLand(room);
  if (changed || attuned || transient || seedChanged || beaconChanged || purifyChanged) sendState(room);
}

function engineBright(room: Room, ownerKey: string): boolean {
  return room.workings.some(w => w.engine === "engine" && w.ownerKey === ownerKey);
}

function beaconReach(w: Working, extraRings = 0, board?: BoardDef): Set<string> {
  const out = new Set<string>();
  let frontier: string[] = [];
  for (const hx of [w.hexA, w.hexB]) if (hx) { out.add(hx); frontier.push(hx); }
  for (let ring = 0; ring < 1 + extraRings; ring++) {
    const next: string[] = [];
    for (const hx of frontier) for (const n of neighborsOf(hx, board)) if (!out.has(n)) { out.add(n); next.push(n); }
    frontier = next;
  }
  return out;
}

/** SWALLOW THE HEART (the zodiac's HP-on-kill star, s_a2;
 *  Recovery #1): "On a kill, 1 HP returns to the tender
 *  and the tender's Awokin." When a kill is made by a
 *  Tender's side — her weapon's felling (fellDark's
 *  killer) or her Awokin's strike (strikeOnce's kill
 *  branch) — the holder's sum returns to the Tender's own
 *  body and to EVERY Awokin of hers standing on the
 *  field, each capped at its own measure. The star's text
 *  names no single killer Awokin, so the whole standing
 *  company drinks (the reading is flagged in the build
 *  report). Kills by workings and the dark's own ends pay
 *  nothing here — no Tender's side made them. */
function swallowTheHeart(room: Room, seat: Player): void {
  if (!seat.expKey) return;
  const amt = fxSum(seat.expKey, "hpOnKill");
  if (amt <= 0) return;
  if (!seat.fallen && seat.tenderHp > 0 && seat.tenderHp < seat.maxTenderHp) {
    seat.tenderHp = Math.min(seat.maxTenderHp, seat.tenderHp + amt);
  }
  for (const u of room.field.values()) {
    if (u.ownerKey !== seat.key) continue;
    if (u.hp > 0 && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + amt);
  }
  tell(room, `Swallow the Heart — the kill feeds ${seat.name} and their standing Awokin (${amt} HP).`);
}

/** ONE DOOR FOR EVERY FELLING (the Table battle port —
 *  Twelve #1, 2026-10-25). Every road that fells a dark
 *  thing at this Table comes through here — an Awokin's
 *  strike, a weapon's blow, a rune's springing, the Seal's
 *  riposte, thorn harm on bramble ground — and the reckoning
 *  is the homeland's, whole (the porting law: nothing
 *  changed, nothing left out):
 *    · THE PERSONAL TAKE, in every mode, when the felling
 *      is a bound Tender's: Shadow matter on the homeland's
 *      own roll (20%, paying the kind's AC bonus over 10 —
 *      creditBattleKill's reckoning, actions.ts), the drop
 *      table whole (f327708: rune shards 10% · items 35% ·
 *      relics 5% · alchemy 10% — reagents from the rolls
 *      alone since the guarantee was struck, 2026-10-25),
 *      the spoken take in the
 *      tale, the Pack behind it), and the Awokin XP pot
 *      (XP_PER_ATTACK, 10, divided by the damage each
 *      standing Awokin dealt the fallen — the room's fell
 *      ledger — or to the felling Awokin alone when no
 *      ledger stands, as the homeland's solo road pays).
 *    · THE MODE PAYS, unchanged from the Table's own law:
 *      campaign fells ride campaignFell; casual fells pay
 *      the killer +3 energy, the Heart's fellHarvest on top
 *      when the felling was her Awokin's strike
 *      (opts.heartHarvest — the one extra the strike's own
 *      copy of this reckoning carried), Tender EXP 2, and
 *      the fell drip.
 *  NOT CARRIED, named: the homeland's protection minutes.
 *  They bank into the homeland lighthouse's own purse
 *  (tender_progress.protection_bank_ms); the Table keeps no
 *  lighthouse bank — its lighthouse is Twelve #2's hosted
 *  land, not this port. */
function fellDark(room: Room, enemy: EnemyUnit, killer: Player | null, killerUnit: FieldUnit | null = null, opts: { heartHarvest?: boolean; slayerName?: string; unravelLine?: string } = {}): void {
  // When it dies: once, at the death spot, beside the
  // standing death law below.
  if (!enemy.bpDeathFired) { enemy.bpDeathFired = true; bpTableEventRoad(room, enemy, "dies", Date.now()); }
  room.dark.delete(enemy.id);
  const ledger = room.dmgBy.get(enemy.id);
  room.dmgBy.delete(enemy.id);
  tell(room, opts.unravelLine ?? (opts.slayerName ? `${opts.slayerName} unravels the ${enemy.label}!` : `The ${enemy.label} unravels!`));
  // The ground it held is freed by the felling (the Instance
  // Map): a cursed tile whose dark falls turns to the light,
  // whatever struck the blow (Nigel, 2026-10-20: only the
  // Tender attunes tiles; a felling is not an attunement, so
  // no element CLAIMS the freed ground — it takes the purify
  // DEFAULT: root since Nigel's ruling, 2026-10-25; before
  // that ruling the default was neutral).
  const tile = room.map.get(enemy.hex);
  // The element the ground held as the dark fell on it,
  // read before the freeing overwrites it — the fell drip's
  // element follows the ground (payFellDrip, actions.ts).
  const groundElement = tile?.element ?? null;
  if (tile) purifyTile(room, tile, "root");
  // Swallow the Heart rides every felling a Tender's own
  // hand makes, campaign or free field alike.
  if (killer) swallowTheHeart(room, killer);
  // THE PERSONAL TAKE (the port): the felling Tender's own
  // purse, Pack and Awokin — in every mode, as the
  // homeland's creditBattleKill pays them on every fell.
  if (killer?.expKey) {
    // SHADOW (the homeland's road, verbatim): the kind's
    // AC bonus over 10, on the Shadow roll, into her shadow
    // matter — the roll's share read the homeland's one way
    // (shadowDropChanceFor): the standing 20%, or 26% while
    // a complete RUNE stands on the killer's own land (the
    // Rune's blessing, Nigel 2026-11-10 — this road pays the
    // killer's hoard, so the killer's land is the one read).
    // A fault here never breaks the kill.
    const shadowBonus = enemyArmorBonus(enemy.kind);
    if (shadowBonus > 0 && Math.random() < shadowDropChanceFor(killer.expKey)) {
      try {
        sqlite.prepare("UPDATE tender_progress SET shadow_matter = shadow_matter + ? WHERE owner_key = ?").run(shadowBonus, killer.expKey);
      } catch { /* shadow is a purse, never a gate on the kill */ }
    }
    // THE DROP TABLE, WHOLE (f327708): the four rolled
    // classes ride rolls the homeland's own module
    // makes; the spoken take is
    // drained and told in the room's tale, as the homeland
    // tells it to the Tender. A drop fault is logged and
    // never breaks the kill — the homeland's own wrapping.
    // THE LOOT TABLE FIX (2026-10-25): this silent road is
    // now the CAMPAIGN road's alone — while a campaign
    // runs. In a casual room (or a campaign adjourned)
    // the take springs into the shared Pack instead.
    if (room.campaign && !room.campaign.over) {
      try { rollFellDrops(killer.expKey, enemy.kind); }
      catch (e) { console.error("[drops] fell drop failed:", e); }
      for (const line of drainDropNotices(killer.expKey)) tell(room, line);
    }
    // AWOKIN XP: the felling pot, divided by damage where
    // the ledger stands; the felling Awokin alone where it
    // does not (a rune's springing, a riposte, thorn harm —
    // the roads that name no striker carry the ledger only,
    // as the homeland's tower volleys do).
    if (ledger && [...ledger.values()].some(w => w > 0)) {
      void grantDividedXpPot(XP_PER_ATTACK, ledger);
    } else if (killerUnit && typeof killerUnit.card.awokenId === "number") {
      void grantDividedXpPot(XP_PER_ATTACK, new Map([[killerUnit.card.awokenId, 1]]));
    }
  }
  // PROTECTION BANKING AT THE TABLE (Twelve #2 — the port
  // left the minutes uncarried for this bank): on hosted
  // land, every fell banks the land's bounty into the HOST's
  // lighthouse purse — the homeland's law for a kill on a
  // Tender's land (creditBattleKill: protection minutes
  // equal to the kind's armour bonus over 10), whoever's
  // hand struck it. The personal take above stays the
  // feller's own; the minutes are the land's — they are not
  // drops, energy or Shadow, and no host cut of any guest's
  // take is built here: none was ever ruled.
  if (room.hosted) {
    const bankBonus = enemyArmorBonus(enemy.kind);
    if (bankBonus > 0) {
      try {
        sqlite.prepare("UPDATE tender_progress SET protection_bank_ms = protection_bank_ms + ? WHERE owner_key = ?")
          .run(Math.round(bankBonus * 60000), room.hosted.ownerKey);
      } catch { /* the purse outlives a missed banking */ }
    }
  }
  if (room.campaign && !room.campaign.over) { campaignFell(room, enemy, killer, groundElement); return; }
  // THE SHARED TAKE (the loot table fix, Nigel, ruled
  // 2026-10-25 18:46): on the casual field the fell's
  // whole yield — the energy ladder (which replaces the
  // flat silent +3 the killer took before), the drizzle
  // when its roll falls (which replaces the killer's
  // silent drip), and the table's goods — springs out of
  // the dissipated dark and lands in the room's SHARED
  // Pack, whoever struck the blow. It flies to the
  // nearest Tender (the drop's visible moment, served
  // with the state), and any seated player may claim an
  // entry — or give it — by the bag. A drop fault is
  // logged and never breaks the kill.
  try {
    const drops = rollFellTake(enemy.kind, groundElement);
    if (drops.length) {
      landRoomPack(room, drops);
      const to = nearestTenderPoint(room, enemy.pos) ?? { ...enemy.pos };
      room.dropFx = [...(room.dropFx ?? []).filter(f => Date.now() - f.at < 3000),
        { id: `drop-${enemy.id}-${Date.now()}`, at: Date.now(), from: { ...enemy.pos }, to, drops }];
      tell(room, `The felled ${enemy.label} leaves behind: ${describeDrops(drops)} — gathered in the Pack.`);
    }
  } catch (e) { console.error("[drops] fell drop failed:", e); }
  if (killer && !killer.fallen) {
    // The Harvest (the Heart, 2026-10-18): when YOUR Awoken
    // fell the dark, the stars' fellHarvest clauses pay
    // their ✦ to the feller's own purse — a star clause's
    // settlement, not a drop: it pays as it always has,
    // whole, beside the Pack's gathered energy.
    if (opts.heartHarvest && killer.expKey) {
      const hv = heartEffects(killer.expKey).harvestAmount;
      if (hv !== 0) killer.energy = Math.max(0, Math.min(killer.maxEnergy + 10, killer.energy + hv));
    }
    void payBattleExp(room, killer, 2, "The dark pays for its felling.");
  }
}

/** Gather a casual fell's take into the room's shared
 *  Pack: like drops merge into standing entries, as the
 *  homeland pack gathers (drops.ts) — one entry per
 *  kind of thing, its count the sum of what fell. */
function landRoomPack(room: Room, drops: FellDrop[]): void {
  if (!room.pack) room.pack = [];
  for (const d of drops) {
    const key = `pack:${d.kind}:${d.itemKey ?? d.element ?? ""}`;
    const standing = room.pack.find(e => e.id === key);
    if (standing) standing.qty += d.qty;
    else room.pack.push({ id: key, kind: d.kind, itemKey: d.itemKey, element: d.element, name: dropDisplayName(d), qty: d.qty });
  }
}

/** The standing point of the Tender nearest a place —
 *  seated figures first, held (away) seats beside them;
 *  watchers and the storytender are no one's nearest
 *  Tender. The drop flies to her. */
function nearestTenderPoint(room: Room, from: Pt): Pt | null {
  const seated = [...room.players.values(), ...[...room.away.values()].map(h => h.player)]
    .filter(p => !p.watcher && !p.storytender);
  let best: Pt | null = null;
  let bestD = Infinity;
  for (const p of seated) {
    const pt = casterPointOf(p);
    if (!pt) continue;
    const d = Math.hypot(pt.x - from.x, pt.y - from.y);
    if (d < bestD) { bestD = d; best = pt; }
  }
  return best;
}

/** Land one Pack entry on a seated player (a claim, or
 *  a gift's landing): energy into her room purse under
 *  its standing cap, attunement through the pools' one
 *  writer, goods into her inventory under its caps.
 *  Returns a refusal in plain words, or null when the
 *  entry landed whole. The landing is proven before the
 *  entry is spent by the caller. */
function landPackEntryOn(room: Room, target: Player, entry: RoomPackEntry): string | null {
  if (entry.kind === "energy") {
    if (target.energy >= target.maxEnergy + 10) return `${target.name}'s energy stands full — the orb waits in the Pack.`;
    target.energy = Math.min(target.maxEnergy + 10, target.energy + entry.qty);
    return null;
  }
  if (!target.expKey) return "That seat holds no bound Tender — bind in the game, and the Pack can pay it.";
  if (entry.kind === "attunement") {
    void addAspectPoints(target.expKey, (entry.element ?? "root") as AttunementElement, entry.qty);
    return null;
  }
  if (!entry.itemKey) return "That drop names no good to carry.";
  if (!inventoryCanHold(target.expKey, entry.itemKey, entry.qty)) {
    return `${target.name}'s inventory cannot carry the ${entry.name} — a stack holds 100, and thirty stacks are all it holds.`;
  }
  const r = addToInventory(target.expKey, entry.itemKey, entry.qty);
  if (r.left > 0) return `${target.name}'s inventory cannot carry the ${entry.name}.`;
  return null;
}

// ── GROVES AND PASSIVE WALLS (Phase C) ────────────────────
/** One burst of the Springleaf's healing: the mended one's
 *  OWN element die, rolled once through the castHeal
 *  machinery's dice (FATE_DIE), applied hp-then-shield as
 *  Heal applies it. `half` halves the roll (min 1) — the
 *  saplings' measure. `binderBonus` is the Binder's company
 *  gift (bindingHealBonusFor, Recovery R7): the Springleaf
 *  is a Binding working, so a grove a Binder planted heals
 *  +4 more with every burst, the mother's and the
 *  saplings' alike — the bonus rides the heal's amount,
 *  after the sapling's halving, as Heal's +4 rides its
 *  dice. Returns the amount that truly landed. */
function groveBurstHeal(u: FieldUnit, half: boolean, binderBonus = 0): number {
  let amount = dN(FATE_DIE[u.card.element] ?? 6);
  if (half) amount = Math.max(1, Math.floor(amount / 2));
  amount += binderBonus;
  const toHp = Math.min(u.maxHp - u.hp, amount);
  u.hp += toHp;
  const toShield = Math.min(u.maxShield - u.shield, amount - toHp);
  u.shield += toShield;
  return toHp + toShield;
}
/** Every ally standing in a grove's glow: the caster's company
 *  and every seated Tender's — at the Table the party is the
 *  alliance, and the field holds no other light. */
function alliesInRadius(room: Room, centre: Pt, radiusPx: number): FieldUnit[] {
  return [...room.field.values()].filter(u => distPx(u.pos, centre) <= radiusPx);
}
/** The groves' tending, on the referee's tick (runRound):
 *  saplings root on their schedule (~1.6s apart) and burst a
 *  half heal as they root; every living grove mends its
 *  allies +1 hp per beat (its own lastMend stamp); groves
 *  past their expiry fade. The mother lingers 34s from the
 *  cast, each sapling 20s from its rooting. */
function processGroves(room: Room, now: number): void {
  // Sapling rootings due.
  for (const mother of [...room.workings]) {
    if (mother.kind !== "grove" || !mother.mother || !mother.saplingDue?.length) continue;
    while (mother.saplingDue.length && mother.saplingDue[0] <= now) {
      mother.saplingDue.shift();
      const pos = mother.saplingPos?.shift() ?? mother.pos ?? { x: 0, y: 0 };
      const radiusPx = (mother.radiusPx ?? 0) / 2;
      const sapling: Working = {
        id: randomUUID(), kind: "grove", root: mother.root, engine: "springleaf", nums: mother.nums,
        name: mother.name, hue: mother.hue, ownerKey: mother.ownerKey, ownerName: mother.ownerName,
        hex: nearestTileId(pos, boardOf(room)), hexA: null, hexB: null, hp: 0, maxHp: 0, pour: 0, stops: 0, charges: 0,
        pos: { ...pos }, radiusPx, expiresAt: now + 20_000, lastMend: now, mother: false,
      };
      room.workings.push(sapling);
      let mended = 0;
      const sapBinderBonus = bindingHealBonusFor(seatByKey(room, mother.ownerKey)?.classKey, seatByKey(room, mother.ownerKey)?.expKey);
      for (const u of alliesInRadius(room, pos, radiusPx)) mended += groveBurstHeal(u, true, sapBinderBonus);
      tell(room, `A sapling of ${mother.name} takes root — its first breath mends ${mended} among those standing in its glow.`);
    }
  }
  // The per-beat mend, and expiry.
  for (const g of [...room.workings]) {
    if (g.kind !== "grove") continue;
    if ((g.expiresAt ?? 0) <= now) {
      room.workings = room.workings.filter(w => w !== g);
      tell(room, `${g.name}'s grove fades — its glow was lent, not given.`);
      continue;
    }
    if (now - (g.lastMend ?? 0) >= BEAT_MS) {
      g.lastMend = now;
      if (g.pos && g.radiusPx) {
        // The per-beat mend is the grove's healing too: a
        // Binder's grove mends +4 more a breath (the
        // Binder's company, Recovery R7).
        const mendAmt = 1 + bindingHealBonusFor(seatByKey(room, g.ownerKey)?.classKey, seatByKey(room, g.ownerKey)?.expKey);
        for (const u of alliesInRadius(room, g.pos, g.radiusPx)) {
          if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + mendAmt);
        }
      }
    }
  }
}
/* ── THE NEW WORKINGS AT THE TABLE (Nigel, 2026-10-22;
 * seated 2026-10-23 — ported whole from the Proving Ground
 * under the porting law: counts, timings, motion and
 * behaviour unchanged).
 *  · BATS (spell, 5✦): the swarm flies the runic arrow's own
 *    road on this ground — its heading steered to its goal
 *    under the same turn clamp (3.6 rad/s), its speed checked
 *    as it closes (170–520 px/s by the page's own measure),
 *    wheeling on an orbit around the STRONGEST standing dark
 *    (orbit radius 46×26 px, turning 2.4 rad/s) and biting
 *    1d4 every 3 s when within 130 px of its quarry — past
 *    all armor, AC never consulted. Three bites over a fixed
 *    9 s; a fallen quarry sends it to the next strongest; an
 *    empty field sends it home to its caster, and reaching
 *    home (20 px) or the 9 s ends it.
 *  · HOLD RUNE (rune, 7✦): the rune forms over its target
 *    (33 slots × ~122 ms), and THE HOLD BEGINS AT THE CRASH'S
 *    FIRST STRIKE — the target stands pinned 3 s while the
 *    crash loops; then the working is spent. A target fallen
 *    before the crash takes the rune with it.
 *  · RUNE SHATTER (spell, 1✦): each piece is its own shot —
 *    d20 + the cast's bonus − 2 against the target's AC, 1
 *    damage a hit, fired in a straight shot at 700 px/s (the
 *    page's own flight reckoning, kept here as the shot's
 *    measure; the referee lands the harm as the piece lands).
 *    A tap looses three pieces; HELD, the stream runs on —
 *    1✦ a second, three pieces a second — until the held
 *    time is spent or the purse starves. */
export const BATS_LIFE_MS = 9000;
export const HOLD_RUNE_FORM_MS = 33 * 122;
export const HOLD_RUNE_HOLD_MS = 3000;
export const SHATTER_STREAM_PIECE_MS = 333;
export function shatterPieceHit(roll: number, bonus: number, ac: number): { total: number; hit: boolean } {
  const total = roll + bonus - 2;
  return { total, hit: roll === 20 || (roll !== 1 && total >= ac) };
}
function strongestDark(room: Room): EnemyUnit | null {
  let best: EnemyUnit | null = null;
  for (const e of room.dark.values()) if (!best || e.hp > best.hp) best = e;
  return best;
}
/** THE WITNESS'S KEEP AT THIS SEAT (the projectile
 * rendering fix, 2026-10-27): every struck blow is
 * witnessed. Four gates once dropped every strike past
 * the fortieth from the ledger — in a dense beat those
 * blows were struck but never served, so no seat ever
 * flew them. The gates are struck; the ledger keeps the
 * last TABLE_STRIKE_WITNESS_CAP blows inside the window
 * below — a bound no ruled-density beat can reach (a beat
 * resolves dozens of blows, not hundreds). The window
 * itself widens from 1200 ms to TABLE_STRIKE_WITNESS_MS:
 * a dark shot now flies 1584 ms and a batch's last shot
 * may start a stagger's span after its first, so the
 * witness must outlast the flying of what it witnessed —
 * a strike pruned before every seat has been served it
 * is a blow struck unseen. */
export const TABLE_STRIKE_WITNESS_CAP = 512;
export const TABLE_STRIKE_WITNESS_MS = 5000;
function witnessStrike(room: Room, s: Omit<Strike, "id">): void {
  room.strikes.push({ ...s, id: (room.strikeSeq = (room.strikeSeq ?? 0) + 1) });
  if (room.strikes.length > TABLE_STRIKE_WITNESS_CAP) room.strikes.splice(0, room.strikes.length - TABLE_STRIKE_WITNESS_CAP);
}
function fireShatterPiece(room: Room, caster: Player, from: Pt, aimHex: string): void {
  const aim = tileCenter(aimHex);
  if (!aim) return;
  const target = [...room.dark.values()].find(e => e.hex === aimHex) ?? null;
  const bonus = castModFor(caster.classKey, caster.tenderLevel, "spell");
  const ac = target ? target.armor : 10;
  const roll = dN(20);
  const { total, hit } = shatterPieceHit(roll, bonus, ac);
  witnessStrike(room, { at: Date.now(), from: roundPos(from), to: roundPos(aim), element: null, side: "light", hit, killed: !!(target && hit && target.hp <= 1), weapon: "shatter" });
  tell(room, `Rune Shatter — a piece flies: 🎲 ${roll} ${signedTerm(bonus)} − 2 (the Shatter's tax) = ${total} vs AC ${ac}${hit ? " — it strikes." : " — it glances away."}`);
  if (target && hit) {
    target.hp -= 1;
    if (target.hp <= 0) fellDark(room, target, caster);
  }
}
function processTransientWorkings(room: Room, now: number, dtSec: number): void {
  for (const w of [...room.workings]) {
    const caster = seatByKey(room, w.ownerKey) ?? null;
    if (w.engine === "bats") {
      if (!w.pos) { room.workings = room.workings.filter(x => x !== w); continue; }
      if (now - (w.bornAt ?? now) >= BATS_LIFE_MS) { room.workings = room.workings.filter(x => x !== w); continue; }
      let target = w.targetId ? room.dark.get(w.targetId) ?? null : null;
      if (!target) { target = strongestDark(room); w.targetId = target?.id ?? null; }
      let gx: number, gy: number, home = false;
      if (target) {
        const orbit = ((now - (w.bornAt ?? now)) / 1000) * 2.4 + (w.id.charCodeAt(0) % 7);
        gx = target.pos.x + Math.cos(orbit) * 46;
        gy = target.pos.y - 6 + Math.sin(orbit) * 26;
      } else if (caster?.pos) { gx = caster.pos.x; gy = caster.pos.y - 58; home = true; }
      else { room.workings = room.workings.filter(x => x !== w); continue; }
      const want = Math.atan2(gy - w.pos.y, gx - w.pos.x);
      let dh = want - (w.heading ?? -Math.PI / 2);
      while (dh > Math.PI) dh -= 2 * Math.PI;
      while (dh < -Math.PI) dh += 2 * Math.PI;
      const turn = 3.6 * dtSec;
      w.heading = (w.heading ?? -Math.PI / 2) + Math.max(-turn, Math.min(turn, dh));
      const gd = Math.hypot(gx - w.pos.x, gy - w.pos.y);
      const step = Math.max(170, Math.min(520, gd * 2.6)) * dtSec;
      w.pos = { x: w.pos.x + Math.cos(w.heading) * step, y: w.pos.y + Math.sin(w.heading) * step };
      if (home && Math.hypot(w.pos.x - gx, w.pos.y - gy) < 20) { room.workings = room.workings.filter(x => x !== w); continue; }
      if (target && (w.bites ?? 0) < 3 && now >= (w.nextBiteAt ?? Infinity)) {
        if (Math.hypot(w.pos.x - target.pos.x, w.pos.y - target.pos.y) < 130) {
          w.bites = (w.bites ?? 0) + 1;
          w.nextBiteAt = (w.nextBiteAt ?? now) + 3000;
          const dmg = dN(4);
          target.hp -= dmg;
          tell(room, `Bats — bite ${w.bites} of 3: 1d4 = ${dmg}, past all armor (AC never consulted).`);
          if (target.hp <= 0) { fellDark(room, target, caster); w.targetId = null; }
        }
      }
      continue;
    }
    if (w.engine === "holdrune") {
      const target = w.targetId ? room.dark.get(w.targetId) ?? null : null;
      if (!target) { room.workings = room.workings.filter(x => x !== w); continue; }
      w.hex = target.hex;
      w.pos = { ...target.pos };
      if (!w.struckAt) {
        if (now - (w.bornAt ?? now) >= HOLD_RUNE_FORM_MS) {
          w.struckAt = now;
          w.holdUntil = now + HOLD_RUNE_HOLD_MS;
          target.pinnedUntil = Math.max(target.pinnedUntil ?? 0, w.holdUntil);
          tell(room, "Hold Rune — the crash lands: the hold begins (3 s), and the runes keep falling while it holds.");
        }
        continue;
      }
      if (now >= (w.holdUntil ?? 0)) room.workings = room.workings.filter(x => x !== w);
      continue;
    }
    if (w.engine === "shatter") {
      const until = w.streamUntil ?? 0;
      if (!caster) { room.workings = room.workings.filter(x => x !== w); continue; }
      let starved = false;
      while ((w.nextChargeAt ?? Infinity) <= Math.min(now, until)) {
        if (!chargePurse(room, caster, 1)) { starved = true; tell(room, "Rune Shatter — the stream starves: no ✦ left."); break; }
        w.nextChargeAt = (w.nextChargeAt ?? now) + 1000;
        tell(room, "Rune Shatter — the held stream drinks 1 ✦ for its second.");
      }
      if (!starved) {
        const from = caster.pos ?? w.pos ?? { x: 0, y: 0 };
        while ((w.nextPieceAt ?? Infinity) <= Math.min(now, until)) {
          w.nextPieceAt = (w.nextPieceAt ?? now) + SHATTER_STREAM_PIECE_MS;
          if (w.hex) fireShatterPiece(room, caster, { x: from.x, y: from.y - 58 }, w.hex);
        }
      }
      if (starved || now >= until) room.workings = room.workings.filter(x => x !== w);
      continue;
    }
  }
}
/** PASSIVE WALLS (Phase C): a standing Awokin of stone or
 *  root raises walls around the caster on the edges of its
 *  derived hex — passive ward workings whose HP is the
 *  holding rating (hpForCast) at the unit's level: the Seal's
 *  rating for stone, the Trees' for root, the hue the unit's
 *  own element. Maintained on the referee's tick: a broken
 *  edge re-raises ~2.8s later while the unit stands; a real
 *  cast ward on an edge wins and the passive skips it; when
 *  the unit no longer stands on the edge, the wall comes down.
 *  HOW THEY BLOCK — plainly: cast wards at the Table do NOT
 *  block movement anywhere (the dark's steering in integrate
 *  never reads workings); the one interaction the written
 *  light has with a blow is the strike-side answer in
 *  blowOnce (the Seal stops, the Trees absorb, across the
 *  edge between the striker's hex and the victim's). Passive
 *  walls ride THAT interaction, in blowOnce below. */
function maintainPassiveWalls(room: Room, now: number): void {
  room.passiveRearm ??= new Map();
  const desired = new Map<string, { unit: FieldUnit; hexA: string; hexB: string }>();
  for (const u of standingUnits(room)) {
    if (u.card.element !== "stone" && u.card.element !== "root") continue;
    for (const nb of neighborsOf(u.hex, boardOf(room))) {
      const key = edgeKeyOf(u.hex, nb);
      if (!desired.has(key)) desired.set(key, { unit: u, hexA: u.hex, hexB: nb });
    }
  }
  // Walls whose sustaining ground is gone come down.
  room.workings = room.workings.filter(w => {
    if (w.engine !== "passive") return true;
    const d = desired.get(edgeKeyOf(w.hexA ?? "", w.hexB ?? ""));
    return !!d && d.unit.ownerKey === w.ownerKey && w.sustainer === unitKeyOf(d.unit);
  });
  // Missing walls rise.
  for (const [key, d] of desired) {
    const onEdge = room.workings.filter(w => w.kind === "ward" && edgeKeyOf(w.hexA ?? "", w.hexB ?? "") === key);
    if (onEdge.some(w => w.engine !== "passive")) continue; // a real cast ward holds this edge — it wins
    if (onEdge.length) continue; // a passive already stands here
    const rearmKey = `${key}|${d.unit.ownerKey}`;
    if (now < (room.passiveRearm.get(rearmKey) ?? 0)) continue;
    const rootKey = d.unit.card.element === "stone" ? "seal" : "trees";
    const hpDef = spellByKey(rootKey);
    if (!hpDef) continue;
    const hp = hpForCast(hpDef, d.unit.card.level ?? 1, 0, false);
    room.workings.push({
      id: randomUUID(), kind: "ward", root: rootKey, engine: "passive", nums: { ...hpDef.numbers },
      name: d.unit.card.element === "stone" ? "Stone Wall" : "Root Wall", hue: d.unit.card.element,
      ownerKey: d.unit.ownerKey, ownerName: d.unit.ownerName, hex: null, hexA: d.hexA, hexB: d.hexB,
      hp, maxHp: hp, pour: 0, stops: 0, charges: 0, sustainer: unitKeyOf(d.unit),
    });
  }
}

/** DEFENCE WORKS (the Table battle port — Twelve #1,
 *  2026-10-25): the homeland's defence stance, whole. A
 *  standing Awokin under the DEFEND order raises her work
 *  when the dark comes within her reach + 2.5 hexes — the
 *  homeland's engage measure — facing the nearest dark:
 *  ROOT raises a BRAMBLE (one true node per worn part, each
 *  node's health her own full health, standing 0.8 of a hex
 *  ahead of her; three motes at each node's fringe, born
 *  with the node, each mote's health the node's), STONE
 *  raises a ROCKWALL (min(6, 3 + her level ÷ 3) stones at
 *  the homeland's level health, one hex ahead). Nodes stand
 *  spaced 0.55 of a hex along the line across her facing.
 *  The work lives while she stands in defence: she falls,
 *  is recalled, or leaves the order, and it falls with her —
 *  the homeland's prune law. (The Table's passive edge
 *  walls above are this room's older furniture and stand
 *  untouched beside it.) */
const DEFENCE_WORK_ENGAGE = 2.5;
const WALL_HACK_DMG = 1;
const BRAMBLE_MOTES_PER_NODE = 3;
const BRAMBLE_MOTE_CAP = 12;
const BRAMBLE_MOTE_FRINGE = 0.5;
const BRAMBLE_MOTE_SPREAD_STEP = 0.55;
const BRAMBLE_MOTE_SPREAD_COST = 10;

function maintainDefenceWorks(room: Room, now: number): void {
  // The prune: a work whose defender no longer stands in
  // defence comes down; a work whose nodes are all dead is
  // gone. The working's served health is its living sum.
  room.workings = room.workings.filter(w => {
    if (w.engine !== "bramble" && w.engine !== "rockwall") return true;
    const unit = [...room.field.values()].find(u => unitKeyOf(u) === w.sustainer);
    if (!unit || !unitStanding(room, unit) || unit.stance !== "defense") return false;
    w.nodes = (w.nodes ?? []).filter(n => n.hp > 0);
    if (w.nodes.length === 0) return false;
    w.hp = w.nodes.reduce((a, n) => a + n.hp, 0);
    return true;
  });
  // The raise.
  for (const unit of standingUnits(room)) {
    if (unit.stance !== "defense") continue;
    if (isMoving(unit)) continue;
    const el = unit.card.element;
    if (el !== "stone" && el !== "root") continue;
    if (room.workings.some(w => (w.engine === "bramble" || w.engine === "rockwall") && w.sustainer === unitKeyOf(unit))) continue;
    const engagePx = columnPx((ELEMENT_REACH[el] ?? 2) + DEFENCE_WORK_ENGAGE);
    let near: EnemyUnit | null = null;
    let nd = Infinity;
    for (const e of room.dark.values()) {
      const d = distPx(unit.pos, e.pos);
      if (d < nd) { nd = d; near = e; }
    }
    if (!near || nd > engagePx) continue;
    const fx = near.pos.x - unit.pos.x;
    const fy = near.pos.y - unit.pos.y;
    const fl = Math.hypot(fx, fy) || 1;
    const dir = { x: fx / fl, y: fy / fl };
    const perp = { x: -dir.y, y: dir.x };
    const level = unit.card.level ?? 1;
    const nodes: NonNullable<Working["nodes"]> = [];
    if (el === "stone") {
      const count = Math.min(6, 3 + Math.floor(level / 3));
      const hpEach = rockWallHpForLevel(level);
      const cx = unit.pos.x + dir.x * 69;
      const cy = unit.pos.y + dir.y * 69;
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * 0.55 * 69;
        nodes.push({ x: cx + perp.x * off, y: cy + perp.y * off, hp: hpEach, maxHp: hpEach, born: now, bank: 0 });
      }
    } else {
      const count = Math.max(1, partsOf(unit.card).length || 4);
      const hpEach = unit.maxHp;
      const cx = unit.pos.x + dir.x * 0.8 * 69;
      const cy = unit.pos.y + dir.y * 0.8 * 69;
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * 0.55 * 69;
        const nx = cx + perp.x * off;
        const ny = cy + perp.y * off;
        nodes.push({ x: nx, y: ny, hp: hpEach, maxHp: hpEach, born: now, bank: 0 });
        for (let k = 0; k < BRAMBLE_MOTES_PER_NODE; k++) {
          const a = (k / BRAMBLE_MOTES_PER_NODE) * Math.PI * 2 + i * 0.9;
          nodes.push({
            x: nx + Math.cos(a) * BRAMBLE_MOTE_FRINGE * 69, y: ny + Math.sin(a) * BRAMBLE_MOTE_FRINGE * 69,
            hp: hpEach, maxHp: hpEach, mote: 1, px: nx, py: ny, born: now, bank: 0,
          });
        }
      }
    }
    const total = nodes.reduce((a, n) => a + n.hp, 0);
    room.workings.push({
      id: randomUUID(), kind: "ward", root: el === "root" ? "bramble" : "rockwall", engine: el === "root" ? "bramble" : "rockwall",
      nums: {}, name: el === "root" ? "Bramble" : "Rockwall", hue: el,
      ownerKey: unit.ownerKey, ownerName: unit.ownerName, hex: unit.hex, hexA: null, hexB: null,
      hp: total, maxHp: total, pour: 0, stops: 0, charges: 0, sustainer: unitKeyOf(unit), nodes,
    });
    tell(room, el === "root"
      ? `🌿 ${unit.card.name} raises a bramble in defence — the thicket stands while she does.`
      : `🪨 ${unit.card.name} raises a rockwall in defence — the stones stand while she does.`);
  }
}

/** WATERING AT THE TABLE (the battle port — Twelve #1):
 *  the homeland's loop, whole. A Tide hand with no dark in
 *  reach spends her ordinary strike on the nearest living
 *  bramble mote in reach: the harm is her parts' fate dice
 *  plus their powers (no d20, no crit — a mote has no AC),
 *  with the standing Standard and Beacon bonuses a strike
 *  of hers would carry; the harm BANKS on the mote, and
 *  every full 10 banked spreads a new mote 0.55 of a hex
 *  further along the mote's parent ray — if the ground is
 *  there to hold it — chaining within one strike, up to 12
 *  living motes on the work. Returns true when she watered
 *  (her cadence is spent). The Table's field is one
 *  alliance: any standing bramble may be watered, and the
 *  bank and spread land in the work itself, whoever raised
 *  it. No watchtower bonus rides — the Table keeps no
 *  watchtowers. */
function waterMoteAtTable(room: Room, unit: FieldUnit, now: number): boolean {
  const reachPx = columnPx(ELEMENT_REACH[unit.card.element] ?? 2);
  let work: Working | null = null;
  let mote: NonNullable<Working["nodes"]>[number] | null = null;
  let bd = Infinity;
  for (const w of room.workings) {
    if (w.engine !== "bramble" || !w.nodes) continue;
    for (const n of w.nodes) {
      if (!n.mote || n.hp <= 0) continue;
      const d = distPx(unit.pos, n);
      if (d <= reachPx && d < bd) { bd = d; work = w; mote = n; }
    }
  }
  if (!work || !mote) return false;
  const parts = partsOf(unit.card);
  let raw = 0;
  if (parts.length) {
    for (const p of parts) raw += dN(FATE_DIE[p.element] ?? 6) + (p.power ?? 0);
  } else {
    raw += dN(FATE_DIE[unit.card.element] ?? 6) + (unit.card.power ?? 0);
  }
  const seat = seatByKey(room, unit.ownerKey);
  const myEff = workingEffects(seat?.expKey);
  const moteHex = nearestTileId({ x: mote.x, y: mote.y }, boardOf(room));
  const stdWard = room.workings.find(w => w.engine === "standard" && w.ownerKey === unit.ownerKey &&
    (w.hexA === moteHex || w.hexB === moteHex
      || (myEff.bannerReach && ((w.hexA && neighborsOf(w.hexA, boardOf(room)).includes(unit.hex)) || (w.hexB && neighborsOf(w.hexB, boardOf(room)).includes(unit.hex))))));
  const bcnWard = room.workings.find(w => {
    if (w.engine !== "beacon") return false;
    const oEff = workingEffects(seatByKey(room, w.ownerKey)?.expKey);
    const rings = (oEff.brightPillar ? 1 : 0) + (oEff.fallingLight ? 1 : 0);
    if (!beaconReach(w, rings, boardOf(room)).has(moteHex)) return false;
    return w.ownerKey === unit.ownerKey || oEff.brightPillar;
  });
  raw += (stdWard ? (stdWard.nums.strikeBonus ?? 1) : 0) + (bcnWard ? (bcnWard.nums.darkBonus ?? 1) : 0);
  mote.bank = (mote.bank ?? 0) + raw;
  // The watering is witnessed as a strike is (the referee's
  // witness lives inside runRound; the record is written
  // here in its exact shape).
  witnessStrike(room, { at: now, from: roundPos(unit.pos), to: roundPos({ x: mote.x, y: mote.y }), element: "tide", side: "light", hit: true, killed: false, weapon: null, level: Math.max(1, unit.card.level ?? 1), pace: marchSecondsPerHexFor(unit.card) });
  const livingMotes = () => (work!.nodes ?? []).filter(n => n.mote && n.hp > 0).length;
  while ((mote.bank ?? 0) >= BRAMBLE_MOTE_SPREAD_COST && livingMotes() < BRAMBLE_MOTE_CAP) {
    const parent = { x: mote.px ?? unit.pos.x, y: mote.py ?? unit.pos.y };
    let dir = { x: mote.x - parent.x, y: mote.y - parent.y };
    let len = Math.hypot(dir.x, dir.y);
    if (len < 1) { dir = { x: mote.x - unit.pos.x, y: mote.y - unit.pos.y }; len = Math.hypot(dir.x, dir.y); }
    if (len < 1) break;
    const step = BRAMBLE_MOTE_SPREAD_STEP * 69;
    const pt = { x: mote.x + (dir.x / len) * step, y: mote.y + (dir.y / len) * step };
    const centre = tileCenter(nearestTileId(pt, boardOf(room)));
    if (!centre || distPx(pt, centre) > 69) break; // no ground there — nothing is spent
    mote.bank -= BRAMBLE_MOTE_SPREAD_COST;
    work.nodes!.push({ x: pt.x, y: pt.y, hp: mote.maxHp, maxHp: mote.maxHp, mote: 1, px: parent.x, py: parent.y, born: now, bank: 0 });
  }
  return true;
}

/** THE SEED'S FEEDING AT THE TABLE (the battle port —
 *  Twelve #1): the homeland's feeding, whole. Every seat
 *  PRESENT in the room (stepped-away seats sit in
 *  room.away and are not reckoned — presence is the law)
 *  whose own figure's hex IS the seed tile feeds it from
 *  her purse — the campaign bank while a seeded campaign
 *  lives, else her own energy, purseOf's precedence — at
 *  HER OWN RATE (the homeland's one helper: five a
 *  minute, his ruling of 11:42, plus half a point per
 *  point of her summoning power, his ruling of 11:51),
 *  settled on the room's pulse. THE COMPANY DRAW IS
 *  STRUCK (Nigel, 2026-10-25 12:19: "Feeding is only the
 *  Tender on the hex"): the port's first shape — company
 *  within two rings feeding at the upkeep's rate — stood
 *  here half a day; no Awoken's presence at any distance
 *  feeds the seed now, on this ground as on the homeland.
 *  FEEDING IS ONLINE ONLY (his ruling of 12:18): the
 *  anchor walks at every reckoning and a span past the
 *  presence gap banks nothing. THE GROUND ANSWERS
 *  HER ARRIVAL, as on the homeland (Nigel, 2026-10-25
 *  11:48): a seat standing on the seed's tile while that
 *  tile is cursed purifies the tile in the same pulse —
 *  instantly, the one hex, through purifyTile (the choke
 *  point, so a hosted land persists the turn) — not
 *  gated on the purse paying. (The Table's glide law
 *  still refuses the seed's tile as a glide's END — the
 *  movement law is untouched; the settlement honors her
 *  standing whenever her hex is the seed's, as the
 *  integrator derives it from where she stands.) The
 *  anchor walks at every reckoning and a
 *  gap past five minutes banks nothing, exactly as the
 *  homeland settles it; unpayable credit never banks past
 *  a point. A rise purifies the seed's six neighbours at
 *  level 2 (neutral ground, the homeland's birthright) and
 *  stands the protection at level 3 — darkGround below
 *  births nothing within one ring of a level-3 seed.
 *  Returns true when the seed's state changed. */
const SEED_FEED_GAP_MS = 5 * 60 * 1000;
function settleTableSeedFeeding(room: Room): boolean {
  const now = Date.now();
  let changed = false;
  for (const seat of room.players.values()) {
    if (seat.watcher || seat.storytender) continue;
    // HER ARRIVAL PURIFIES THE SEED'S HEX (Nigel,
    // 2026-10-25 11:48): a seat whose figure stands on
    // the seed's tile turns that tile in this same pulse
    // if it lies cursed — before the draw's reckoning,
    // and whether or not the draw can pay.
    if (seat.hex === SEED_TILE) {
      const seedTile = room.map.get(SEED_TILE);
      if (seedTile?.cursed) { purifyTile(room, seedTile, "root"); changed = true; }
    }
    if (seat.seedFeedAnchorAt == null) { seat.seedFeedAnchorAt = now; seat.seedFeedCredit = seat.seedFeedCredit ?? 0; continue; }
    const elapsed = now - seat.seedFeedAnchorAt;
    seat.seedFeedAnchorAt = now;
    if (elapsed <= 0 || elapsed > SEED_FEED_GAP_MS) continue;
    // THE ONE FEEDING TEST, as on the homeland: the
    // seat's own figure stands on the seed's tile. Her
    // company feeds nothing, at any distance (the strike
    // of 2026-10-25 12:19, recorded in the header above).
    const rate = seat.hex === SEED_TILE ? tenderStandingFeedRateFor(seat.expKey, seat.tenderLevel, seat.classKey) : 0;
    if (rate <= 0) continue;
    let credit = (seat.seedFeedCredit ?? 0) + (elapsed / 60000) * rate;
    const take = Math.min(Math.floor(credit), Math.floor(purseOf(room, seat)));
    if (take > 0) {
      let spent = false;
      if (room.campaign && !room.campaign.over && room.campaign.seeded) {
        if (room.campaign.bank >= take) { room.campaign.bank -= take; spent = true; }
      } else if (seat.energy >= take) { seat.energy -= take; spent = true; }
      if (spent) {
        credit -= take;
        room.seedGrowth.fedEnergy += take;
        changed = true;
        const prevLevel = room.seedGrowth.level;
        const level = Math.max(prevLevel, seedLevelForFed(room.seedGrowth.fedEnergy));
        if (level > prevLevel) {
          room.seedGrowth.level = level;
          const stage = seedStageForLevel(level);
          tell(room, `⭐ The star-seed grows — it stands now a ${stage === "sapling" ? "Sapling" : stage === "beacon" ? "Beacon" : "Bastion"} of Light, raised by feeding alone.`);
          // The Sapling's birthright fires whenever the
          // rise CROSSES level 2 — a rich purse can carry a
          // seed from Starseed to Beacon in one settling,
          // and the ring's purification is not skipped.
          if (prevLevel < 2 && level >= 2) {
            for (const id of neighborsOf(SEED_TILE)) {
              const t = room.map.get(id);
              if (t && t.cursed) purifyTile(room, t, "root");
            }
          }
          if (level === 3) tell(room, "⭐ The Beacon's light stands guard — no dark will be born on the ground around the seed.");
        }
      }
    }
    if (credit >= 2) credit = 1.999;
    seat.seedFeedCredit = credit;
  }
  return changed;
}

// ── THE CAMPAIGN (Phase B, 2026-10-18) ───────────────────
// The Harvest economy and the Storytender's instruments.
// Tuning named where the design left it open (§8): the
// recast multiplier doubles per dissipation (capped ×32);
// the harvest a felled dark pays is its power ×2 plus a
// share of its hardiness; stakes are each seat's whole
// sitting energy, poured in entire.

function freshCampaign(): CampaignState {
  return {
    bank: 0, bankStart: 0, seeded: false, reserve: [], deals: 0,
    stage: null, skyNote: null, over: null, recasts: {}, storytenderName: null,
    storytellerKey: null, panelAccess: [], lastDice: null, backdrop: null, veils: {}, propsPool: [],
  };
}

/** Adjournment: a campaign is a bloodline, not a match — its
 *  state rests in ui_config until the room is opened again. */
function saveCampaign(room: Room): void {
  if (!room.campaign) return;
  try {
    const snap = {
      ...room.campaign,
      tale: room.tale.slice(-100),
      wave: room.battle.wave,
      // THE STARSEED'S GROWTH rides the campaign's rest
      // (the battle port, Twelve #1): a campaign seed fed to
      // a stage keeps it between sittings.
      seedGrowth: room.seedGrowth,
      // THE HELD DEAL rides the rest beside it (2026-10-25):
      // dark the Storytender dealt that has not yet stood
      // is still dealt when the room opens again.
      pendingDark: room.pendingDark ?? [],
      // THE DM's LIGHT OVERRIDES ride the rest too
      // (2026-10-26): the light the Storytender set by hand
      // is the campaign land's state, and rests as it does.
      lightOverrides: room.lightOverrides ? [...room.lightOverrides.entries()] : [],
      // THE LAID LAND rides the rest beside them (Build 2):
      // the board the storyteller built hex by hex is the
      // campaign's own ground, and stands again when the
      // room reopens.
      tile3d: room.tile3d ? [...room.tile3d.entries()] : [],
      bld3d: room.bld3d ? [...room.bld3d.entries()] : [],
      props3d: room.props3d ? [...room.props3d.entries()] : [],
    };
    sqlite.prepare("INSERT INTO ui_config (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
      .run(`table.campaign.${room.id}`, JSON.stringify(snap), Date.now());
  } catch { /* an unsaved adjournment loses the rest, never the room */ }
}

function loadCampaign(id: string): CampaignState {
  const c = freshCampaign();
  try {
    const row = sqlite.prepare("SELECT value FROM ui_config WHERE key = ?").get(`table.campaign.${id}`) as { value: string } | undefined;
    if (!row) return c;
    const snap = JSON.parse(row.value);
    if (snap && typeof snap === "object" && !snap.over) {
      Object.assign(c, snap);
      delete (c as any).tale;
      delete (c as any).wave;
      // The laid land is the ROOM's state, not the
      // campaign's own body — restoreCampaignTale reads it
      // off the same snapshot into the room (Build 2).
      delete (c as any).tile3d;
      delete (c as any).bld3d;
      delete (c as any).props3d;
      c.backdrop = typeof c.backdrop === "string" && c.backdrop in BOARD_BACKDROPS ? c.backdrop : null;
      c.veils = c.veils && typeof c.veils === "object" ? Object.fromEntries(Object.entries(c.veils).filter(([, v]) => typeof v === "number" && v > 0 && v <= 1)) : {};
      c.propsPool = Array.isArray(c.propsPool) ? c.propsPool.filter((e: any) => e && typeof e.key === "string" && typeof e.name === "string" && typeof e.objText === "string" && e.objText.length <= PROP3D_OBJ_CAP).slice(0, 12) : [];
      // The seed's growth is the ROOM's state, not the
      // campaign's own body — restoreCampaignTale reads it
      // off the same snapshot into the room.
      delete (c as any).seedGrowth;
      c.reserve = Array.isArray(c.reserve) ? c.reserve.filter(k => k in ENEMY_STATS) : [];
    }
    // THE SEAT UNDER THE NEW LAW (Build 1): rests written
    // before the claim-by-button law carry a name but no
    // holder's key. The seat stands unclaimed until it is
    // claimed in the room — a stale name never holds it.
    c.storytellerKey = typeof c.storytellerKey === "string" ? c.storytellerKey : null;
    c.panelAccess = Array.isArray(c.panelAccess) ? c.panelAccess.filter(k => typeof k === "string") : [];
    if (!c.storytellerKey) c.storytenderName = null;
  } catch { /* a corrupt rest is a fresh campaign */ }
  return c;
}

function clearCampaignSave(id: string): void {
  try { sqlite.prepare("DELETE FROM ui_config WHERE key = ?").run(`table.campaign.${id}`); } catch {}
}

/** The adjourned tale and wave ride back into a reopened room. */
function restoreCampaignTale(room: Room): void {
  try {
    const row = sqlite.prepare("SELECT value FROM ui_config WHERE key = ?").get(`table.campaign.${room.id}`) as { value: string } | undefined;
    if (!row) return;
    const snap = JSON.parse(row.value);
    if (snap && !snap.over) {
      if (Array.isArray(snap.tale) && room.tale.length === 0) room.tale = snap.tale;
      if (typeof snap.wave === "number") room.battle.wave = snap.wave;
      if (snap.seedGrowth && typeof snap.seedGrowth.level === "number" && typeof snap.seedGrowth.fedEnergy === "number") {
        room.seedGrowth = { level: Math.max(1, Math.min(4, snap.seedGrowth.level)), fedEnergy: Math.max(0, snap.seedGrowth.fedEnergy) };
      }
      if (Array.isArray(snap.pendingDark)) {
        room.pendingDark = snap.pendingDark.filter((f: any) => f && typeof f.kind === "string" && f.kind in ENEMY_STATS && typeof f.hp === "number");
      }
      if (Array.isArray(snap.lightOverrides)) {
        room.lightOverrides = new Map(
          snap.lightOverrides.filter((e: any) => Array.isArray(e) && typeof e[0] === "string" && [LIGHT_DARK, LIGHT_FAINT, LIGHT_FIGHTING].includes(e[1])) as [string, number][],
        );
      }
      // THE LAID LAND stands again (Build 2): the room's
      // map is dealt fresh — born cursed entire — so a hex
      // the storyteller laid land on is held back again
      // here: the placement IS the holding, by the law that
      // a placed tile holds the curse back on its hex.
      if (Array.isArray(snap.tile3d)) {
        room.tile3d = new Map(
          snap.tile3d.filter((e: any) => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string" && e[1] in TILE3D_POOL) as [string, string][],
        );
        for (const hex of room.tile3d.keys()) {
          const t = room.map.get(hex);
          if (t) { t.cursed = false; t.curseHp = 0; }
        }
      }
      if (Array.isArray(snap.bld3d)) {
        room.bld3d = new Map(
          snap.bld3d.filter((e: any) => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string" && e[1] in BLD3D_PIECES) as [string, string][],
        );
      }
      if (Array.isArray(snap.props3d)) {
        const poolKeys = new Set([...(room.campaign?.propsPool ?? []).map(e => e.key), PROP3D_BUILTIN]);
        room.props3d = new Map(
          snap.props3d.filter((e: any) => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string" && poolKeys.has(e[1])) as [string, string][],
        );
      }
    }
  } catch {}
}

/** The purse a cast draws on: in a living campaign, the bank;
 *  otherwise the seat's own energy. (A bastion's pool keeps
 *  its own older law, handled at its own charge site.) */
function purseOf(room: Room, player: Player): number {
  if (room.campaign && !room.campaign.over && room.campaign.seeded) return room.campaign.bank;
  return player.energy;
}

function chargePurse(room: Room, player: Player, cost: number): boolean {
  if (room.campaign && !room.campaign.over && room.campaign.seeded) {
    if (room.campaign.bank < cost) return false;
    room.campaign.bank -= cost;
    return true;
  }
  if (player.energy < cost) return false;
  player.energy -= cost;
  return true;
}

function purseName(room: Room): string {
  return room.campaign && !room.campaign.over && room.campaign.seeded ? "the bank" : "you";
}

/** A refund to the purse a charge came from — the bank in
 *  a seeded campaign, else the seat's own energy (capped
 *  as every Table gain is capped, at max + 10). */
function refundPurse(room: Room, player: Player, amount: number): void {
  if (amount <= 0) return;
  if (room.campaign && !room.campaign.over && room.campaign.seeded) {
    room.campaign.bank += amount;
    return;
  }
  player.energy = Math.min(player.maxEnergy + 10, player.energy + amount);
}

/** MISCAS​T MERCY — THE STAR'S (the zodiac clause wi_a2,
 *  Recovery #1): "25% of the energy spent on a miscast
 *  returns." Read as the holder's mercy sum — a percent —
 *  of what the fizzled cast SPENT (the price actually
 *  charged, after Steady Attention and Second Wall have
 *  had their say), floored, returned to the same purse.
 *  This is the ZODIAC clause only: the Witch's own
 *  miscast gift is a separate law (Recovery #8) and is
 *  NOT added here. A holder without the star is refunded
 *  nothing — a fizzle spends, as it always has. */
function mercyRefund(room: Room, player: Player, spent: number): void {
  if (!player.expKey || spent <= 0) return;
  const pct = fxSum(player.expKey, "mercy");
  if (pct <= 0) return;
  const back = Math.floor(spent * pct / 100);
  if (back <= 0) return;
  refundPurse(room, player, back);
  tell(room, `Mercy rides ${player.name}'s unravelled cast — ✦${back} of the spent price returns.`);
}

/** The recast law: a dissipated Awokin's return costs its
 *  base × 2 per dissipation this campaign (capped at ×32) —
 *  early mercy is cheap; deep in a long campaign, each return
 *  devours a fortune (TABLE-DESIGN §4.3). */
function recastCount(room: Room, playerKey: string, cardId: string): number {
  return room.campaign?.recasts[playerKey]?.[cardId] ?? 0;
}

function castCost(room: Room, player: Player, card: TableCard): number {
  const base = Math.max(1, card.power);
  if (!room.campaign || room.campaign.over) return base;
  return base * 2 ** Math.min(recastCount(room, player.key, card.id), 5);
}

function noteDissipation(room: Room, unit: FieldUnit): void {
  if (!room.campaign || room.campaign.over) return;
  const byCard = room.campaign.recasts[unit.ownerKey] ??= {};
  byCard[unit.card.id] = (byCard[unit.card.id] ?? 0) + 1;
}

/** What a felled dark pays the bank, and the XP that flows
 *  with it — split among the seats whose Awoken stand in
 *  this Unraveling: the bench does not level on the line's
 *  work (§4.3). */
function campaignFell(room: Room, enemy: EnemyUnit, _killer: Player | null, groundElement: string | null = null): void {
  const c = room.campaign;
  if (!c || c.over) return;
  const harvest = Math.max(1, enemy.power * 2 + Math.floor(enemy.maxHp / 5));
  c.bank += harvest;
  const standingKeys = [...new Set([...room.field.values()].map(u => u.ownerKey))];
  const seats = standingKeys
    .map(k => seatByKey(room, k))
    .filter((p): p is Player => !!p && !p.fallen && !p.storytender);
  if (seats.length) {
    const share = Math.max(1, Math.floor(harvest / seats.length));
    for (const s of seats) void payBattleExp(room, s, share, "The Harvest divides among the standing.");
    // THE FELL DRIP (Nigel, 2026-10-20): as the Harvest's
    // EXP divides among the standing, so the fell's drip is
    // rolled for each standing Tender's pools — the bench
    // catches nothing, as it levels on nothing.
    for (const s of seats) if (s.expKey) void payFellDrip(s.expKey, groundElement);
  }
  tell(room, `The ${enemy.label}'s light is harvested — ✦${harvest} joins the bank (✦${c.bank}).`);
}

/** The bank is seeded once, at the campaign's first dealing:
 *  every seated Tender's sitting energy pours into one pot. */
function seedBankIfNeeded(room: Room): void {
  const c = room.campaign;
  if (!c || c.seeded || c.over) return;
  let total = 0;
  for (const p of room.players.values()) {
    if (p.watcher || p.storytender) continue;
    total += p.energy;
    p.energy = 0;
  }
  c.bank = total;
  c.bankStart = total;
  c.seeded = true;
  tell(room, `The stakes are poured into one bank — ✦${total} of pooled light. What the dark yields joins it; what you cast draws from it; what remains when you turn home divides evenly among you.`);
}

/** A campaign ends two ways. BY CHOICE (the Storytender's
 *  word, or the players' when no Storytender sits): the
 *  leftover divides equally among the seated Tenders.
 *  BY THE FALL: the dark took the star-seed — no division;
 *  the enemy holds the light, and the campaign closes by
 *  its right (§4.4). */
function endCampaign(room: Room, how: "ended" | "fallen"): void {
  const c = room.campaign;
  if (!c || c.over) return;
  c.over = how;
  endBattle(room);
  room.dark.clear();
  // The campaign's held deal goes with its tale: dark the
  // Storytender dealt that never stood is un-dealt by the
  // ending, as the standing dark is cleared.
  room.pendingDark = [];
  // The campaign's end is a battle end (build 2): fielded
  // Awokin outside their Tender's party truly dissipate.
  dissipateFieldedNonParty(room);
  if (how === "ended") {
    const seats = [...room.players.values()].filter(p => !p.watcher && !p.storytender);
    const share = seats.length ? Math.floor(c.bank / seats.length) : 0;
    for (const p of seats) p.energy += share;
    tell(room, share > 0
      ? `The campaign turns home. The bank's remaining ✦${c.bank} divides evenly — ✦${share} to each Tender still seated. The instance collapses; the growth goes home with you.`
      : "The campaign turns home. The bank stands empty — what was gathered was spent in the holding, and the growth goes home with you.");
    c.bank = 0;
  } else {
    tell(room, `THE BASTION FALLS. The dark takes the star-seed and the pooled light with it — ✦${c.bank} lost to the curse. This campaign is ended by the enemy's right. Begin again at the lower, poorer pools, when you will — no mark stands against you beyond this tale.`);
    c.bank = 0;
  }
  clearCampaignSave(room.id);
  sendState(room);
}

/** Spring the rune written on a hex, if the dark stands on it.
 *  NO HEX-LOCK (Nigel, 2026-10-23 23:04; built 2026-10-24):
 *  a rune written at a tapped POINT also springs for a dark
 *  thing standing on that point — within half a hex of the
 *  writing (34 px, the measure the homeland's written
 *  ground springs by) — not only for one whose derived hex
 *  is the writing's hex. The hex spring stands as it always
 *  has; the point widens the ground the writing covers to
 *  the ground the player actually wrote on. */
const POINT_SPRING_PX = 34;
function springHex(room: Room, hex: string, fired: Set<string>): void {
  // NO ONE-PER-HEX (Nigel, 2026-10-26): a hex may carry
  // many writings, so EVERY rune standing on the hex is
  // read in turn — where this door once read only the
  // first unfired rune, the rest were silently masked:
  // they stood, they paid their withering, and they never
  // sprang. The snapshot is taken at the door (a spring
  // may spend or re-write workings as it runs); a rune
  // already spent by an earlier spring in this same pass
  // is passed over, and each rune springs at most once
  // per call, as the fired set has always kept.
  for (const rune of room.workings.filter(w => w.kind === "rune" && w.hex === hex)) {
    if (!room.workings.includes(rune) || fired.has(rune.id)) continue;
    springOneRune(room, hex, rune, fired);
  }
}

function springOneRune(room: Room, hex: string, rune: Working, fired: Set<string>): void {
  const darkHere = [...room.dark.values()].filter(e => e.hex === hex
    || (!!rune.pos && distPx(e.pos, rune.pos) <= POINT_SPRING_PX));
  if (!darkHere.length) return;
  // THE SINGLE BLADE NEVER SPRINGS HERE (Nigel, 2026-10-20;
  // re-ruled 2026-10-23 — Recovery R4): engine "blade"
  // waits armed for the click (the looseBlade door), so a
  // dark thing standing on its ground springs nothing —
  // and collects none of the spring's rewards below. The
  // Blade is marked read and SKIPPED, never a stopper:
  // the writings sharing its hex still spring (no
  // one-per-hex, Nigel 2026-10-26).
  if (rune.engine === "blade") { fired.add(rune.id); return; }
  fired.add(rune.id);
  const caster = seatByKey(room, rune.ownerKey) ?? null;
  const seff = workingEffects(caster?.expKey);
  // The Remembering Ray (tranche one): Lore keeps the tale
  // of every spring — +1 Tender EXP to the rune's Tender.
  if (caster?.expKey && seff.rememberingRay) void awardTenderExp(caster.expKey, 1).catch(() => {});
  // Lore Runewright: the first spring of each rune pays.
  if (caster && seff.loreRunewright && !rune.firstPaid) {
    rune.firstPaid = true;
    caster.energy = Math.min(caster.maxEnergy + 10, caster.energy + 1);
  }
  const bright = caster && engineBright(room, caster.key) ? 1 : 0;
  if (rune.engine === "lattice") {
    // The Lattice holds with a health rating (Nigel, 2026-10-17):
    // pinning a dark costs the Lattice that dark's power from its
    // health — it holds what it can afford, and stands on while
    // health remains instead of spending itself in one spring.
    let heldCount = 0;
    for (const e of darkHere) {
      const strain = Math.max(1, e.power);
      if (rune.hp >= strain) {
        rune.hp -= strain;
        e.pinnedUntil = Math.max(e.pinnedUntil ?? 0, Date.now() + (rune.nums.pinRounds ?? 2) * BEAT_MS);
        heldCount++;
      }
    }
    if (heldCount) tell(room, `${rune.name} springs — the floor is the snare, and ${heldCount} of the dark stand bound in light.`);
    // Lore Binder (tranche one): the binding ECHOES a round
    // later at half strength on the same ground.
    if (seff.loreBinder && heldCount > 0) {
      room.pendingEchoes ??= [];
      room.pendingEchoes.push({ hex, pin: Math.max(1, Math.floor((rune.nums.pinRounds ?? 2) / 2)), due: room.roundNo + 1 });
    }
    if (rune.hp <= 0) {
      room.workings = room.workings.filter(w => w !== rune);
      tell(room, `${rune.name} is worn through and goes out, spent and honored.`);
    } else if (heldCount) {
      tell(room, `${rune.name} holds on — ❤${rune.hp} of its light remains.`);
    }
  } else if (rune.engine === "blades" || rune.engine === "springblade") {
    // THE SINGLE BLADE IS NOT HERE (Nigel, 2026-10-20;
    // re-ruled 2026-10-23 — Recovery R4): engine "blade"
    // has no proximity spring at the Table — written, it
    // waits armed for the player's click on a dark thing
    // (the looseBlade door). Its old spring lives on in
    // the Springing Blade below, reckoning unchanged: the
    // Three Blades at power 3, the Springing Blade at the
    // Single Blade spring's own power 6.
    const eff = workingEffects(caster?.expKey);
    const power = (rune.nums.power ?? (rune.engine === "springblade" ? 6 : 3)) + bright * ((rune.nums.brightBonus ?? 1) + (eff.millwright ? 1 : 0))
      // War Runewright (tranche one): sprung on dark that has
      // not yet struck, the writing deals +2.
      + (eff.warRunewright && darkHere.some(e => !e.struck) ? 2 : 0);
    tell(room, `${rune.name} springs — ${power} harm to everything standing on its ground.`);
    let felledByRune = 0;
    for (const e of darkHere) { e.hp -= power; if (e.hp <= 0) { felledByRune++; fellDark(room, e, caster); } }
    // Hungry Ink (tranche one): the writing drinks the fell.
    if (caster && eff.hungryInk && felledByRune > 0) caster.energy = Math.min(caster.maxEnergy + 10, caster.energy + felledByRune);
    rune.charges--;
    if (rune.charges <= 0) retireSprungRune(room, rune);
    else tell(room, `${rune.name} hums on, waiting for one more.`);
  } else if (rune.engine === "coil") {
    const free = boardOf(room).standable.filter(hx => hx !== hex && !darkOn(room, hx));
    let moved = 0;
    for (const e of darkHere) {
      if (!free.length) break;
      const spot = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      e.hex = spot; // registered by id: the throw is just a new tile
      e.pos = { ...tileCenter(spot)! };
      e.target = null;
      e.lastTile = spot;
      moved++;
    }
    if (caster && moved) caster.energy = Math.min(caster.maxEnergy + 10, caster.energy + Math.min(rune.nums.energyCap ?? 3, moved * (rune.nums.energyPerDark ?? 1)));
    tell(room, `${rune.name} turns the dark aside — ${moved} thrown back to far ground, their strikes forgotten.`);
    retireSprungRune(room, rune);
  } else if (rune.engine === "shardrain") {
    // SHARD RAIN (Nigel, 2026-10-17): ONE pool over ALL the
    // covered ground. The group's hexes gather every foe
    // standing under the same writing; the dice — the base,
    // plus one per attunement level snapshotted at the cast —
    // roll once, and the pool splits between them all, the
    // remainder walking down the line one point at a time.
    const group = rune.group ?? rune.id;
    const covered = room.workings.filter(w => w.kind === "rune" && w.engine === "shardrain" && (w.group ?? w.id) === group);
    const hexSet = new Set(covered.map(w => w.hex));
    const foes = [...room.dark.values()].filter(e => hexSet.has(e.hex));
    if (foes.length) {
      const dice = Math.max(1, (rune.nums.diceBase ?? 2) + (rune.nums.dicePerLevel ?? 1) * (rune.nums.rainLevel ?? 0));
      const rolls: number[] = [];
      let pool = 0;
      for (let i = 0; i < dice; i++) { const r = 1 + Math.floor(Math.random() * 6); rolls.push(r); pool += r; }
      const share = Math.floor(pool / foes.length);
      let rem = pool - share * foes.length;
      // THE FALL IS AN EVENT (Phase C): clients show Nigel's
      // drawn shard-rain.gif over the covered hexes as it falls.
      room.rainFalls = [...(room.rainFalls ?? []).filter(f => Date.now() - f.at < 3700),
        { id: randomUUID(), at: Date.now(), hexes: [...hexSet].filter((h): h is string => !!h) }];
      tell(room, `${rune.name} FALLS — the sky opens over ${hexSet.size} hex${hexSet.size === 1 ? "" : "es"}: ${dice} dice (${rolls.join(" + ")}) make a pool of ${pool}, split over ${foes.length} of the dark — ${share} harm each${rem ? `, and ${rem} of them take one more` : ""}.`);
      for (const e of foes) {
        const d = share + (rem > 0 ? (rem--, 1) : 0);
        e.hp -= d;
        if (e.hp <= 0) fellDark(room, e, caster);
      }
      room.workings = room.workings.filter(w => !covered.includes(w));
      if (covered[0]) maybeRewriteRune(room, covered[0]);
    }
  } else if (rune.engine === "shard") {
    // Falling Light (tranche one): the Shard reckons its
    // ground one ring wider — the fall measures, and lands
    // on, the neighbouring hexes' dark as well.
    const foes = seff.fallingLight
      ? [...room.dark.values()].filter(e => e.hex === hex || neighborsOf(hex, boardOf(room)).includes(e.hex))
      : darkHere;
    const greatest = Math.max(...foes.map(e => e.power));
    if (greatest >= (rune.nums.minPower ?? 5)) {
      // The slots ride the fall at face value (Nigel,
      // 2026-10-21): the measure the cast carried IS the
      // bonus — +1 harm per filled slot of the cast's
      // element, no rate applied on top.
      const dmg = greatest * (rune.nums.multiplier ?? 2) + rune.pour;
      tell(room, `${rune.name} falls on the whole hex — ${dmg} harm, measured by the greatest standing there.`);
      let felledByShard = 0;
      for (const e of foes) { e.hp -= dmg; if (e.hp <= 0) { felledByShard++; fellDark(room, e, caster); } }
      if (caster && workingEffects(caster.expKey).hungryInk && felledByShard > 0) caster.energy = Math.min(caster.maxEnergy + 10, caster.energy + felledByShard);
      retireSprungRune(room, rune);
    }
  }
}

/** The Second Thread (tranche one): when a holder's rune
 *  springs and spends itself, the Thread re-writes it once
 *  per battle on the same ground — fresh, full, and free. */
function maybeRewriteRune(room: Room, rune: Working): void {
  const caster = seatByKey(room, rune.ownerKey);
  if (!caster || caster.secondThreadUsed) return;
  if (!workingEffects(caster.expKey).secondThread) return;
  caster.secondThreadUsed = true;
  room.workings.push({
    ...rune, id: randomUUID(), hp: rune.maxHp, charges: rune.maxCharges ?? rune.charges,
    firstPaid: false, stops: 0,
  });
  tell(room, `The Second Thread holds — ${rune.name} is re-written on the same ground, free.`);
}
function retireSprungRune(room: Room, rune: Working): void {
  room.workings = room.workings.filter(w => w !== rune);
  maybeRewriteRune(room, rune);
}

/** Battle's end: unfed Shards fall where they must; then all
 *  written light fades — it was written for this battle. */
function settleShardsAndFade(room: Room): void {
  for (const w of [...room.workings]) {
    if (w.engine !== "shard") continue;
    const mine = [...room.field.values()].filter(u => u.ownerKey === w.ownerKey);
    if (mine.length) {
      const strongest = mine.reduce((a, b) => (b.card.power > a.card.power ? b : a));
      const dmg = strongest.card.power * (w.nums.multiplier ?? 2) + w.pour;
      strongest.hp -= dmg;
      tell(room, `${w.name} went unfed — a doom owed is a doom paid: it falls on ${strongest.card.name}, ${dmg} harm.`);
      if (strongest.hp <= 0) {
        noteDissipation(room, strongest);
        removeUnit(room, strongest);
        tell(room, `${strongest.card.name} dissipates to its Tender's roster.`);
      }
    } else {
      tell(room, `${w.name} went unfed, and falls on empty ground — the Balance accepts the smaller price.`);
    }
  }
  if (room.workings.length) {
    // The Ground Remembers (tranche one): one marked rune
    // per holder does not fade — it waits on the same field
    // for the next battle, its mark spent in the waiting.
    const remembered = room.workings.filter(w => w.rememberMark);
    for (const w of remembered) {
      w.rememberMark = false;
      tell(room, `${w.name} does not fade — the ground remembers it, and it waits.`);
    }
    if (remembered.length < room.workings.length) tell(room, "The written light fades from the field — it was written for this battle.");
    room.workings = remembered;
  }
}

/** The column takes the field (the Columns, 2026-10-17): the
 *  roster's true kinds and numbers, at the field's far edges,
 *  with the column's own hardened power and health. The
 *  edges it stands on are the furthest cursed ring's, as at
 *  every door (Nigel, 2026-10-25): a column larger than the
 *  ring holds is dealt in as the ring frees — its remainder
 *  waits in the held deal, never placed deeper, never lost. */
function dealBastion(room: Room): void {
  const b = room.bastion;
  if (!b) return;
  for (const p of room.players.values()) { p.secondWallUsed = false; p.secondThreadUsed = false; p.groundRemembered = false; p.steadyUsed = false; }
  const foes: PendingDark[] = [];
  for (const entry of b.roster) {
    const face = room.enemies.find(e => e.name === entry.kind);
    for (let n = 0; n < entry.count; n++) {
      foes.push({
        kind: entry.kind, label: face?.label ?? (entry.kind === "ghostwalker" ? "Ghost Walker"
          : entry.kind.replace(/_m$/, " (medium)").replace(/_l$/, " (large)").replace(/^./, c => c.toUpperCase())),
        art: face?.art ?? null,
        power: entry.power, hp: entry.hp,
        armor: (entry as { armor?: number }).armor ?? DARK_ARMOR[entry.kind] ?? 5, lvl: b.tier,
      });
    }
  }
  const placed = placeDark(room, foes);
  const held = foes.length - placed;
  if (held > 0) (room.pendingDark ?? (room.pendingDark = [])).push(...foes.slice(placed));
  room.battle.active = true;
  room.roundNo = 0;
  b.begun = true;
  tell(room, `${b.kind === "siege" ? "The cursed bastion" : "The column"} is met — ${placed} of the dark stand at the field's edge${held > 0 ? `, and ${held} more wait beyond it for room to stand` : ""}. ${b.ambush ? "Warned ahead, you strike with the ambush's edge (+1)." : ""} One pool binds you: ✦${b.pool}.`);
  startBattleTimer(room);
}

/** A bastion battle WON (the Columns, 2026-10-17): the victory
 *  is reported to the land — the column falls and its break
 *  begins (with the reckoning paid to the standing Awoken), a
 *  besieged seed is LIBERATED, and guests carry home nothing
 *  but energy, as ruled. */
async function resolveBastionVictory(room: Room): Promise<void> {
  const b = room.bastion;
  if (!b || b.resolved) return;
  b.resolved = true;
  const ctx = { tender: { id: b.hostTenderId, tenderName: b.hostName } };
  const survivorPairs = [...room.field.values()].flatMap(u => {
    const seat = seatByKey(room, u.ownerKey);
    const id = Number((u.card as any).awokenId);
    return seat?.expKey && id > 0 ? [{ awakenedId: id, ownerKey: seat.expKey }] : [];
  });
  try {
    if (b.columnId) {
      await handlers.defeatIncursion({ columnId: b.columnId, survivorPairs }, ctx as any);
    }
    if (b.seedId) {
      const seed = sqlite.prepare("SELECT * FROM star_seeds WHERE id = ?").get(b.seedId) as any;
      if (seed && seed.state === "corrupted") {
        sqlite.prepare("UPDATE star_seeds SET state = 'fallen' WHERE id = ?").run(b.seedId);
        sqlite.prepare("UPDATE territory_tiles SET cursed = 0, element = 'neutral' WHERE id = ?").run(seed.tile_id);
        sqlite.prepare("UPDATE incursion_columns SET state = 'defeated', resolved_at = ? WHERE owner_key = ? AND target_tile_id = ? AND state IN ('arrived','landed')")
          .run(Date.now(), b.hostKey, seed.tile_id);
        tell(room, "The cursed bastion FALLS — the seed is free, and its hex is light again.");
      }
    }
    // Guests: nothing but energy, carried home.
    for (const p of room.players.values()) {
      if (p.watcher || !p.expKey || p.expKey === b.hostKey) continue;
      try {
        const cur = sqlite.prepare("SELECT energy FROM tender_resources WHERE owner_key = ?").get(p.expKey) as any;
        const max = await calculateMaxEnergy(p.expKey);
        const nowE = Number(cur?.energy ?? 10);
        sqlite.prepare(`INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(owner_key) DO UPDATE SET energy = excluded.energy, updated_at = excluded.updated_at`)
          .run(p.expKey, Math.min(max, nowE + Math.max(3, b.size)), Date.now());
      } catch { /* the road home is rough; the tale stands */ }
    }
    sqlite.prepare("UPDATE bastion_calls SET state = 'won' WHERE id = ?").run(b.callId);
    tell(room, "The call is answered and the day is won — the land reckons it so.");
  } catch { /* the report rides the next telling */ }
}

/** A bastion battle LOST: reported to the land — a held seed's
 *  hold breaks (its bastion falls, the seed corrupts); a siege
 *  simply fails, and the cursed bastion stands. */
async function resolveBastionDefeat(room: Room): Promise<void> {
  const b = room.bastion;
  if (!b || b.resolved) return;
  b.resolved = true;
  const ctx = { tender: { id: b.hostTenderId, tenderName: b.hostName } };
  try {
    if (b.columnId) await handlers.failIncursion({ columnId: b.columnId }, ctx as any).catch(() => {});
    sqlite.prepare("UPDATE bastion_calls SET state = 'lost' WHERE id = ?").run(b.callId);
    tell(room, "The call ends in the dark's keeping — the land reckons that too.");
  } catch { /* as above */ }
}

/** The clock's start: a battle runs the sim every
 *  quarter-second until it ends (endBattle clears it). */
function startBattleTimer(room: Room): void {
  if (room.battle.timer) return;
  room.battle.lastTick = Date.now();
  room.battle.beatAcc = 0;
  room.battle.timer = setInterval(() => { void withWriteContext("table:battle", () => runRound(room)); }, 250);
}

function endBattle(room: Room): void {
  room.battle.active = false;
  if (room.battle.timer) { clearInterval(room.battle.timer); room.battle.timer = null; }
  // THE ROADS CLOSE (the Party, build 2): a reinforcement
  // whose battle ends before it arrives NEVER COMES — no
  // membership is written and nothing is dissipated — and
  // the ✦ paid for its road is returned whole to the purse
  // it was charged from (Nigel, 2026-10-21; the refund is
  // the Keeper's pencil). The tale names each closed road,
  // so the silence is never a mystery.
  for (const p of allSeats(room)) {
    if (!p.incoming?.length) continue;
    for (const inc of p.incoming) {
      refundReinforcement(room, p, inc);
      tell(room, `${inc.name} was on the road to ${p.name}'s party — the battle ended first, and the road is closed. It never came, and the ✦${inc.cost} paid for its road is returned whole. No one is lost.`);
    }
    p.incoming = [];
  }
}

/** BATTLE-END DISSIPATION (Nigel, 2026-10-20: "fielding is
 *  open; staying is party-only"; the destination ruled the
 *  same day: "truly dissipate — re-coalescence timers, like
 *  a fall"). Called at the Table's actual end states, AFTER
 *  each mode's own reckoning (a bastion's victory pays its
 *  standing survivors first): every Awokin standing on the
 *  field that is NOT in its Tender's party leaves the field
 *  and takes the fall measure's re-coalescence — the same
 *  dispersed_until the homeland's falls write, four hours —
 *  never a quiet return to the company, and no parallel
 *  timer is invented. Party members standing at the end do not
 *  dissipate. Units of unbound seats carry no roster id and
 *  stand outside the ledger entirely; a unit whose seat is
 *  gone from the room cannot be judged and is left as the
 *  room's other state is left. The tale names what was lost,
 *  by name. */
function dissipateFieldedNonParty(room: Room): void {
  // RETURN (the zodiac's clause, Recovery #1): "one more
  // Awokin returns home undissipated" — per Tender, her
  // returnHome sum is the count of her fielded non-party
  // Awokin this ending SPARES: they leave the field as
  // every unit does at the end, but whole — no
  // re-coalescence is written, and the tale says so. The
  // spared are taken in the order they stand on the field
  // (the record names no other choosing; flagged in the
  // build report).
  const savesBySeat = new Map<string, number>();
  for (const u of [...room.field.values()]) {
    const seat = seatByKey(room, u.ownerKey);
    if (!seat?.expKey || !u.card.awokenId) continue;
    if (isPartyMember(seat.expKey, u.card.awokenId)) continue;
    if (!savesBySeat.has(seat.key)) savesBySeat.set(seat.key, fxSum(seat.expKey, "returnHome"));
    const savesLeft = savesBySeat.get(seat.key) ?? 0;
    if (savesLeft > 0) {
      savesBySeat.set(seat.key, savesLeft - 1);
      removeUnit(room, u);
      tell(room, `${u.card.name} stood outside ${seat.name}'s party when the battle ended — but the wheel's Return carries it home whole: undissipated, no timer, standing in the company again.`);
      continue;
    }
    removeUnit(room, u);
    sqlite.prepare("UPDATE awakened SET dispersed_until = ? WHERE id = ?")
      .run(Date.now() + RECOALESCE_MS, u.card.awokenId);
    tell(room, `${u.card.name} stood outside ${seat.name}'s party when the battle ended — it truly dissipates, and will re-coalesce in four hours, as a fall is measured.`);
  }
}

/** THE REFEREE, ON THE CLOCK (Nigel, 2026-10-18: "instead of
 *  rounds we need distance traveled over time"). The sim ticks
 *  every quarter-second: movement is distance over time along
 *  roads — the light's marches, the dark's advance — strikes
 *  land on cadences, and the curse burns and the light grinds
 *  as rates. The slow bookkeeping (the Heart's breath, the
 *  written light's tending, the binding echoes) still keeps
 *  the old 2.8-second beat, accumulated from the same clock. */
async function runRound(room: Room): Promise<void> {
  if (!room.battle.active || room.battle.ticking) return;
  // AWAY SEATS (the Anti-Duolingo law): a battle no seated
  // Tender is present to watch does not advance — the world
  // waits rather than punish an absence. (lastTick is left
  // stale on purpose: the tick's dt is capped at a second, so
  // a return never fast-forwards the field.)
  if (![...room.players.values()].some(p => !p.watcher)) return;
  room.battle.ticking = true;
  try {
    const now = Date.now();
    const dtMs = Math.min(1000, Math.max(0, now - (room.battle.lastTick ?? now)));
    room.battle.lastTick = now;
    const dtSec = dtMs / 1000;
    room.battle.beatAcc = (room.battle.beatAcc ?? 0) + dtSec;
    const beatDue = room.battle.beatAcc >= BEAT_MS / 1000;
    if (beatDue) room.battle.beatAcc = 0;
    // Shots age off the ledger; clients fly what is fresh.
    // The window is the witness's keep (TABLE_STRIKE_WITNESS_MS,
    // above): it must outlast the flying of what it witnessed.
    room.strikes = room.strikes.filter(s => now - (s.at ?? 0) < TABLE_STRIKE_WITNESS_MS);
    // MANIFEST copies fade when their twenty seconds run out.
    if (room.manifests?.length) {
      const kept = room.manifests.filter(m => now < m.expiresAt);
      if (kept.length < room.manifests.length) {
        room.manifests = kept;
        tell(room, "The manifested weapons fade back into the light that lent them.");
      }
    }
    const witness = (from: Pt, to: Pt, element: string | null, side: "light" | "dark", hit: boolean, killed: boolean, weapon?: string | null, extra?: { copy?: boolean; pierce?: boolean; level?: number; pace?: number }) => {
      witnessStrike(room, { at: now, from: roundPos(from), to: roundPos(to), element, side, hit, killed, weapon: weapon ?? null, ...(weapon === "arrow" || extra?.pierce ? { pierce: true } : {}), ...(extra?.copy ? { copy: true } : {}), ...(extra?.level != null ? { level: extra.level } : {}), ...(extra?.pace != null ? { pace: extra.pace } : {}) });
    };
    if (beatDue) {
      await refreshGrimoire().catch(() => {});
      room.roundNo++;
    // The Returning Breath and Blood (the Heart's spine,
    // 2026-10-18): at the round's opening, a standing holder
    // breathes — +1✦ on the same purse the felling-harvest
    // fills — and the wounded mend 1 HP of their own body.
    for (const p of room.players.values()) {
      if (p.watcher || p.fallen || !p.expKey) continue;
      const heart = heartEffects(p.expKey);
      if (heart.breathAmount > 0) p.energy = Math.min(p.maxEnergy + 10, p.energy + heart.breathAmount);
      if (heart.bloodAmount > 0 && p.tenderHp > 0 && p.tenderHp < p.maxTenderHp) {
        const mend = Math.min(heart.bloodAmount, p.maxTenderHp - p.tenderHp);
        p.tenderHp += mend;
        tell(room, `The Returning Blood knits ${p.name} — ${mend} HP returns with the round.`);
      }
    }
    // THE ZODIAC'S REGENERATION (Recovery #1): on the same
    // beat, a holder's standing Awokin knit their regen
    // sum — HP per beat, each to its own measure. Silent
    // bookkeeping, as the curse's attrition is silent; the
    // mend shows in the figure's body.
    for (const u of room.field.values()) {
      if (u.hp <= 0 || u.hp >= u.maxHp) continue;
      const seat = seatByKey(room, u.ownerKey);
      if (!seat?.expKey) continue;
      const rg = fxSum(seat.expKey, "awokinRegen");
      if (rg > 0) u.hp = Math.min(u.maxHp, u.hp + rg);
    }
    // (the witness is defined above the beat now — the strikes
    // it records fly on the clock, not on the beat.)
    // The written light tends itself: living walls regrow,
    // and a standing Engine sings energy to its Tender.
    // Lore Binder's echoes land a round after the spring.
    if (room.pendingEchoes?.length) {
      const due = room.pendingEchoes.filter(e2 => e2.due <= room.roundNo);
      room.pendingEchoes = room.pendingEchoes.filter(e2 => e2.due > room.roundNo);
      for (const e2 of due) {
        const d = darkAt(room, e2.hex);
        if (d) { d.pinnedUntil = Math.max(d.pinnedUntil ?? 0, now + e2.pin * BEAT_MS); tell(room, `The binding echoes — the dark on the written ground is held again, fainter and faithful.`); }
      }
    }
    // Lore Warden's ledger: an edge whose ward stood at the
    // last tending and stands no longer is WRITTEN.
    {
      const cur = new Set(room.workings.filter(w => w.kind === "ward").map(w => edgeKeyOf(w.hexA ?? "", w.hexB ?? "")));
      if (room.prevWardEdges) {
        room.writtenEdges ??= new Set();
        for (const e2 of room.prevWardEdges) if (!cur.has(e2)) room.writtenEdges.add(e2);
      }
      room.prevWardEdges = cur;
    }
    const effBySeat = new Map<string, ReturnType<typeof workingEffects>>();
    const effOf = (key: string) => {
      const seat = seatByKey(room, key);
      const ek = seat?.expKey ?? "";
      if (!effBySeat.has(ek)) effBySeat.set(ek, workingEffects(ek));
      return effBySeat.get(ek)!;
    };
    for (const w of room.workings) {
      if (w.engine === "trees" && w.hp > 0 && w.hp < (w.maxHp || (w.nums.hp ?? 8))) w.hp = Math.min(w.maxHp || (w.nums.hp ?? 8), w.hp + (w.nums.regrow ?? 2) + effOf(w.ownerKey).treesRegrow);
      if (w.engine === "engine") {
        const owner = seatByKey(room, w.ownerKey);
        if (owner && !owner.fallen) owner.energy = Math.min(owner.maxEnergy + 10, owner.energy + (w.nums.energyPerRound ?? 1));
      }
      // The Mending Wall (tranche one): a Binder's ward is a
      // hospital — each round it mends the most-hurt ally
      // standing on its edge's hexes by 1.
      if (w.kind === "ward" && effOf(w.ownerKey).mendingWall) {
        const behind = [...room.field.values()].filter(u => (u.hex === w.hexA || u.hex === w.hexB) && u.hp < u.maxHp);
        if (behind.length) {
          behind.sort((x, z) => (x.hp / x.maxHp) - (z.hp / z.maxHp));
          behind[0].hp = Math.min(behind[0].maxHp, behind[0].hp + 1);
        }
      }
    }
    } // — the beat's bookkeeping ends; the clock's work follows.
    integrate(room, now);
    // GROVES + PASSIVE WALLS (Phase C): positions are derived
    // now — saplings root, groves mend and fade, and stone /
    // root hands raise their passive walls on this same tick.
    processGroves(room, now);
    // THE NEW WORKINGS (Nigel, 2026-10-22; seated 2026-10-23):
    // the swarm's flight and bites, the Hold Rune's crash and
    // grip, and Rune Shatter's held stream, on this same tick.
    processTransientWorkings(room, now, dtSec);
    maintainPassiveWalls(room, now);
    // DEFENCE WORKS (the battle port — Twelve #1): the
    // defence order's raised brambles and rockwalls are
    // maintained on this same tick — raised when the dark
    // comes near a standing defender, pruned the moment
    // she leaves the order or the field.
    maintainDefenceWorks(room, now);
    // The standing strike first — under FATE (Nigel,
    // 2026-10-17): a d20 against the dark thing's AC;
    // the element and the level lend the bonus; landed harm
    // is the parts' dice, summed, then mitigated by Diablo's
    // equation. Swifter elements strike again as their
    // speed gauge fills: the gauge banks (speed − 1) a
    // round, and every 5 banked buys another strike.
    const strikeOnce = async (unit: FieldUnit): Promise<void> => {
      // THE FLIGHT LAW (Nigel, 2026-11-07): this unit's own
      // level and march pace ride her witnessed blows, so the
      // seat flies her shard at her speed and her size.
      const unitFlight = { level: Math.max(1, unit.card.level ?? 1), pace: marchSecondsPerHexFor(unit.card) };
      let target: EnemyUnit | null = null;
      let best = Infinity;
      for (const e of room.dark.values()) {
        // REACH (Phase B): the light strikes across its
        // element's reach — beyond that, the dark is a shape
        // on the field, not yet a foe in hand.
        const d = distPx(unit.pos, e.pos);
        if (d > columnPx(ELEMENT_REACH[unit.card.element] ?? 2)) continue;
        const dd = d - e.hp * 0.01;
        if (dd < best) { best = dd; target = e; }
      }
      if (!target) return;
      // The Banner's Reach (tranche one): a holder's Standard
      // blesses the hexes NEIGHBOURING its two as well.
      const myEff = workingEffects(seatByKey(room, unit.ownerKey)?.expKey);
      const stdWard = room.workings.find(w => w.engine === "standard" && w.ownerKey === unit.ownerKey
        && (w.hexA === unit.hex || w.hexB === unit.hex
          || (myEff.bannerReach && ((w.hexA && neighborsOf(w.hexA, boardOf(room)).includes(unit.hex)) || (w.hexB && neighborsOf(w.hexB, boardOf(room)).includes(unit.hex))))));
      // The Bright Pillar + Falling Light (tranche one): the
      // Beacon's reach widens a ring per gift, and a Pillar's
      // light serves the WHOLE party, not its Tender alone.
      const bcnWard = room.workings.find(w => {
        if (w.engine !== "beacon") return false;
        const oEff = workingEffects(seatByKey(room, w.ownerKey)?.expKey);
        const rings = (oEff.brightPillar ? 1 : 0) + (oEff.fallingLight ? 1 : 0);
        if (!beaconReach(w, rings, boardOf(room)).has(target.hex)) return false;
        return w.ownerKey === unit.ownerKey || oEff.brightPillar;
      });
      const roll = dN(20);
      // THE ZODIAC RIDES THE STRIKE (Recovery #1): the
      // owner's Awokin attack-bonus clauses join the roll,
      // and the critical threshold falls by her crit stars
      // (−1 per level from a natural 20 — a roll at or
      // above the threshold lands, and lands critical).
      const ownerSeat = seatByKey(room, unit.ownerKey);
      const bonus = (ELEMENT_HIT_BONUS[unit.card.element] ?? 0)
        + fateLevelBonus(unit.card.level ?? 1)
        + companyAttackBonusFor(ownerSeat?.classKey, ownerSeat?.expKey) // THE SAGE'S COMPANY (Phase C): her Awokin strike at +2 — companyAttackBonusFor carries the base and the zodiac's deepening in one reckoning
        + (ownerSeat?.expKey ? fxSum(ownerSeat.expKey, "awokinAb") : 0)
        + (room.bastion?.ambush && room.bastion.begun ? 1 : 0); // the ambush lends its edge to the roll
      const critAt = 20 - (ownerSeat?.expKey ? fxSum(ownerSeat.expKey, "critChance") : 0);
      const crit = roll >= critAt;
      // THE DISTANCE TOLL (Nigel, 2026-11-10): her element
      // strike pays +1 target AC for each hex beyond the
      // first (hexDist of her hex to the dark's hex) —
      // strikeTargetAcFor (enemyAC.ts) is the one reckoning,
      // and this ONE armor serves both masters below: the
      // hit is declared against it, and Fate's mitigation
      // shaves by the same number. The Tender's weapon
      // (fireWeapon) pays no toll, as ruled.
      const targetArmor = strikeTargetAcFor(target.armor, hexDist(unit.hex, target.hex));
      const hit = crit || (roll !== 1 && roll + bonus >= targetArmor);
      if (!hit) {
        witness(unit.pos, target.pos, unit.card.element ?? "unaligned", "light", false, false, null, unitFlight);
        if (roll === 1) tell(room, `${unit.card.name}'s strike goes wide — a cast of one, and the dark keeps its ground.`);
        return;
      }
      let raw = fatePartsDamage(unit.card, crit, ownerSeat?.expKey ? fxSum(ownerSeat.expKey, "critDamage") : 0)
        + (stdWard ? (stdWard.nums.strikeBonus ?? 1) : 0)
        + (bcnWard ? (bcnWard.nums.darkBonus ?? 1) : 0);
      const dmg = fateMitigate(raw, targetArmor, unit.card.level ?? 1);
      target.hp -= dmg;
      // THE FELL LEDGER (the battle port): her damage is
      // weighed for the felling pot — real Awokin only;
      // stand-ins have no ledger body to pay.
      if (typeof unit.card.awokenId === "number") {
        let per = room.dmgBy.get(target.id);
        if (!per) { per = new Map(); room.dmgBy.set(target.id, per); }
        per.set(unit.card.awokenId, (per.get(unit.card.awokenId) ?? 0) + dmg);
      }
      witness(unit.pos, target.pos, unit.card.element ?? "unaligned", "light", true, target.hp <= 0, null, unitFlight);
      if (crit) tell(room, roll === 20
        ? `${unit.card.name} rolls a natural twenty — the blow lands true and terrible (${dmg})!`
        : `${unit.card.name}'s strike lands critical on a ${roll} — the blow lands true and terrible (${dmg})!`);
      bpTableHurt(room, target, now);
      if (target.hp <= 0) {
        // ONE DOOR (the battle port): the strike's kill
        // rides fellDark whole — this strike copy carried
        // the Heart's fellHarvest, so it rides as an option;
        // nothing else of the old copy remains.
        fellDark(room, target, ownerSeat ?? null, unit, { heartHarvest: true, slayerName: unit.card.name });
      }
    };
    // PURIFY (the Purify correction, 2026-11-16): the
    // purifying stand under this round's sky — a purifying
    // Awoken never strikes back, as on the homeland: the
    // loop below passes it over whole, before its stance
    // is ever read. Others are its guard.
    const purifyingNow = purifyingUnitKeys(room);
    for (const unit of [...room.field.values()]) {
      if (!unitStanding(room, unit)) continue;
      if (room.dark.size === 0) break;
      if (isMoving(unit)) continue; // on the move: no strikes
      if ((unit.pinnedUntil ?? 0) > now) continue; // pinned: the moments pass
      if (purifyingNow.has(unitKeyOf(unit))) continue; // purifying: it does not answer
      if (now < (unit.nextStrike ?? 0)) continue; // the cadence has not come round
      const reachPx = columnPx(ELEMENT_REACH[unit.card.element] ?? 2);
      // THE ORDERS (the battle port — Twelve #1): a unit
      // under BINDING spends her cadence mending, not
      // striking — the most-wounded of her own company in
      // reach, by her element's fate die, the homeland's
      // stance amount exactly. No wounded ally in reach:
      // she waits, her cadence unspent, as a striker waits
      // with no dark in reach.
      if (unit.stance === "binding") {
        let ally: FieldUnit | null = null;
        let worst = 1;
        for (const u of room.field.values()) {
          if (u === unit || u.ownerKey !== unit.ownerKey || u.hp <= 0 || u.hp >= u.maxHp) continue;
          if (distPx(unit.pos, u.pos) > reachPx) continue;
          const ratio = u.hp / u.maxHp;
          if (ratio < worst) { worst = ratio; ally = u; }
        }
        if (ally) {
          unit.nextStrike = now + lightIntervalMs(unit);
          const amt = dN(FATE_DIE[unit.card.element] ?? 6);
          ally.hp = Math.min(ally.maxHp, ally.hp + amt);
          witness(unit.pos, ally.pos, unit.card.element ?? "unaligned", "light", true, false, null, { level: Math.max(1, unit.card.level ?? 1), pace: marchSecondsPerHexFor(unit.card) });
        }
        continue;
      }
      if ([...room.dark.values()].some(e => distPx(unit.pos, e.pos) <= reachPx)) {
        unit.nextStrike = now + lightIntervalMs(unit);
        await strikeOnce(unit);
        continue;
      }
      // WATERING (the battle port — Twelve #1): a Tide hand
      // with no dark in reach spends her ordinary strike on
      // the nearest living bramble mote in reach, as the
      // homeland's loop does — the bank and the spread ride
      // waterMoteAtTable.
      if (unit.card.element === "tide" && waterMoteAtTable(room, unit, now)) {
        unit.nextStrike = now + lightIntervalMs(unit);
      }
    }
    // THE RUNIC WEAPON STRIKES (Phase B): a Tender's wielded
    // weapon — its key read LIVE at strike time, never
    // snapshotted — strikes the nearest dark in its range,
    // even while its Tender glides (the one exemption).
    // Phase C: the range is the contract's (an attuned weapon
    // reaches as its element reaches; the spear's LONGSHAFT
    // Signature stretches further), the harm roll carries the
    // weapon's level and the sword's KEEN Signature, a
    // Signature arrow PIERCES to the next-nearest dark in the
    // same beat, and Manifest copies strike as their own
    // sources under the same law. One firing routine serves
    // the true weapon and its copies alike.
    const fireWeapon = (p: Player, wk: string, copy: boolean): boolean => {
      if (!p.pos) return false;
      const rangePx = columnPx(weaponRangeHexOf(p));
      const inRange = [...room.dark.values()]
        .map(e => ({ e, d: distPx(p.pos!, e.pos) }))
        .filter(x => x.d <= rangePx)
        .sort((a, b) => a.d - b.d);
      if (!inRange.length) return false;
      const strikeFoe = (foe: EnemyUnit, pierce: boolean): void => {
        const roll = dN(20);
        // THE SAGE'S HAND (Nigel, 2026-10-20): +2 to her BASE
        // attack roll — her own blows with the runic weapon
        // aim truer, the buff that makes her a viable
        // mid-range melee. Her COMPANY's +2 attack is a
        // separate law, weighed on her Awokin's strikes in
        // strikeOnce; it is never added here, and this +2 is
        // never added there. One roll site serves the true
        // weapon and its Manifest copies alike, so copies of
        // her weapon carry her aim as they carry her die.
        // THE ZODIAC RIDES HER HAND (Recovery #1): her
        // Tender attack-bonus clauses join the roll, and
        // her crit stars lower the threshold her weapon
        // crits on; a critical carries the crit law's 2×,
        // deepened by any crit-damage half-steps she holds.
        // (Aim's clauses also accrue — they wait on her
        // CHOICE of the one rune weapon, which no surface
        // yet asks; see the palette note in zodiacLive.ts.)
        const atkBonus = fateLevelBonus(p.tenderLevel) + (p.classKey === "sage" ? 2 : 0)
          + (p.expKey ? fxSum(p.expKey, "tenderAb") : 0);
        const critAt = 20 - (p.expKey ? fxSum(p.expKey, "critChance") : 0);
        const crit = roll >= critAt;
        const hit = crit || (roll !== 1 && roll + atkBonus >= foe.armor);
        if (!hit) {
          witness(p.pos!, foe.pos, null, "light", false, false, wk, { copy, pierce });
          return;
        }
        const critScale = crit ? 2 + 0.5 * (p.expKey ? fxSum(p.expKey, "critDamage") : 0) : 1;
        const dmg = fateMitigate(weaponDamageOf(p, wk) * critScale, foe.armor, p.tenderLevel);
        foe.hp -= dmg;
        bpTableHurt(room, foe, now);
        if (foe.hp <= 0) {
          p.weaponKills = (p.weaponKills ?? 0) + 1;
          witness(p.pos!, foe.pos, null, "light", true, true, wk, { copy, pierce });
          fellDark(room, foe, p);
          tell(room, `${p.name}'s ${wk} unravels the ${foe.label}!`);
        } else {
          witness(p.pos!, foe.pos, null, "light", true, false, wk, { copy, pierce });
        }
      };
      strikeFoe(inRange[0].e, false);
      // PIERCE (the arrow's Signature): the same beat carries
      // through to the next-nearest distinct dark in range.
      if (wk === "arrow" && p.weaponSignature && inRange[1]) strikeFoe(inRange[1].e, true);
      return true;
    };
    for (const p of room.players.values()) {
      if (p.watcher || p.storytender || p.fallen || !p.pos) continue;
      const wk = p.weaponKey ?? null;
      if (!wk || !WEAPON_DIE[wk]) continue;
      if (now < (p.weaponNext ?? 0)) continue;
      if (!fireWeapon(p, wk, false)) continue;
      p.weaponNext = now + WEAPON_COOLDOWN_MS[wk];
    }
    // MANIFEST COPIES STRIKE: each copy its own source on the
    // true weapon's cadence, anchored at its Tender's side.
    if (room.manifests?.length) {
      for (const m of [...room.manifests]) {
        const p = [...room.players.values()].find(pl => pl.key === m.ownerKey);
        if (!p || p.watcher || p.storytender || p.fallen || !p.pos || p.weaponKey !== m.weaponKey) {
          room.manifests = room.manifests.filter(x => x !== m);
          continue;
        }
        for (let i = 0; i < m.count; i++) {
          if (now < (m.nexts[i] ?? 0)) continue;
          if (fireWeapon(p, m.weaponKey, true)) m.nexts[i] = now + WEAPON_COOLDOWN_MS[m.weaponKey];
        }
      }
    }
    // THE DARK ACTS (Phase B): steering (in integrate) has
    // already carried it — toward the nearest standing light,
    // or the seed, halting at claw's reach and at the gate.
    // Here it only claws what stands within 69px, drains (the
    // Hollow), or, with no light standing, claws a bare Tender
    // at the gate. The Hollow only drifts and drains, at a rate.
    for (const enemy of [...room.dark.values()]) {
      // BLUEPRINTS: the bite node multiplies this body's
      // harm here exactly as its power multiplies at home —
      // claw, shield hack, bare-Tender blow, Hollow drain.
      const bpIntent2 = tableBehaviourIntent(room, enemy, standingUnits(room));
      const bpBite = bpIntent2?.powerMult ?? 1;
      const bpAttack = bpIntent2?.attack ?? null;
      const bpReachPx = bpAttack ? columnPx(bpAttack.reach) : columnPx(1.35);
      const bpInterval = bpAttack && bpAttack.cooldownSec > 0 ? bpAttack.cooldownSec * 1000 : darkIntervalMs(enemy);
      if (enemy.kind === "hollow") {
        // The Hollow drains the air itself, at a rate — the
        // bastion's pool, or every standing Tender's purse.
        const drain = 2 * bpBite * dtSec / (BEAT_MS / 1000);
        if (room.bastion?.begun && !room.bastion.resolved) {
          room.bastion.pool = Math.max(0, room.bastion.pool - drain);
        } else {
          for (const p of room.players.values()) {
            if (!p.watcher && !p.fallen) p.energy = Math.max(0, p.energy - drain);
          }
        }
      }
      if ((enemy.pinnedUntil ?? 0) > now) continue;
      const standing = standingUnits(room);
      const inReach = standing.filter(u => distPx(enemy.pos, u.pos) <= bpReachPx);
      if (enemy.kind === "hollow") {
        // It never claws: steering in integrate moves and
        // halts it; here it only drains (above).
        continue;
      }
      // BULWARK (Recovery R12): a shield within claw's reach
      // is hit INSTEAD of any light standing no nearer — the
      // dark meets the line before it meets what the line
      // guards. The shield takes the blow's POWER (the
      // Seal's own Table measure: "every blow it stops costs
      // it that blow's power"), falls at 0 HP, and the line
      // opens where it fell; and the hit SHOVES THE STRIKER
      // BACK one tile (69px) along the line from the shield
      // to the striker — the ruling's knock back, at the
      // homeland line's own measure. No AC is reckoned here:
      // the hit is the meeting, as the homeland's hack has
      // never rolled; the dropped enemy ACs (enemyACFor —
      // Fray 11, Hollow 12, Unraveler 13, Tangle 15) stand
      // untouched in the rolls that read them (strikeOnce,
      // the runic weapon), and no pre-drop figure enters.
      {
        const hitShield = nearestStandingWall(room, enemy.pos, 69);
        const nearestUnitD = inReach.length ? Math.min(...inReach.map(u => distPx(enemy.pos, u.pos))) : Infinity;
        if (hitShield && hitShield.d <= nearestUnitD) {
          if (now < (enemy.nextStrike ?? 0)) continue;
          enemy.nextStrike = now + bpInterval;
          enemy.struck = true;
          const { w, s } = hitShield;
          s.hp -= enemy.power * bpBite;
          if (hitShield.gate) w.hp = Math.max(0, s.hp);
          else w.hp = (w.shields ?? []).reduce((sum, x) => sum + Math.max(0, x.hp), 0);
          const kb = Math.hypot(enemy.pos.x - s.x, enemy.pos.y - s.y);
          let ux = kb > 0 ? (enemy.pos.x - s.x) / kb : 0, uy = kb > 0 ? (enemy.pos.y - s.y) / kb : -1;
          if (kb === 0) { const sc = tileCenter(SEED_TILE)!; const sl = Math.hypot(enemy.pos.x - sc.x, enemy.pos.y - sc.y) || 1; ux = (enemy.pos.x - sc.x) / sl; uy = (enemy.pos.y - sc.y) / sl; }
          enemy.pos = { x: enemy.pos.x + ux * 69, y: enemy.pos.y + uy * 69 };
          enemy.target = null;
          witness(s, enemy.pos, w.hue && w.hue !== "unaligned" ? w.hue : "unaligned", "dark", true, s.hp <= 0);
          if (s.hp <= 0) {
            if (hitShield.gate) {
              room.workings = room.workings.filter(x => x !== w);
              tell(room, `${w.name} is struck through and falls — the ${enemy.label} is shoved back, and the road opens where the Gate stood.`);
            } else {
              w.shields = (w.shields ?? []).filter(x => x.hp > 0);
              tell(room, `A shield of ${w.name} is struck through and falls — the ${enemy.label} is shoved back, and the line opens there.`);
              if (!w.shields.length) {
                room.workings = room.workings.filter(x => x !== w);
                tell(room, `${w.name} stands no more — its last shield has fallen.`);
              }
            }
          } else if (hitShield.gate) {
            tell(room, `${w.name} takes the ${enemy.label}'s blow (${s.hp} HP stands) — the dark cannot pass it, and is shoved back.`);
          } else {
            tell(room, `${w.name}'s shield takes the ${enemy.label}'s blow (${s.hp} HP stands) — and shoves it back.`);
          }
          continue;
        }
      }
      // DEFENCE WORKS (the battle port — Twelve #1): the
      // homeland's wall hack, at the Table's interception
      // measure. A living rockwall stone — or a bramble
      // MOTE — standing in the dark's face (within 0.75 of a
      // hex, and no standing light nearer) is hacked for 1
      // instead of a strike: the strike is spent, the node
      // bears the harm, and a node worn to nothing hinders
      // no more. A bramble's TRUE nodes are never hacked —
      // they stand while their defender stands, as the
      // homeland holds them.
      {
        let hackWork: Working | null = null;
        let hackNode: NonNullable<Working["nodes"]>[number] | null = null;
        let hackD = Infinity;
        for (const w of room.workings) {
          if ((w.engine !== "rockwall" && w.engine !== "bramble") || !w.nodes) continue;
          for (const n of w.nodes) {
            if (n.hp <= 0) continue;
            if (w.engine === "bramble" && !n.mote) continue; // true nodes are never hacked
            const d = distPx(enemy.pos, n);
            if (d <= 0.75 * 69 && d < hackD) { hackD = d; hackWork = w; hackNode = n; }
          }
        }
        const nearestUnitD2 = inReach.length ? Math.min(...inReach.map(u => distPx(enemy.pos, u.pos))) : Infinity;
        if (hackWork && hackNode && hackD <= nearestUnitD2) {
          if (now < (enemy.nextStrike ?? 0)) continue;
          enemy.nextStrike = now + bpInterval;
          enemy.struck = true;
          hackNode.hp -= WALL_HACK_DMG;
          hackWork.hp = (hackWork.nodes ?? []).reduce((sum, x) => sum + Math.max(0, x.hp), 0);
          witness({ x: hackNode.x, y: hackNode.y }, enemy.pos, hackWork.hue && hackWork.hue !== "unaligned" ? hackWork.hue : "unaligned", "dark", true, hackNode.hp <= 0);
          if (hackNode.hp <= 0) {
            tell(room, hackWork.engine === "rockwall"
              ? `A stone of ${hackWork.name} is hacked through and falls — the ${enemy.label} stands in the gap.`
              : `A mote of ${hackWork.name} is hacked down by the ${enemy.label} — the thicket thins there.`);
            if (hackWork.engine === "rockwall" && !(hackWork.nodes ?? []).some(n => n.hp > 0)) {
              room.workings = room.workings.filter(x => x !== hackWork);
              tell(room, `${hackWork.name} stands no more — its last stone has fallen.`);
            }
          }
          continue;
        }
      }
      if (inReach.length > 0) {
        if (now < (enemy.nextStrike ?? 0)) continue;
        enemy.nextStrike = now + bpInterval;
        // The dark answers — under FATE: a d20 against the
        // victim's Armor Class (its toughness). The dark's
        // element is the curse's own — no element bonus; its
        // level steps lend what they lend. A landed blow's
        // harm is its power in d6, summed, mitigated, and
        // the SHIELD burns before the body. The written
        // light answers a landed blow as it always has.
        const blowOnce = async (): Promise<void> => {
          const standingNow = standingUnits(room).filter(u => distPx(enemy.pos, u.pos) <= bpReachPx);
          if (!standingNow.length) return;
          let victim: FieldUnit;
          if (enemy.kind === "unraveler") victim = standingNow.reduce((a, b) => (b.card.power > a.card.power ? b : a));
          else if (enemy.kind === "fray") victim = standingNow.reduce((a, b) => (b.hp < a.hp ? b : a));
          else victim = standingNow[Math.floor(Math.random() * standingNow.length)];
          enemy.struck = true;
          const roll = dN(20);
          const bonus = fateLevelBonus(enemy.lvl);
          // THE AWOKIN'S AC, one reckoning (awokinAcFor): its
          // toughness, the zodiac's Awokin AC (acBonusOf,
          // Recovery #1), its Tender's company AC — THE
          // WARDEN'S +4 and THE SAGE'S +2 alike (the Company
          // Bonuses, Recovery R7) — and the prepared
          // bastion's walls.
          const ac = awokinAcFor(room, victim);
          const hit = roll === 20 || (roll !== 1 && roll + bonus >= ac);
          if (!hit) {
            witness(enemy.pos, victim.pos, "dark", "dark", false, false);
            if (roll === 1) tell(room, `The ${enemy.label}'s blow goes wide — a cast of one.`);
            return;
          }
          // Brand Walker (tranche one): dark standing beside
          // a holder's FIRE working strikes at −1 power —
          // lit, and wary.
          const wary = room.workings.some(w => w.hue === "fire"
            && workingEffects(seatByKey(room, w.ownerKey)?.expKey).brandWalker
            && workingBeside(w, enemy.hex, boardOf(room)));
          // FATE'S MITIGATION reads the victim's own hide: its
          // toughness plus its Tender's company AC (the
          // Warden's +4, the Sage's +2 — the Company Bonuses,
          // Recovery R7), the same term the homeland's
          // victimAC carries into homelandFateMitigate. The
          // bastion's +3 stands only in the roll above: walls
          // turn blows aside, they do not thicken the hide.
          let dmg = bpBite * fateMitigate(fateDarkDamage(wary ? { ...enemy, power: Math.max(0, enemy.power - 1) } : enemy, roll === 20), victim.card.toughness + companyAcBonusFor(seatByKey(room, victim.ownerKey)?.classKey, seatByKey(room, victim.ownerKey)?.expKey), enemy.lvl);
          const edgeWards = room.workings.filter(w => w.kind === "ward" && w.ownerKey === victim.ownerKey &&
            ((w.hexA === enemy.hex && w.hexB === victim.hex) || (w.hexA === victim.hex && w.hexB === enemy.hex)));
          const seal = edgeWards.find(w => w.engine === "seal");
          if (seal && dmg > 0) {
            dmg = 0;
            // THE WALL THAT ANSWERS (tranche one): a keystone
            // holder's Seal answers with the STRIKER'S OWN
            // power; otherwise the snapshotted riposte (the
            // Answer already baked in at the cast). Millwright
            // deepens the brightening wherever it applies.
            const sealEff = workingEffects(seatByKey(room, seal.ownerKey)?.expKey);
            const brightTerm = engineBright(room, victim.ownerKey) ? (seal.nums.brightBonus ?? 1) + (sealEff.millwright ? 1 : 0) : 0;
            enemy.hp -= (sealEff.keystoneRiposte ? enemy.power * bpBite : (seal.nums.riposte ?? 3)) + brightTerm;
            seal.stops++;
            // The Remembering Ray keeps this tale too.
            const sealSeat = seatByKey(room, seal.ownerKey);
            if (sealEff.rememberingRay && sealSeat?.expKey) void awardTenderExp(sealSeat.expKey, 1).catch(() => {});
            // War Warden (tranche one): the stopped strike
            // splashes — the striker's hex-neighbours are
            // wounded for 1 by the ward's answering light.
            if (sealEff.warWarden) {
              for (const nHex of neighborsOf(enemy.hex, boardOf(room))) {
                const nDark = darkAt(room, nHex);
                if (nDark && nDark !== enemy) {
                  nDark.hp -= 1;
                  if (nDark.hp <= 0) fellDark(room, nDark, sealSeat ?? null);
                }
              }
            }
            witness(victim.pos, enemy.pos, seal.hue && seal.hue !== "unaligned" ? seal.hue : "unaligned", "light", true, enemy.hp <= 0);
            // The Seal's health rating (Nigel, 2026-10-17):
            // every blow it stops costs it that blow's power.
            seal.hp -= enemy.power * bpBite;
            tell(room, `${seal.name} stops the ${enemy.label}'s strike cold — and answers it.`);
            if (enemy.hp <= 0) {
              // ONE DOOR (the battle port): the riposte's
              // kill rides fellDark whole — the personal
              // take and Swallow the Heart now ride it too,
              // as they ride every other felling at this
              // Table; its own unravel line is kept.
              fellDark(room, enemy, sealSeat ?? null, null, { unravelLine: `The ${enemy.label} unravels on the Seal's light!` });
            }
            if (seal.stops >= (seal.nums.stops ?? 3)) {
              room.workings = room.workings.filter(w => w !== seal);
              tell(room, `${seal.name} has stopped its third strike; its light goes out, spent and honored.`);
            } else if (seal.hp <= 0) {
              room.workings = room.workings.filter(w => w !== seal);
              tell(room, `${seal.name} is worn through by the blows it stopped; its light goes out, spent and honored.`);
            }
          }
          const trees = edgeWards.find(w => w.engine === "trees");
          if (dmg > 0 && trees) {
            trees.hp -= dmg;
            dmg = 0;
            tell(room, `${trees.name} take the blow meant for ${victim.card.name}.`);
            if (trees.hp <= 0) {
              room.workings = room.workings.filter(w => w !== trees);
              tell(room, `${trees.name} are broken — for this battle. The seed remembers them.`);
            }
          }
          // PASSIVE WALLS (Phase C): a stone / root hand's wall
          // on the edge between the striker's hex and the
          // victim's takes the blow the way the Trees do —
          // whoever owns the victim; a wall is a wall. (This
          // strike-side answer is the only blocking the Table's
          // wards have ever had: movement is never blocked.)
          const passiveWall = room.workings.find(w => w.kind === "ward" && w.engine === "passive" &&
            ((w.hexA === enemy.hex && w.hexB === victim.hex) || (w.hexA === victim.hex && w.hexB === enemy.hex)));
          if (dmg > 0 && passiveWall) {
            passiveWall.hp -= dmg;
            dmg = 0;
            tell(room, `${passiveWall.name} takes the blow meant for ${victim.card.name}.`);
            if (passiveWall.hp <= 0) {
              room.workings = room.workings.filter(w => w !== passiveWall);
              room.passiveRearm ??= new Map();
              room.passiveRearm.set(`${edgeKeyOf(passiveWall.hexA ?? "", passiveWall.hexB ?? "")}|${passiveWall.ownerKey}`, now + BEAT_MS);
              tell(room, `${passiveWall.name} is broken — the hand that raised it will raise it again.`);
            }
          }
          let felled = false;
          if (dmg > 0) {
            if (enemy.kind === "tangle") victim.pinnedUntil = Math.max(victim.pinnedUntil ?? 0, now + BEAT_MS);
            let wound = dmg;
            if (victim.shield > 0) {
              const absorbed = Math.min(victim.shield, wound);
              victim.shield -= absorbed;
              wound -= absorbed;
            }
            victim.hp -= wound;
            felled = victim.hp <= 0;
          }
          witness(enemy.pos, victim.pos, "dark", "dark", true, felled);
          if (roll === 20) tell(room, `The ${enemy.label} rolls a natural twenty — the blow lands true and terrible!`);
          if (felled) {
            noteDissipation(room, victim);
            removeUnit(room, victim);
            tell(room, `The ${enemy.label} unravels ${victim.card.name} — it dissipates to its Tender's roster.`);
          }
        };
        await blowOnce();
      } else if (standing.length === 0) {
        // Nothing stands: the shield law leaves the Tenders
        // bare — but the blow lands only at the gate. Beyond
        // it, steering brings the dark on.
        if (ringOf(enemy.hex) > 1) continue;
        if (now < (enemy.nextStrike ?? 0)) continue;
        enemy.nextStrike = now + bpInterval;
        const bare = [...room.players.values()].filter(p => !p.watcher && !p.storytender && !p.fallen);
        if (bare.length === 0) continue;
        const tender = bare[Math.floor(Math.random() * bare.length)];
        // The Thickened Skin (the Heart's spine, 2026-10-18):
        // strikes against the Tender are blunted by the
        // stars' tenderSkin clauses, never below 1.
        const skinAmt = tender.expKey ? heartEffects(tender.expKey).skinAmount : 0;
        const roll = dN(20);
        // THE PREPARED BASTION (Station 4): the host himself
        // stands behind the same walls as his Awokin. THE
        // ZODIAC (Recovery #1): his Tender AC clauses stand
        // here too — this path never read acBonusOf (that
        // sum is his Awokin's), it reads tenderAc by name.
        // The reckoning itself is tenderAcFor's, above — the
        // one helper the storyteller's party cards read too.
        const ac = tenderAcFor(room, tender);
        const hit = roll === 20 || (roll !== 1 && roll + fateLevelBonus(enemy.lvl) >= ac);
        if (tender.pos) witness(enemy.pos, tender.pos, "dark", "dark", hit, false);
        if (hit) {
          const blow = Math.max(1, enemy.power * bpBite - skinAmt);
          tender.tenderHp -= blow;
          if (tender.tenderHp <= 0) {
            tender.tenderHp = 0;
            tender.fallen = true;
            tell(room, `${tender.name} has fallen. The Bastion mourns — and fights on.`);
          }
        }
      } else {
        // Light stands, but beyond claw's reach: steering
        // (in integrate) closes the distance.
      }
    }
    // THE CURSE WITHERS, THE LIGHT GRINDS — settled by
    // settleCurseWithering below, on this same clock; the
    // workings written on cursed ground wither beside their
    // guests, by settleWorkingWithering. Both also run on the
    // room's standing pulse when no battle is called (the
    // fix of 2026-10-20: the curse does not wait for a wave).
    settleCurseWithering(room, dtSec);
    settleWorkingWithering(room, dtSec);
    settleStandingAttunement(room, dtSec);
    // THE SEED ASSAULTED (campaign, TABLE-DESIGN §4.4, made
    // physical by the Instance Map): dark standing AT THE
    // GATE — the seed's own ring — EXPOSED, with no standing
    // light able to reach it (the light strikes two tiles
    // out), claws the star-seed: the bank bleeds at the sum
    // of the exposed crawlers' power, as a rate, until a
    // guard is marched to the gate, the crawlers are felled,
    // or the bank — the Bastion's body — is gone. Exposure is
    // reckoned crawler by crawler: a guard posted on the far
    // ring does not cover the opposite gate, and a siege
    // there is a patrol's errand. An earlier draft also
    // required that no cast be affordable — but a full hand
    // never held the dark off a heart it had already reached;
    // only light at the gate does. That clause froze doom
    // itself: harvest kept the bank fat, a cast stayed
    // "affordable" forever, and the Bastion could neither
    // fall nor be saved (probe40's stall). Casting is the
    // ANSWER to the assault, not a shield against it.
    if (room.campaign && !room.campaign.over && room.campaign.seeded && room.battle.active && room.dark.size > 0) {
      const c = room.campaign;
      const standing = standingUnits(room);
      const exposed = [...room.dark.values()].filter(e => !isMoving(e) && ringOf(e.hex) <= 1 && !standing.some(u => distPx(u.pos, e.pos) <= columnPx(ELEMENT_REACH[u.card.element] ?? 2)));
      if (exposed.length) {
        const drain = exposed.reduce((s, e) => s + e.power, 0) * dtSec / (BEAT_MS / 1000);
        if (drain > 0) {
          c.bank = Math.max(0, c.bank - drain);
          if (now - (room.assaultToldAt ?? 0) > 5000 || c.bank <= 0) {
            room.assaultToldAt = now;
            tell(room, `No light guards the heart — the dark turns on the star-seed. The bank bleeds (✦${Math.floor(c.bank)} remains). March a guard to the gate, cast something, anything, or lose the light.`);
          }
          if (c.bank <= 0) {
            settleShardsAndFade(room);
            endCampaign(room, "fallen");
          }
        }
      }
    }
    // Endings.
    const seatedAlive = [...room.players.values()].filter(p => !p.watcher && !p.storytender && !p.fallen);
    if (room.dark.size === 0 && (room.pendingDark?.length ?? 0) === 0 && room.battle.active) {
      // THE FIELD IS BROKEN, NOT ENDED (Nigel, 2026-10-25:
      // "Make sure the discord table doesn't have rounds
      // that cause awoken to dissipate when all enemies are
      // killed"). A dark-cleared moment is a WAVE BREAK, not
      // a battle's true end: the mode reckonings below pay
      // as they always paid, but NO fielded Awokin is swept
      // for it — only an Awoken's fall dissipates her in
      // battle, and the battle-end sweep now stands only at
      // the true ends: a bastion's day decided (its own
      // branch, below), a campaign turned home or fallen
      // (endCampaign), and the party-down ending beneath
      // this one, where the battle itself collapses. The
      // branch also waits for the held deal: dark still
      // owed to the field (room.pendingDark) means the
      // field is not broken yet, however empty it stands.
      settleShardsAndFade(room);
      endBattle(room);
      if (room.bastion?.begun && !room.bastion.resolved) {
        tell(room, "The dark is broken at the bastion — the field breathes again.");
        for (const p of seatedAlive) await payBattleExp(room, p, 5, "A bastion held together pays together.");
        await resolveBastionVictory(room);
        // A bastion's victory IS a true end — the call is
        // decided and its battle is over: after the victory
        // pays its standing survivors, fielded non-party
        // Awokin truly dissipate, as at every true end.
        dissipateFieldedNonParty(room);
      } else if (room.campaign) {
        tell(room, `The Unraveling is broken. The bank stands at ✦${Math.floor(room.campaign.bank)} — the Storytender may deal again, call a rest, or turn the campaign home.`);
        room.battle.wave++;
      } else {
        tell(room, "The dark is broken — the field breathes again.");
        for (const p of seatedAlive) {
          p.energy = Math.min(p.maxEnergy + 10, p.energy + 5);
          await payBattleExp(room, p, 5, "A field broken together pays together.");
        }
        // The fallen rise at the break, at half their ward
        // — the rise the removed Begin button used to carry
        // between waves, now the field's own, needing no
        // hand to call it.
        for (const p of room.players.values()) {
          if (p.fallen) { p.fallen = false; p.tenderHp = Math.ceil(p.maxTenderHp / 2); }
        }
      }
    } else if (seatedAlive.length === 0 && room.battle.active) {
      settleShardsAndFade(room);
      let casualPartyDown = false;
      if (room.campaign && !room.campaign.over && room.field.size === 0 && room.dark.size > 0) {
        // Every Tender down, the field empty, the dark
        // standing: nothing shields the seed. It falls.
        endCampaign(room, "fallen");
      } else if (room.bastion?.begun && !room.bastion.resolved) {
        endBattle(room);
        await resolveBastionDefeat(room);
        // The column's held remainder goes with its battle:
        // a defeated call deals no second act from beyond
        // the ring.
        room.pendingDark = [];
      } else {
        endBattle(room);
        if (!room.campaign) casualPartyDown = true;
        tell(room, room.campaign
          ? `The party is down. The Storytender may call a rest and raise them, or turn the campaign home.`
          : `The dark holds the field. The fallen rise at half their ward as it goes quiet — and the dark will find its way in again on its own.`);
      }
      room.dark.clear();
      // The battle has ended in the dark's keeping — a TRUE
      // END (the battle itself has collapsed, not a wave
      // broken): fielded non-party Awokin truly dissipate,
      // as the standing law holds at every true end.
      dissipateFieldedNonParty(room);
      // The free field's fallen rise at half their ward as
      // the field goes quiet — the rise the removed Begin
      // button used to carry when no seat stood (its own
      // law: "when no seat stands, the fallen begin it
      // themselves and rise at half"), now the field's own.
      if (casualPartyDown) {
        for (const p of room.players.values()) {
          if (p.fallen) { p.fallen = false; p.tenderHp = Math.ceil(p.maxTenderHp / 2); }
        }
      }
    }
    sendState(room);
  } finally {
    room.battle.ticking = false;
  }
}

function handleConnection(ws: WebSocket, req?: { headers?: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } }): void {
  // The address guessing is stilled by (behind the proxy,
  // the forwarded word names the guest; else the socket).
  const guestIp = String(req?.headers?.["x-forwarded-for"] ?? "").split(",")[0].trim() || req?.socket?.remoteAddress || "unknown";
  let room: Room | null = null;
  let player: Player | null = null;

  const fail = (message: string) => {
    try { ws.send(JSON.stringify({ type: "joinError", message })); } catch {}
    try { ws.close(); } catch {}
  };

  ws.on("message", async (raw) => {
    // The Grimoire is a living book: a tuning saved in the
    // workshop is in the referee's hands by the next message.
    await refreshGrimoire().catch(() => {});
    let msg: any;
    try { msg = JSON.parse(String(raw)); } catch { return; }
    if (!msg || typeof msg.type !== "string") return;

    // ANSWER A CALL (Nigel, 2026-10-17): a seated player with
    // a key rises from this room and takes their seat in the
    // call's own room — their company, their standing, and
    // their Awoken travel with them. The key is the invitation:
    // any open call's key seats whoever carries it.
    if (msg.type === "switchRoom") {
      if (!room || !player) return;
      // JOIN BY CODE (Nigel, 2026-12-20): a seated guest
      // carrying a host's code rises and takes their seat in
      // the host's room, on the host's open world — wherever
      // their Discord window was opened. The code joins the
      // room; a word-kept land still asks its word.
      if (typeof msg.joinCode === "string" && msg.joinCode.trim()) {
        const me = player;
        if (joinCodeGuessingStilled(guestIp)) { ws.send(JSON.stringify({ type: "error", message: "Too many wrong codes from this door — wait a while, then try the code again." })); return; }
        const target = roomForJoinCode(msg.joinCode);
        if (!target) { noteJoinCodeFail(guestIp); ws.send(JSON.stringify({ type: "error", message: "No open world answers to that code — it may have closed, or the code is mistyped." })); return; }
        if (room.id === target.id) { ws.send(JSON.stringify({ type: "error", message: "You already sit in that world." })); return; }
        if (room.battle.active) { ws.send(JSON.stringify({ type: "error", message: "Not mid-battle — the dark does not wait for travellers." })); return; }
        const seatedThere = [...target.players.values()].filter(p => !p.watcher && !p.storytender).length
          + [...target.away.values()].filter(h => !h.player.watcher && !h.player.storytender).length;
        const alreadySeated = [...target.players.values()].some(p => p.key === me.key) || target.away.has(me.key);
        if (!me.watcher && !alreadySeated && seatedThere >= MAX_SEATED) { ws.send(JSON.stringify({ type: "error", message: `That world is full — ${MAX_SEATED} seats stand there already.` })); return; }
        if (!me.watcher && target.hosted?.privacy === "password" && me.expKey !== target.hosted.ownerKey) {
          const given = typeof msg.tablePassword === "string" ? msg.tablePassword : "";
          if (!given || !target.hosted.passwordHash || !verifyPassword(given, target.hosted.passwordHash)) {
            ws.send(JSON.stringify({ type: "error", needsPassword: true, message: given
              ? `That is not the word ${target.hosted.hostName}'s land is kept by — the door stays shut.`
              : `That world stands on ${target.hosted.hostName}'s land, kept by a word. Speak the table's word with the code to take your seat.` }));
            return;
          }
        }
        const old = room;
        old.players.delete(ws);
        tell(old, `${me.name} rises to join a friend's world elsewhere.`);
        sendState(old);
        room = target;
        room.sky = await currentSky();
        // A held seat of their own in that room returns whole.
        const held = room.away.get(me.key);
        if (held && held.player !== me) { room.away.delete(me.key); player = held.player; }
        player = me; room.players.set(ws, player);
        me.hex = undefined;
        me.pos = undefined;
        me.target = null;
        assignLanding(room, me);
        ensureTenderHex(room, me);
        tell(room, `${me.name} joins by the host's code and takes a seat on ${room.hosted?.hostName ?? "the host"}'s land, Awokin in hand.`);
        sendState(room);
        return;
      }
      const k = String(msg.callKey ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      const call = sqlite.prepare("SELECT * FROM bastion_calls WHERE join_key = ? AND state = 'open'").get(k) as any;
      if (!call) { ws.send(JSON.stringify({ type: "error", message: "No open call answers to that key — it may have ended, or the key is mistyped." })); return; }
      const targetId = `call-${k.toLowerCase()}`;
      if (room.id === targetId) { ws.send(JSON.stringify({ type: "error", message: "You already sit at that call's table." })); return; }
      if (room.battle.active) { ws.send(JSON.stringify({ type: "error", message: "Not mid-battle — the dark does not wait for travellers." })); return; }
      const target = await getRoom(targetId);
      const seatedThere = [...target.players.values()].filter(p => !p.watcher && !p.storytender).length;
      if (!player.watcher && seatedThere >= MAX_SEATED) { ws.send(JSON.stringify({ type: "error", message: `That call's table is full — ${MAX_SEATED} seats stand there already. You may still watch.` })); return; }
      const old = room;
      old.players.delete(ws);
      tell(old, `${player.name} rises to answer a call elsewhere.`);
      sendState(old);
      room = target;
      room.sky = await currentSky();
      room.players.set(ws, player);
      player.hex = undefined;
      player.pos = undefined;
      player.target = null;
      assignLanding(room, player);
      ensureTenderHex(room, player);
      tell(room, `${player.name} answers the ${String(call.kind).toUpperCase()} call — key ${k} — and takes a seat, Awokin in hand.`);
      sendState(room);
      return;
    }

    if (msg.type === "join") {
      if (room) return; // one seat per socket
      // JOIN BY KEY (Nigel, 2026-10-17): a call key names its
      // own room — whoever enters it sits at that call's table,
      // wherever the Table was opened from.
      let roomId = String(msg.room || "the-table").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "the-table";
      let joinCall: any = null;
      if (typeof msg.callKey === "string" && msg.callKey.trim()) {
        const k = msg.callKey.toUpperCase().replace(/[^A-Z0-9]/g, "");
        const call = sqlite.prepare("SELECT id, kind, owner_key FROM bastion_calls WHERE join_key = ? AND state = 'open'").get(k) as any;
        if (!call) { fail("No open call answers to that key — it may have ended, or the key is mistyped."); return; }
        joinCall = call;
        roomId = `call-${k.toLowerCase()}`;
      }
      // JOIN BY CODE (Nigel, 2026-12-20): the code names the
      // host's room outright, over whatever instance or
      // channel the guest's Discord window opened in. A
      // wrong, lapsed or revoked code is one plain refusal
      // that reveals no world; guessing is stilled by count.
      let joinByCode = false;
      if (typeof msg.joinCode === "string" && msg.joinCode.trim()) {
        if (joinCodeGuessingStilled(guestIp)) { fail("Too many wrong codes from this door — wait a while, then try the code again."); return; }
        const target = roomForJoinCode(msg.joinCode);
        if (!target) { noteJoinCodeFail(guestIp); fail("No open world answers to that code — it may have closed, or the code is mistyped."); return; }
        roomId = target.id;
        joinByCode = true;
      }
      let key = "";
      let name = "";
      let watcher = false;
      // A seat the server can name a Tender behind, whichever
      // door proved her: the web seat proves her at the join
      // itself (below); a Discord seat's binding is read where
      // the seat is built. The bound road keys off this.
      let seatTenderId: number | null = null;
      if (msg.watch === true) {
        watcher = true;
        key = `watch:${randomUUID()}`;
        name = String(msg.name || "A Watcher").slice(0, 40) || "A Watcher";
      } else if (typeof msg.authToken === "string" && authTokens.has(msg.authToken)) {
        const user = authTokens.get(msg.authToken)!;
        key = `discord:${user.id}`;
        name = user.name.slice(0, 60);
      } else if (typeof msg.tenderToken === "string" && msg.tenderToken) {
        // THE WEB SEAT (the door build, 2026-10-25): a Tender
        // signed in on the site takes her seat from the game's
        // own session — the token is read against the session
        // record by tenderFromToken, and the Tender it names
        // is this seat's truth. A name the client merely
        // claims is never a seat: this road, the Discord road
        // and the doorway test below are the only roads that
        // seat anyone.
        const tender = await tenderFromToken(msg.tenderToken).catch(() => null);
        if (!tender) {
          fail("That sign-in has faded — sign in as your Tender in the game, then take this door again.");
          return;
        }
        seatTenderId = tender.id;
        key = `web:${tender.id}`;
        name = (await tenderDisplayName(tender.id)) ?? tender.tenderName ?? "A Tender";
      } else if (!TABLE_CONFIGURED && typeof msg.devName === "string" && msg.devName.trim()) {
        // Doorway-test seats exist only while Discord itself is not
        // configured on the server. Once it is, a name at the Table is
        // a Discord name, proven by sign-in — never merely claimed.
        name = msg.devName.trim().slice(0, 40);
        key = `dev:${name.toLowerCase().replace(/\s+/g, "-")}`;
      } else {
        fail(TABLE_CONFIGURED
          ? "That seat needs a Discord sign-in. Reopen the Table from the voice channel, or watch instead."
          : "Give a name to take your seat.");
        return;
      }
      // THE CLASS GATE STANDS AT THIS DOOR TOO (the gate
      // getTableBindCode keeps for the Discord road, in its
      // own words): a seat that IS a Tender is a Tender's
      // seat only once she has chosen a class. The Discord
      // road meets the gate when its binding code is minted;
      // the web seat carries no code, so the gate is kept
      // here, at the join itself — the web door is no hole
      // in it.
      if (seatTenderId !== null) {
        const progress = await getTenderProgress(tenderOwnerKey(seatTenderId)).catch(() => null);
        if (!progress?.classKey) {
          fail("The Table seats only Tenders who have chosen a class — the choosing waits on your character sheet, at Lv 3 and beyond.");
          return;
        }
      }
      room = await getRoom(roomId);
      room.sky = await currentSky();
      // AWAY SEATS (Nigel, 2026-10-19): a returning Tender is
      // handed their own seat back whole — never re-dealt,
      // never re-landed. Two roads home: the same identity
      // still sits live on a stale socket (the new arrival
      // takes the seat over), or the seat stands held in the
      // away registry since their connection dropped.
      if (!watcher) {
        for (const [oldWs, seated] of room.players) {
          if (seated.key !== key) continue;
          room.players.delete(oldWs);
          try { oldWs.close(); } catch {}
          player = seated;
          // THE DISCORD DOOR AMENDMENT (2026-11-08): a held
          // seat returns whole, but the tutorial-at-home
          // reading is a reading of the account's standing
          // TODAY — the road may have begun at home while the
          // seat stood held — so the reclaim re-reads it for a
          // bound seat (its expKey is its Tender's owner key)
          // before the state goes out.
          if (player.expKey?.startsWith("tender:")) {
            player.tutorialHomeWaiting = tutorialHomeWaitingFor(player.expKey);
          }
          room.players.set(ws, player);
          tell(room, `${player.name} returns to the Table — their seat was held.`);
          sendState(room);
          return;
        }
        const heldSeat = room.away.get(key);
        if (heldSeat) {
          room.away.delete(key);
          player = heldSeat.player;
          if (player.expKey?.startsWith("tender:")) {
            player.tutorialHomeWaiting = tutorialHomeWaitingFor(player.expKey);
          }
          room.players.set(ws, player);
          tell(room, `${player.name} returns to the Table — their seat was held.`);
          sendState(room);
          return;
        }
      }
      // THE STORYTELLER'S SEAT (Campaign Build 1, Nigel,
      // 2026-10-21): no one arrives AS the storyteller. Every
      // participant takes an ordinary seat at the door; the
      // campaign's storyteller seat stands unclaimed until a
      // seated participant claims it in the room (the
      // claimStoryteller road below), and the campaign record
      // — never the door — says who holds it. A returning
      // holder's seat comes back whole through the reclaim
      // roads above, flag and all.
      const seatedCount = [...room.players.values()].filter(p => !p.watcher).length
        + [...room.away.values()].filter(h => !h.player.watcher).length;
      // A code arrival at a full world is refused plainly —
      // they came for that world, and silently watching it
      // would read as the code half-working. Every other
      // arrival keeps the standing law below.
      if (joinByCode && !watcher && seatedCount >= MAX_SEATED) {
        fail(`That world is full — ${MAX_SEATED} seats stand there already.`);
        return;
      }
      if (!watcher && seatedCount >= MAX_SEATED) watcher = true; // a full table seats no ninth tender; watchers are welcome
      // THE LAND'S DOOR (Twelve #2; Nigel, 2026-10-24 19:05):
      // a room standing on a kept land checks the word when a
      // NEW seat is made — our layer's word, never Discord's —
      // and only then: held seats reclaimed above are never
      // asked twice for one sitting, a joiner a full table has
      // turned to watching holds no seat and speaks no word,
      // and the host's own seat is never asked. The refusal
      // rides the join door's own road (joinError) with
      // needsPassword set, so the door can ask for the word
      // and try again — no other flow gains a gate.
      if (!watcher && room.hosted && room.hosted.privacy === "password") {
        let joinerKey: string | null = null;
        if (key.startsWith("discord:")) {
          const tid = await bindingFor(key.slice("discord:".length));
          if (tid !== null) joinerKey = tenderOwnerKey(tid);
        } else if (seatTenderId !== null) {
          joinerKey = tenderOwnerKey(seatTenderId);
        }
        if (joinerKey !== room.hosted.ownerKey) {
          const given = typeof (msg as { tablePassword?: unknown }).tablePassword === "string" ? (msg as { tablePassword: string }).tablePassword : "";
          if (!given || !room.hosted.passwordHash || !verifyPassword(given, room.hosted.passwordHash)) {
            try {
              ws.send(JSON.stringify({
                type: "joinError", needsPassword: true,
                message: given
                  ? `That is not the word ${room.hosted.hostName}'s land is kept by — the door stays shut.`
                  : `This room stands on ${room.hosted.hostName}'s land, and its door is kept by a word. Speak the table's word to take your seat.`,
              }));
            } catch { /* the socket is closing */ }
            try { ws.close(); } catch { /* already gone */ }
            return;
          }
        }
      }
      const profile = watcher ? { notes: "", inventory: [] as string[] } : await loadProfile(key, name);
      // A bound seat's wheel company is its Tender's party
      // (the strict party law), and its energy is that
      // roster's own calculation by the game's one law — all
      // of it. An unbound seat brings the whole stand-in pool
      // as its company and a stand-in's portion of energy.
      // Nothing is DEALT any more (the wheel law, 2026-10-21):
      // the company is built, in the party's own order.
      let company: TableCard[] = [];
      let companySource: TableCard[] | undefined;
      let elsewhereCards: { name: string; element: string; where: "fielded" | "staged" }[] = [];
      let bound: string | null = null;
      let stagedDeal = false;
      let energy = 12;
      let maxEnergy = 12;
      let tenderLevel = 1;
      let healTier = healTierForLevel(1);
      let healAmount = healAmountForLevel(1);
      let wardRuneUnlocked = false;
      let boundDoorSpellKey: string | null = null;
      let boundStartingSpellKey: string | null = null;
      let boundUnlockedSpells: string[] | null = null;
      let boundTutorialHome = false;
      let maxTenderHp = tenderMaxHpForLevel(1);
      let expKey: string | null = null;
      let boundClassKey: string | null = null;
      let boundWeaponKey: string | null = null;
      let boundWeaponContract: WeaponContract | null = null;
      if (!watcher) {
        // A seat stands bound when the server can name the
        // Tender behind it: a Discord seat by its binding, a
        // web seat by the session that proved her at the door.
        const tenderId = seatTenderId ?? (key.startsWith("discord:") ? await bindingFor(key.slice("discord:".length)) : null);
        if (tenderId !== null) {
          // An INSTANCE's host (Station 4) brings the staged
          // company alone as its wheel company — the bastion's
          // cargo, from the first push; any other seat, and any
          // guest of the instance, brings its party.
          const instanceHost = joinCall?.kind === "instance" && joinCall.owner_key === tenderOwnerKey(tenderId);
          stagedDeal = instanceHost;
          const cards = await companyForTender(tenderId, instanceHost ? { stagedOnly: true } : undefined).catch(() => [] as TableCard[]);
          // A BOUND SEAT IS ITS TENDER'S, EMPTY COMPANY OR NO
          // (the strict party law, 2026-10-21): the build
          // above brings the party alone, so a Tender who
          // keeps no party has NO company — nothing summonable
          // — and the seat must still stand bound (its energy,
          // its class, its party display), or the Zodiac's
          // deck screen could never fill its party and the
          // strict law would strand the unprepared at a
          // stand-in's table. The stand-in pool below is for
          // seats with no Tender behind them at all — never
          // for a bound Tender whose party is simply
          // uncomposed. (The class was already read on the
          // empty road before, found 2026-10-20, so the figure
          // at the Table is the Tender's true class.)
          company = cards;
          // The company's honest margin (the Fix Pass): who
          // was kept back for place, and where they stand.
          elsewhereCards = await elsewhereForTender(tenderId, instanceHost ? { stagedOnly: true } : undefined).catch(() => [] as { name: string; element: string; where: "fielded" | "staged" }[]);
          bound = await tenderDisplayName(tenderId);
          maxEnergy = await calculateMaxEnergy(tenderOwnerKey(tenderId)).catch(() => 12);
          energy = maxEnergy;
          expKey = tenderOwnerKey(tenderId);
          // THE DISCORD DOOR (ENTRANCE BUILD 3): the door's
          // grant rides the seat — the chosen starting spell
          // is this Tender's from Lv 1 at this Table too.
          boundDoorSpellKey = entranceSpellKeyFor(expKey);
          // THE DISCORD DOOR AMENDMENT (2026-11-08): a seat
          // whose Tender arrived through the Discord door
          // carries whether its tutorial still waits at home,
          // so the face can offer the way back to it.
          boundTutorialHome = tutorialHomeWaitingFor(expKey);
          const progress = await getTenderProgress(tenderOwnerKey(tenderId)).catch(() => null);
          boundClassKey = progress?.classKey ?? null;
          boundWeaponKey = progress?.weaponKey ?? null;
          // The initially wielded weapon's contract rides the
          // seat from the first state push (Phase C).
          if (boundWeaponKey) boundWeaponContract = await weaponContractFor(expKey, boundWeaponKey);
          if (progress) {
            tenderLevel = progress.level;
            healTier = progress.healTier;
            healAmount = progress.healAmount;
            wardRuneUnlocked = progress.wardRuneUnlocked;
            boundStartingSpellKey = progress.startingSpellKey;
            boundUnlockedSpells = progress.unlockedSpells;
            maxTenderHp = progress.maxTenderHp;
          }
          // Deep Breath (the Heart, 2026-10-18): maximum
          // energy +3 at the Table and on the Bastion — its
          // copy names those seats, so the bonus lands here
          // and not in the map's energy law.
          const breathBonus = heartEffects(tenderOwnerKey(tenderId)).tableEnergy;
          if (breathBonus) { maxEnergy += breathBonus; energy += breathBonus; }
        }
      }
      if (!watcher && !bound) {
        companySource = TEST_POOL.map(c => ({ ...c, id: randomUUID(), parts: [
          { element: c.element, power: Math.ceil(c.power / 2) },
          { element: c.element, power: Math.floor(c.power / 2) },
          { element: c.element, power: 0 },
        ] }));
        company = companySource;
        energy = 12;
        maxEnergy = 12;
      }
      player = { key, name, watcher, storytender: false, company, companySource, notes: profile.notes, inventory: profile.inventory, bound, stagedDeal, classKey: boundClassKey, weaponKey: boundWeaponKey, weaponLevel: boundWeaponContract?.level ?? 1, weaponElement: boundWeaponContract?.element ?? null, weaponDepth: boundWeaponContract?.depth ?? 0, weaponManifest: boundWeaponContract?.manifest ?? false, weaponSignature: boundWeaponContract?.signature ?? false, energy, maxEnergy, standingMaxEnergy: expKey ? maxEnergy : undefined, tenderLevel, healTier, healAmount, wardRuneUnlocked, startingSpellKey: boundStartingSpellKey ?? boundDoorSpellKey, tutorialHomeWaiting: boundTutorialHome, unlockedSpells: boundUnlockedSpells, tenderHp: maxTenderHp, maxTenderHp, fallen: false, expKey, pools: expKey ? await attunementPools(expKey).catch(() => null) : null, castHues: expKey ? await castHuesFor(expKey).catch(() => ({})) : {}, castHuesAt: Date.now(), elsewhere: elsewhereCards };
      // THE HOLDER'S FLAG, RESTORED (Build 2's drive found
      // this seam): the reclaim roads above return the
      // holder's own seat object, flag and all — but when
      // the room itself emptied and was struck, a returning
      // holder takes a FRESH seat here, and the campaign
      // record still names her as the seat's holder. The
      // record is the truth: her flag is re-applied from
      // it, so the console stands for her when the room
      // reopens, as the seat's law promises. (Without it
      // she was locked out whole — the claim door saw the
      // seat as held, by her, and returned silently.)
      if (!watcher && room.campaign && room.campaign.storytellerKey === key) player.storytender = true;
      room.players.set(ws, player);
      assignLanding(room, player);
      ensureTenderHex(room, player);
      if (!watcher && room.campaign?.seeded && !room.campaign.over && player.energy > 0) {
        // A late stake joins the pot entire (the Risk of
        // Confluence runs both ways: arrive invested).
        room.campaign.bank += player.energy;
        tell(room, `${name}'s stake of ✦${player.energy} joins the bank (✦${room.campaign.bank}).`);
        player.energy = 0;
      }
      if (!watcher) {
        tell(room, `${name} takes a seat at the Table.`);
      }
      sendState(room);
      return;
    }

    if (!room || !player) return;

    // WIELD ON THE WIRE (Phase C): a seated, bound Tender takes
    // another of the four weapons in hand, mid-room, freely —
    // the same law wieldWeapon keeps on the site: the pointer
    // in tender_progress moves, nothing else is spent. The
    // seat's live record follows at once (key + the new
    // weapon's contract, read fresh), and any live Manifest
    // copies of the old weapon are dismissed in the same beat.
    if (msg.type === "wield") {
      if (player.watcher) {
        ws.send(JSON.stringify({ type: "error", message: "Watchers hold no weapon — bind in the game to take a seat." }));
        return;
      }
      if (player.storytender) {
        ws.send(JSON.stringify({ type: "error", message: "The Storytender holds no weapon — she deals the dark, not the light." }));
        return;
      }
      if (!player.expKey) {
        ws.send(JSON.stringify({ type: "error", message: "Only a bound Tender holds the arsenal — bind in the game first." }));
        return;
      }
      const weaponKey = String(msg.weaponKey ?? "");
      if (!WEAPON_KEYS.includes(weaponKey)) {
        ws.send(JSON.stringify({ type: "error", message: "Name one of the four: Sword & Shield, Sword, Spear, or Arrow." }));
        return;
      }
      // Dismissal and the key land BEFORE the fresh contract is
      // read, so even a tick interleaved with the read never
      // shows copies of a weapon no longer in hand.
      dismissManifests(room, player.key);
      player.weaponKey = weaponKey;
      player.weaponNext = 0;
      try {
        sqlite.prepare("INSERT OR IGNORE INTO tender_progress (owner_key, total_exp, lifetime_wakes, updated_at) VALUES (?, 0, 0, ?)")
          .run(player.expKey, Date.now());
        sqlite.prepare("UPDATE tender_progress SET weapon_key = ? WHERE owner_key = ?")
          .run(weaponKey, player.expKey);
      } catch { /* the pointer is a courtesy copy; the seat's live record below is the room's truth */ }
      applyWeaponContract(player, await weaponContractFor(player.expKey, weaponKey));
      tell(room, `${player.name} takes the ${weaponKey} in hand.`);
      sendState(room);
      return;
    }

    // MANIFEST (Phase C): the wielded weapon doubles in the air
    // — one copy, or two for a Tender whose weapon carries the
    // Manifest node — at ✦4 from the purse every cast draws on
    // (the campaign bank, in a seeded campaign). The copies
    // strike as their own sources for twenty seconds, then
    // fade; a wield-switch dismisses them at once.
    if (msg.type === "manifest") {
      if (player.watcher) {
        ws.send(JSON.stringify({ type: "error", message: "Watchers hold no weapon to manifest — bind in the game to take a seat." }));
        return;
      }
      if (player.storytender) {
        ws.send(JSON.stringify({ type: "error", message: "The Storytender holds no weapon — she deals the dark, not the light." }));
        return;
      }
      if (player.fallen) {
        ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." }));
        return;
      }
      if (!player.expKey) {
        ws.send(JSON.stringify({ type: "error", message: "Only a bound Tender holds the arsenal — bind in the game first." }));
        return;
      }
      const wk = player.weaponKey ?? null;
      if (!wk || !WEAPON_DIE[wk]) {
        ws.send(JSON.stringify({ type: "error", message: "No runic weapon floats at your side — the choosing grants the first." }));
        return;
      }
      const cost = 4;
      if (!chargePurse(room, player, cost)) {
        ws.send(JSON.stringify({ type: "error", message: `Manifest costs ✦${cost} — ${room.campaign && !room.campaign.over && room.campaign.seeded ? `the bank holds ✦${Math.floor(room.campaign.bank)}` : `you hold ✦${player.energy}`}.` }));
        return;
      }
      const copies = 1 + (player.weaponManifest ? 1 : 0);
      const nowM = Date.now();
      const myKey = player.key;
      room.manifests = [
        ...(room.manifests ?? []).filter(m => m.ownerKey !== myKey),
        { ownerKey: myKey, weaponKey: wk, count: copies, expiresAt: nowM + 20_000, nexts: Array.from({ length: copies }, (_, i) => nowM + i * 200) },
      ];
      tell(room, `${player.name}'s ${wk} doubles in the air — ${copies === 1 ? "a manifested copy hangs" : `${copies} manifested copies hang`} beside the true weapon (✦${cost}).`);
      sendState(room);
      return;
    }

    if (msg.type === "roll") {
      if (player.watcher) {
        ws.send(JSON.stringify({ type: "error", message: "Watchers hold no dice — bind in the game to be dealt a hand." }));
        return;
      }
      const sides = [4, 6, 8, 10, 12, 20, 100].includes(msg.sides) ? msg.sides : 20;
      const result = 1 + Math.floor(Math.random() * sides);
      tell(room, `${player.name} rolled d${sides} → ${result}.`);
      sendState(room);
      return;
    }

    // THE STORYTELLER'S SEAT — CLAIMED IN THE ROOM (Campaign
    // Build 1, Nigel, 2026-10-21: "only the storyteller UI
    // belongs to the storyteller who claims the seat with a
    // button if it is unclaimed"). The campaign record holds
    // the seat: while a holder's key stands on it — seated,
    // or stepped away within the grace — no second claim
    // lands. The holder's seat lapsing past the grace (the
    // reaper's work) is what frees it.
    if (msg.type === "claimStoryteller") {
      if (!room.campaign) {
        ws.send(JSON.stringify({ type: "error", message: "There is no Storyteller's seat at a casual table — it belongs to a campaign." }));
        return;
      }
      if (player.watcher) {
        ws.send(JSON.stringify({ type: "error", message: "Watchers hold no seat to claim from — take a seat at the table first." }));
        return;
      }
      const c = room.campaign;
      if (c.storytellerKey === player.key) { player.storytender = true; sendState(room); return; }
      if (c.storytellerKey) {
        ws.send(JSON.stringify({ type: "error", message: `The Storyteller's seat is held by ${c.storytenderName ?? "another"} — it stands claimed until its holder's seat lapses.` }));
        return;
      }
      c.storytellerKey = player.key;
      c.storytenderName = player.name;
      player.storytender = true;
      tell(room, `📖 ${player.name} claims the Storyteller's seat — the dealing, the scene, and the sky are theirs to hold.`);
      saveCampaign(room);
      sendState(room);
      return;
    }

    // GRANTING THE PANEL (Build 1): the seated storyteller
    // opens the storyteller's panel to another participant —
    // "to help build an encounter together" — or closes it
    // again. Build 1 records the permission and shows it;
    // the console itself arrives in Build 2.
    if (msg.type === "grantPanel" || msg.type === "revokePanel") {
      if (!room.campaign || !player.storytender || room.campaign.storytellerKey !== player.key) {
        ws.send(JSON.stringify({ type: "error", message: "Only the seated Storyteller grants the panel." }));
        return;
      }
      const target = seatByKey(room, String(msg.targetKey ?? ""));
      if (!target || target.watcher) {
        ws.send(JSON.stringify({ type: "error", message: "That is no seated participant of this table." }));
        return;
      }
      if (target.key === player.key) {
        ws.send(JSON.stringify({ type: "error", message: "The seat itself holds the panel — there is nothing to grant yourself." }));
        return;
      }
      const c = room.campaign;
      if (msg.type === "grantPanel") {
        if (!c.panelAccess.includes(target.key)) {
          c.panelAccess.push(target.key);
          tell(room, `📖 ${player.name} opens the Storyteller's panel to ${target.name} — they build this encounter together.`);
        }
      } else if (c.panelAccess.includes(target.key)) {
        c.panelAccess = c.panelAccess.filter(k => k !== target.key);
        tell(room, `📖 The Storyteller's panel closes to ${target.name}.`);
      }
      saveCampaign(room);
      sendState(room);
      return;
    }

    if (msg.type === "summon") {
      // The hand-era summon message (Nigel, 2026-10-21): the
      // road is retired — a stale client hears it plainly
      // rather than silence.
      ws.send(JSON.stringify({ type: "error", message: "The dealt hand no longer answers — summoning rides the action wheel now: open its Awoken branch, choose a member of your party, and tap the ground at your side to cast the call." }));
      return;
    }

    // THE SUMMON CAST (Nigel, 2026-10-21 16:26 — the wheel
    // law, replacing the hand's summon road whole): "tenders
    // are now the only way to summon awoken in these modes.
    // summoning awokin is done through the action wheel" —
    // and it is a CAST: the wheel's Awoken branch names a
    // member of the tender's company, a landing tile is
    // tapped, and this road rolls for the call. The center
    // hex is the star-seed and is never stood upon.
    if (msg.type === "summonCast") {
      if (player.fallen) {
        ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." }));
        return;
      }
      if (player.watcher) {
        ws.send(JSON.stringify({ type: "error", message: "Watchers hold no company to call from." }));
        return;
      }
      if (player.storytender) {
        ws.send(JSON.stringify({ type: "error", message: "The Storytender holds no company — she deals the dark, not the light." }));
        return;
      }
      // THE LANDING (Nigel, 2026-10-22 — the summoning fix:
      // "awoken just summon near the tender when summoned
      // they dont need a target"): the cast no longer DEMANDS
      // a named hex. The game's doors name none — the pick is
      // the cast, and the server chooses the landing below:
      // the Tender's own hex, or a free one beside it. A hex
      // still named by an older road is judged by the
      // at-your-side law, as ever — it is never an aim across
      // the map.
      const namedHex = typeof msg.hex === "string" && msg.hex ? msg.hex : null;
      let hex: string | null = namedHex;
      if (namedHex !== null) {
        const tile = room.map.get(namedHex);
        if (!tile) {
          ws.send(JSON.stringify({ type: "error", message: "That is no tile of this land." }));
          return;
        }
        if (namedHex === SEED_TILE) {
          ws.send(JSON.stringify({ type: "error", message: "An Awokin stands on the land — the center tile is the star-seed's." }));
          return;
        }
      }
      // Resolve the called Awokin — from the wheel's company
      // where it stands there (a bound seat's party member by
      // its ledger id, an unbound seat's stand-in by its card
      // id). THE DECK IS WHO YOU CAN SUMMON (Nigel,
      // 2026-10-24 — the gate moved to the following): a bound
      // seat naming one of its own deck outside the company
      // fan has its card built from the roster here, at the
      // cast itself, under the company's own exclusions
      // (companyForTender's): fielded on the homeland, staged
      // at the bastion, or still re-coalescing refuse plainly
      // in their own words. The instance host's staged
      // company (Station 4) stands as its own exception, as
      // it always has — a stagedDeal seat calls the staged
      // set, and only it.
      const awakenedId = typeof msg.awakenedId === "number" ? msg.awakenedId : null;
      const cardId = typeof msg.cardId === "string" ? msg.cardId : null;
      let card = awakenedId !== null
        ? (player.company ?? []).find(c => c.awokenId === awakenedId)
        : cardId !== null
          ? (player.company ?? []).find(c => c.id === cardId)
          : undefined;
      if (!card && awakenedId !== null && player.expKey && !player.stagedDeal) {
        const row = sqlite.prepare("SELECT owner_key, dispersed_until FROM awakened WHERE id = ?").get(awakenedId) as { owner_key: string | null; dispersed_until: number | null } | undefined;
        if (row && row.owner_key === player.expKey) {
          const placedRow = sqlite.prepare("SELECT 1 AS one FROM field_placements WHERE owner_key = ? AND awakened_id = ?").get(player.expKey, awakenedId) as { one: number } | undefined;
          if (placedRow) {
            ws.send(JSON.stringify({ type: "error", message: "That Awokin already stands on your homeland field — one body stands in one place." }));
            return;
          }
          if (stagedIdsFor(player.expKey).includes(awakenedId)) {
            ws.send(JSON.stringify({ type: "error", message: "That Awokin waits at the bastion — it is kept back for the instance that carries it." }));
            return;
          }
          if (row.dispersed_until && row.dispersed_until > Date.now()) {
            ws.send(JSON.stringify({ type: "error", message: "That Awokin is still re-coalescing from its fall — it can be called nowhere yet." }));
            return;
          }
          const payload = await awakenedPayloadById(awakenedId).catch(() => null);
          if (payload) card = cardFromPayload(payload);
        }
      }
      if (!card) {
        ws.send(JSON.stringify({ type: "error", message: player.expKey && !player.stagedDeal
          ? "That Awokin is not in your deck — the wheel calls only your own Awokin, and only ones not already standing."
          : "That Awokin is not in your company — the wheel calls only the company it lists, and only members not already standing." }));
        return;
      }
      // Already standing: the company sets the fielded aside,
      // and the field itself has the last word (a cast racing
      // a refresh is still refused plainly, never doubled).
      const myKey0 = player.key;
      if ([...room.field.values()].some(u => u.ownerKey === myKey0
        && (typeof card.awokenId === "number" ? u.card.awokenId === card.awokenId : u.card.id === card.id))) {
        ws.send(JSON.stringify({ type: "error", message: `${card.name} already stands on the field.` }));
        return;
      }
      // SUMMON AT YOUR SIDE (Nigel, 2026-10-19): the light
      // answers where the Tender stands — their own hex, or
      // one beside it. No more calling across the map. Since
      // the summoning fix (Nigel, 2026-10-22) the distance is
      // the SERVER'S placement rule, not the player's aim:
      // a named hex is still refused beyond it; an unnamed
      // cast lands on the Tender's own hex, or the first
      // beside-hex with room to stand.
      if (hex !== null) {
        if (!player.hex || axialDist(player.hex, hex) > 1) {
          ws.send(JSON.stringify({ type: "error", message: "Your Awokin answers at your side — summon onto your own hex, or one beside it." }));
          return;
        }
      } else {
        if (!player.hex) {
          ws.send(JSON.stringify({ type: "error", message: "You stand nowhere — there is no side to summon at." }));
          return;
        }
        const rm: Room = room;
        const cands = [player.hex, ...neighborsOf(player.hex, boardOf(room))];
        hex = cands.find(h => h !== SEED_TILE && rm.map.has(h) && unitsAt(rm, h).length < STACK_CAP) ?? null;
        if (!hex) {
          ws.send(JSON.stringify({ type: "error", message: "No ground at your side can hold them — every tile around you stands full." }));
          return;
        }
      }
      // THE LANDING MAY BE CURSED OR HELD (Nigel, 2026-10-21
      // 16:26): "tenders can summon in the cursed lands" —
      // the cleansed-only restriction this road used to keep
      // (2026-10-18) is SUPERSEDED. What the curse costs now
      // is in the cast itself: the −3 below, when the CASTER
      // stands in it.
      if (unitsAt(room, hex).length >= STACK_CAP) {
        ws.send(JSON.stringify({ type: "error", message: `That tile stands full — ${STACK_CAP} of the light to a tile, by the March law.` }));
        return;
      }
      // THE FOLLOWING GATE (Nigel, 2026-10-24 — in place of
      // the field-band cap this reckoning carried since
      // 2026-10-18): the width (companyCapFor — the level
      // ladder, 3 at Lv 1, 4 at Lv 3, the true 5 at Lv 6,
      // widened by the Muster roads) now caps the FOLLOWING,
      // never the field's whole number and never the cast's
      // naming. A landed summon follows by default, so a
      // full following refuses the cast whole, before any
      // price: the way past is orders — a march ends a
      // follow and frees its spot. The tile tally below is
      // the landing's own and stands as it always has: a
      // tile at the stack cap refuses the LANDING only.
      const bandCap = companyCapFor(player.expKey, player.tenderLevel);
      const myKey = player.key;
      const followingStanding = [...room.field.values()].filter(u => u.ownerKey === myKey && u.follow).length;
      if (followingStanding >= bandCap) {
        ws.send(JSON.stringify({ type: "error", message: `Your following stands full — ${bandCap} at your side, and a summon follows by default. Give orders to one who follows you — a march — and her spot frees for the next call. Levels widen the band (three at Lv 1, four at Lv 3, the true five at Lv 6), and the Muster roads widen it further: the Escort, the Pennant, the Retinue, the Whole Muster.` }));
        return;
      }
      // THE PURSE, MATCHED TO THE TABLE'S SPELL DOORS
      // (castWard / castRune, and castMapWorking's law on both
      // grounds): the price is charged BEFORE the roll — so a
      // faltering call still spends it, exactly as a fizzled
      // working spends its energy (castUnravels). A begun
      // bastion charges its one pool instead, as the old
      // summon road did.
      // THE WITCH'S COMPANY PRICE (Recovery R7): the summon
      // is a cast like any other — while a party member she
      // has cast stands, this one costs her half.
      const cost = witchCompanyPrice(room, player, castCost(room, player, card));
      let fromBastionPool = false;
      if (room.bastion?.begun && !room.bastion.resolved) {
        // One pool binds the muster (Nigel, 2026-10-17): joining
        // Tenders' energy joins the pool, scaled by level.
        if (room.bastion.pool < cost) {
          ws.send(JSON.stringify({ type: "error", message: `${card.name} costs ✦${cost} — the pool holds ✦${room.bastion.pool}.` }));
          return;
        }
        room.bastion.pool -= cost;
        fromBastionPool = true;
      } else if (!chargePurse(room, player, cost)) {
        const n = recastCount(room, player.key, card.id);
        ws.send(JSON.stringify({ type: "error", message: room.campaign && !room.campaign.over && room.campaign.seeded
          ? `${card.name} costs ✦${cost}${n > 0 ? ` (recast ×${2 ** Math.min(n, 5)})` : ""} — the bank holds ✦${Math.floor(room.campaign.bank)}.`
          : `${card.name} costs ✦${cost} — you hold ✦${player.energy}.` }));
        return;
      }
      // THE CAST (the Keeper's pencil for the DC, proceeding
      // unstruck, 2026-10-21): d20 + the tender's gift (the
      // class truth alone — summoning is no Grimoire page, so
      // no school terms ride it) + SUMMONER'S POWER (Nigel,
      // 2026-10-21 17:13: the zodiac "summoner" clause sum +
      // the level grant SPREAD at +1 per 7 levels, +6 in all
      // — the Spread re-curve, wired 2026-10-23 — + 3 for the
      // Sage) − 3 if the caster stands in the curse, against
      // DC 10 + the Awokin's power. A natural 20 always
      // lands; a natural 1 always falters — Fate's manners,
      // as at every cast.
      // The tale names every term it rolled with, so the
      // number is never a mystery.
      const gift = summonGiftFor(player);
      const sp = summonersPowerFor(player.expKey, player.tenderLevel, player.classKey);
      const curse = curseCastTerm(room, player);
      const roll = dN(20);
      const dc = Math.ceil((10 + card.power) / 2); // Nigel 2026-12-22: summoning difficulty halved, all classes
      const reckoning = `rolled ${roll}, gift ${signedTerm(gift)}, summoner's power ${signedTerm(sp)}${curse ? ", −3 the curse presses" : ""} — against DC ${dc}`;
      player.castAt = Date.now();
      if (!(roll === 20 || (roll !== 1 && roll + gift + sp + curse >= dc))) {
        // THE WITCH'S MISCAST MERCY (Recovery R8): a Witch's
        // faltering call refunds her mercy's share of the
        // price actually charged, back to the purse it was
        // taken from — and the tale names the return.
        const refunded = refundTableFizzle(room, player, cost, fromBastionPool);
        tell(room, `${player.name} calls ${card.name} — ${reckoning}: the call falters. The price (✦${cost}) is spent, and nothing stands.${refunded > 0 ? ` The Witch's mercy returns ✦${refunded} of the spent energy.` : ""}`);
        sendState(room);
        return;
      }
      // THE SHIELD POOL (Recovery #2's sum of parts),
      // widened by THE ZODIAC'S SHIELD DICE (Recovery #1)
      // the caster holds — shieldPoolFor carries the
      // reading, so the pool is composed in one place.
      const shield = shieldPoolFor(card, player.expKey ? fxSum(player.expKey, "shieldDice") : 0);
      placeUnit(room, {
        hex, card, hp: card.toughness, maxHp: card.toughness,
        shield, maxShield: shield, speedGauge: 0,
        // A SUMMONED AWOKIN FOLLOWS ITS TENDER (Nigel,
        // 2026-10-24): the gate above saw the following had
        // room, so the standing order is raised whole — the
        // muster keeps it at its Tender's side, and it
        // strikes and is struck as the party does.
        follow: true,
        ownerKey: player.key, ownerName: player.name, pinnedUntil: 0, pos: { ...tileCenter(hex)! }, target: null,
      });
      // FOLLOWING MEANS IN PARTY (Nigel, 2026-10-24): the
      // landed follower is entered in the party ledger in
      // this same act — written directly, as the homeland's
      // cast writes it (the join door is not used: a join
      // would lift the creature off the field it has just
      // taken). The enrolment is also what keeps the
      // battle's-end reckoning (dissipateFieldedNonParty)
      // from reading a cast follower as an outsider.
      if (player.expKey && typeof card.awokenId === "number" && !isPartyMember(player.expKey, card.awokenId)) {
        sqlite.prepare("INSERT INTO tender_party (owner_key, awakened_id, added_at) VALUES (?, ?, ?)")
          .run(player.expKey, card.awokenId, Date.now());
      }
      tell(room, `${player.name} calls ${card.name} onto the field — ${reckoning}: the call lands (✦${cost}${room.campaign && recastCount(room, player.key, card.id) > 0 ? ` — the recast price` : ""}).`);
      sendState(room);
      return;
    }

    // RECALL: your own standing Awoken steps back off the
    // field — un-fielded, it stands in the wheel's company
    // again and can be called anew. The energy spent casting
    // is not returned — what was spent was spent.
    if (msg.type === "recall") {
      if (player.fallen) return;
      const myKey = player.key;
      const hex = String(msg.hex ?? "");
      const cardId = String(msg.cardId ?? "");
      const unit = unitsAt(room, hex).find(u => u.ownerKey === myKey && (!cardId || u.card.id === cardId))
        ?? (cardId ? [...room.field.values()].find(u => u.ownerKey === myKey && u.card.id === cardId) : undefined);
      if (!unit) {
        ws.send(JSON.stringify({ type: "error", message: "No Awokin of yours stands there to recall." }));
        return;
      }
      if (isMoving(unit)) {
        ws.send(JSON.stringify({ type: "error", message: `${unit.card.name} is on the march — it answers when it arrives.` }));
        return;
      }
      // PURIFY (the Purify correction, 2026-11-16): a
      // recall is another order — it ends any purify this
      // Awokin holds, the drain settled to this moment,
      // before the unit leaves the field.
      endTablePurifyForUnit(room, unit);
      removeUnit(room, unit);
      tell(room, `${player.name} recalls ${unit.card.name} from the field.`);
      sendState(room);
      return;
    }

    // THE MARCH (Nigel, 2026-10-18 — the land's movement law
    // carried to the Table): a standing Awokin walks a road —
    // any road, cursed ground included (the seed-mission road)
    // — to any open tile. The price is the land's: hexes
    // crossed × (1 + ⌊(power−1)/3⌋)✦, from the purse (or the
    // campaign bank). The pace is its element's gait, weighted
    // by its level, and while it walks it neither strikes nor
    // shields — the road is its own exposure.
    if (msg.type === "march") {
      if (player.fallen) { ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." })); return; }
      if (player.watcher || player.storytender) { ws.send(JSON.stringify({ type: "error", message: "Only a seated Tender marches their Awokin." })); return; }
      const from = String(msg.from ?? "");
      const to = String(msg.to ?? "");
      const cardId = String(msg.cardId ?? "");
      const myKey = player.key;
      const unit = [...room.field.values()].find(u => u.ownerKey === myKey && u.card.id === cardId);
      if (!unit || unit.hex !== from) { ws.send(JSON.stringify({ type: "error", message: "That Awokin does not stand there." })); return; }
      if (isMoving(unit)) { ws.send(JSON.stringify({ type: "error", message: `${unit.card.name} is already on the march.` })); return; }
      if (!boardOf(room).byId.has(to) || to === SEED_TILE) { ws.send(JSON.stringify({ type: "error", message: "The march ends on the land — never on the star-seed's tile." })); return; }
      if (to === from) { ws.send(JSON.stringify({ type: "error", message: `${unit.card.name} already stands there.` })); return; }
      if (unitsAt(room, to).length >= STACK_CAP) { ws.send(JSON.stringify({ type: "error", message: `That tile stands full — ${STACK_CAP} of the light to a tile.` })); return; }
      const road = findAnyRoad(from, to, boardOf(room));
      if (!road || road.length < 2) { ws.send(JSON.stringify({ type: "error", message: "No road runs there." })); return; }
      const hexes = road.length - 1;
      const cost = hexes * marchRateFor(unit.card.power);
      if (!chargePurse(room, player, cost)) {
        ws.send(JSON.stringify({ type: "error", message: `The march costs ✦${cost} (${hexes} hex${hexes === 1 ? "" : "es"} at ✦${marchRateFor(unit.card.power)} for ${unit.card.name}'s power) — ${room.campaign && !room.campaign.over && room.campaign.seeded ? `the bank holds ✦${Math.floor(room.campaign.bank)}` : `you hold ✦${player.energy}`}.` }));
        return;
      }
      // PURIFY (the Purify correction, 2026-11-16): a march
      // ordered is another order — it ends any purify this
      // Awokin holds, the drain settled to this moment. (The
      // purify order's own road never rides this handler:
      // the purify door writes its march itself, so its
      // road is never eaten by this line.)
      endTablePurifyForUnit(room, unit);
      // A direct order ends the follow: the Awokin goes where
      // it is sent and holds there (Nigel, 2026-10-19). Its
      // hex is NOT set — the integrator derives it from the
      // gliding position; its pace rides from its gait.
      unit.follow = false;
      // ORDERS END PARTY MEMBERSHIP (Nigel, 2026-10-20): the
      // marched Awokin leaves the party as it leaves the
      // follow — it stands under orders now. The tale says
      // so when a membership actually stood to end.
      const leftParty = player.expKey && unit.card.awokenId
        ? removePartyMember(player.expKey, unit.card.awokenId)
        : false;
      unit.target = { ...tileCenter(to)! };
      // SAVED COMPANIES (Nigel, 2026-12-26): the company's
      // combined elements quicken the march here exactly as
      // on the homeland — one ledger, one reckoning.
      unit.speedPx = Math.max(34, 69 / marchSecondsPerHexFor(unit.card))
        * (1 + (player.expKey && unit.card.awokenId ? companyBonusesFor(player.expKey, unit.card.awokenId).pace : 0));
      tell(room, `🚶 ${player.name} marches ${unit.card.name} — ${hexes} hex${hexes === 1 ? "" : "es"} of road (✦${cost}).`);
      if (leftParty) tell(room, `${unit.card.name} leaves ${player.name}'s party — an Awokin under orders stands outside it.`);
      sendState(room);
      return;
    }

    // THE TENDER GLIDES (Phase B): the Tender themself moves
    // continuously — a tap names a point on the field, and they
    // glide to it at a walker's pace (120px/s, in integrate).
    // A point on the star-seed's tile is refused; a point far
    // from any tile centre clamps to that centre.
    if (msg.type === "glide") {
      if (!player) return;
      if (player.fallen) { ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." })); return; }
      if (player.watcher || player.storytender) { ws.send(JSON.stringify({ type: "error", message: "Only a seated Tender takes the road." })); return; }
      if (!player.pos) { ws.send(JSON.stringify({ type: "error", message: "You stand nowhere yet." })); return; }
      const tx = Number(msg.tx), ty = Number(msg.ty);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) return;
      const point: Pt = { x: tx, y: ty };
      const nearest = nearestTileId(point, boardOf(room));
      if (nearest === SEED_TILE && distPx(point, tileCenter(SEED_TILE)!) <= 69) { ws.send(JSON.stringify({ type: "error", message: "The glide ends on the land — never on the star-seed's tile." })); return; }
      player.target = distPx(point, tileCenter(nearest)!) > 69 ? { ...tileCenter(nearest)! } : { x: tx, y: ty };
      sendState(room);
      return;
    }

    // GLIDE STOP: the Tender halts where they glide.
    if (msg.type === "glideStop") {
      if (!player) return;
      player.target = null;
      sendState(room);
      return;
    }

    // FOLLOW / HOLD (Nigel, 2026-10-19): the standing order
    // every Awokin carries. Follow: it trails its Tender,
    // mustering to their side whenever they arrive somewhere.
    // Hold: it keeps the ground it stands on. Only Awokin
    // ordered to follow, follow — the rest hold ground.
    // THE ORDERS (the battle port — Twelve #1, 2026-10-25;
    // the Attack order struck by the Purify correction,
    // 2026-11-16): the homeland's standing orders at the
    // Table — defend, bind — given through the orders
    // wheel. There is no attack order: an Awokin's strikes
    // are automatic, by range, so the door refuses the
    // word whole, as the homeland's door refuses it. An
    // order costs nothing here: the Table's orders ride the
    // wheel free, as march and follow do (the homeland's
    // 1-energy price is a homeland-purse price, named as
    // such in the port's report). Leaving the defence order
    // brings her raised work down in the same act.
    if (msg.type === "setStance") {
      if (!player) return;
      if (player.fallen) { ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." })); return; }
      if (player.watcher || player.storytender) { ws.send(JSON.stringify({ type: "error", message: "Only a seated Tender gives orders." })); return; }
      const cardId = String(msg.cardId ?? "");
      const stance = String(msg.stance ?? "");
      if (stance !== "defense" && stance !== "binding") {
        ws.send(JSON.stringify({ type: "error", message: "No such order — defend, or bind." }));
        return;
      }
      const myKey = player.key;
      const unit = [...room.field.values()].find(u => u.ownerKey === myKey && u.card.id === cardId);
      if (!unit) { ws.send(JSON.stringify({ type: "error", message: "That Awokin does not stand on the field." })); return; }
      if (unit.stance === stance) { sendState(room); return; }
      unit.stance = stance;
      if (stance !== "defense") {
        room.workings = room.workings.filter(w => !((w.engine === "bramble" || w.engine === "rockwall") && w.sustainer === unitKeyOf(unit)));
      }
      // PURIFY (the Purify correction, 2026-11-16): a
      // stance order is another order, and another order
      // ends the purify — the tile keeps the thickness the
      // purify had worn off (the homeland's setStance ends
      // it the same way).
      endTablePurifyForUnit(room, unit);
      tell(room, stance === "defense"
        ? `🛡 ${unit.card.name} takes the defence order — she will strike, and raise her work against the dark.`
        : `🕊 ${unit.card.name} takes the binding order — she will mend the most-wounded of your company in her reach.`);
      sendState(room);
      return;
    }

    if (msg.type === "setFollow") {
      if (!player) return;
      if (player.fallen) { ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." })); return; }
      if (player.watcher || player.storytender) { ws.send(JSON.stringify({ type: "error", message: "Only a seated Tender gives orders." })); return; }
      const cardId = String(msg.cardId ?? "");
      const myKey = player.key;
      const unit = [...room.field.values()].find(u => u.ownerKey === myKey && u.card.id === cardId);
      if (!unit) { ws.send(JSON.stringify({ type: "error", message: "That Awokin does not stand on the field." })); return; }
      const follow = !!msg.follow;
      if (!!unit.follow === follow) { sendState(room); return; }
      if (follow && player.expKey) {
        // THE FOLLOWING GATE stands on this door too (Nigel,
        // 2026-10-24): raising a follow while the following
        // stands full is refused plainly — a march given to
        // one who follows frees the spot. And raising enrols
        // the creature in the party in the same act, as the
        // summon cast enrols its landed follower: following
        // means in party.
        const cap = companyCapFor(player.expKey, player.tenderLevel);
        const followingStanding = [...room.field.values()].filter(u => u.ownerKey === myKey && u.follow && u !== unit).length;
        if (followingStanding >= cap) {
          ws.send(JSON.stringify({ type: "error", message: `Your following stands full — ${cap} at your side. Give orders to one who follows you — a march — and her spot frees.` }));
          return;
        }
        if (typeof unit.card.awokenId === "number" && !isPartyMember(player.expKey, unit.card.awokenId)) {
          sqlite.prepare("INSERT INTO tender_party (owner_key, awakened_id, added_at) VALUES (?, ?, ?)")
            .run(player.expKey, unit.card.awokenId, Date.now());
        }
      }
      unit.follow = follow;
      tell(room, follow
        ? `👣 ${unit.card.name} will follow ${player.name} — where they stand, it musters.`
        : `✋ ${unit.card.name} holds its ground.`);
      sendState(room);
      return;
    }

    // ADD TO THE PARTY FROM THE FIELD (Nigel, 2026-10-20;
    // built 2026-10-21): in Tender mode, selecting a fielded
    // Awokin of yours may add it to the party — it then
    // follows you (this ground's standing order, set here)
    // and stands in the party on the Zodiac tab. Membership
    // is the tender_party ledger, judged by the party module
    // — the band law's width, this seat's own level. An
    // unbound seat keeps no party and is told so plainly.
    if (msg.type === "addToParty") {
      if (!player) return;
      if (player.fallen) { ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." })); return; }
      if (player.watcher || player.storytender) { ws.send(JSON.stringify({ type: "error", message: "Only a seated Tender keeps a party." })); return; }
      if (!player.expKey) { ws.send(JSON.stringify({ type: "error", message: "This seat is not bound to a Tender — there is no party to add to." })); return; }
      const cardId = String(msg.cardId ?? "");
      const myKey = player.key;
      const unit = [...room.field.values()].find(u => u.ownerKey === myKey && u.card.id === cardId);
      if (!unit) { ws.send(JSON.stringify({ type: "error", message: "That Awokin does not stand on the field." })); return; }
      if (!unit.card.awokenId) { ws.send(JSON.stringify({ type: "error", message: `${unit.card.name} stands outside the roster — it cannot join a party.` })); return; }
      const r = await tryAddPartyMember(player.expKey, unit.card.awokenId, player.tenderLevel);
      if (!r.ok) { ws.send(JSON.stringify({ type: "error", message: r.reason })); return; }
      unit.follow = true;
      tell(room, `👣 ${unit.card.name} joins ${player.name}'s party — where they stand, it musters.`);
      sendState(room);
      return;
    }

    // CALL A REINFORCEMENT (Nigel, 2026-10-23 07:21–07:25 —
    // Recovery R6): the wheel's Awoken branch names a deck
    // Awoken outside the party and calls it in. Where a
    // bastion plays, the air drop lands its membership at
    // once; where none plays, it walks the road while a
    // battle stands (startReinforcement carries the whole
    // law). The pick IS the call — no target, no confirm.
    if (msg.type === "callReinforcement") {
      if (!player) return;
      if (player.fallen) { ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." })); return; }
      if (player.watcher || player.storytender) { ws.send(JSON.stringify({ type: "error", message: "Only a seated Tender calls reinforcements." })); return; }
      if (!player.expKey) { ws.send(JSON.stringify({ type: "error", message: "This seat is not bound to a Tender — there is no deck to call from." })); return; }
      const awakenedId = Math.floor(Number(msg.awakenedId ?? 0));
      if (!awakenedId) { ws.send(JSON.stringify({ type: "error", message: "Name the Awokin to call in." })); return; }
      const r = await startReinforcement(room, player, awakenedId);
      if (!r.ok) { ws.send(JSON.stringify({ type: "error", message: r.reason })); return; }
      sendState(room);
      return;
    }

    // (No fillPartySpot door stands here: a member is CHOSEN
    // on the deck screen — an empty Awokin spot on the
    // Zodiac, filled from the deck list there (Nigel,
    // 2026-10-21). That door is build 1's addToParty, which
    // since the wheel law lands the membership AT ONCE, even
    // mid-battle. The wheel's reinforcement call (above) is
    // the Table's own door for the same naming: it walks the
    // road when no bastion plays, and air-drops when one
    // does — Recovery R6.)

    // PURIFY (Nigel, 2026-11-15 on the homeland; carried
    // to this ground by the Purify correction, 2026-11-16):
    // Purify replaced Attack whole, and the curse-strike
    // that stood here is gone with it — no blow is landed,
    // no energy is taken for the purify itself, and no
    // instant wear is dealt. This door gives the purify
    // ORDER: the curse's thickness falls only to the
    // purify itself, reckoned by settleTablePurifies on
    // the room's pulse. In reach (adjacency — the tile
    // itself included) the order is written and the drain
    // begins where the Awokin stands; out of reach, the
    // Awokin marches to the cursed ground's edge on the
    // standing march machinery — the road's own per-hex
    // price, the follow ended, the party left, exactly as
    // a march order writes it — and the drain begins by
    // itself on arrival. The order is also the room's
    // provoke: the free field's entry begins from the
    // first purify ordered here, as it once began from
    // the first strike (the 2026-10-25 ruling's act, in
    // its new shape). The standing grind and the fellings
    // remain the other roads; this is the deliberate one.
    // The referee's say is final: no client word is
    // trusted for the wear or the turn.
    if (msg.type === "purifyCurse") {
      if (player.fallen) { ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." })); return; }
      if (player.watcher || player.storytender) { ws.send(JSON.stringify({ type: "error", message: "Only a seated Tender orders their Awokin against the curse." })); return; }
      const targetId = String(msg.target ?? "");
      const cardId = String(msg.cardId ?? "");
      const myKey = player.key;
      const unit = [...room.field.values()].find(u => u.ownerKey === myKey && u.card.id === cardId);
      if (!unit) { ws.send(JSON.stringify({ type: "error", message: "That Awokin does not stand on the field." })); return; }
      if (!unitStanding(room, unit)) { ws.send(JSON.stringify({ type: "error", message: `${unit.card.name} no longer stands on the field.` })); return; }
      if (isMoving(unit)) { ws.send(JSON.stringify({ type: "error", message: `${unit.card.name} is on the march — a purify is ordered from standing feet.` })); return; }
      const tile = room.map.get(targetId);
      if (!tile) { ws.send(JSON.stringify({ type: "error", message: "That is no tile of this land." })); return; }
      if (targetId === SEED_TILE) { ws.send(JSON.stringify({ type: "error", message: "The starseed's own ground is not cursed ground to take back." })); return; }
      if (!tile.cursed) { ws.send(JSON.stringify({ type: "error", message: "That ground is already pure." })); return; }
      // NO GROUND IS GAINED UNDER LIGHT (the homeland's
      // master-clock law, 2026-10-28): on hosted land,
      // while the host's lighthouse burns, the order is
      // refused whole, before anything is written — the
      // same light the homeland reads, standing over this
      // room as room.beacon. The instanced world carries
      // no such switch, and no refusal stands there.
      if (purifyBeaconHeld(room)) { ws.send(JSON.stringify({ type: "error", message: "The beacon burns, and its light holds the curse where it stands — no ground is gained under it. Douse the beacon to purify the curse." })); return; }
      const now = Date.now();
      // The order is given: every standing drain is
      // reckoned to this moment first (the homeland's door
      // settles before it writes).
      settleTablePurifies(room, now);
      if (axialDist(unit.hex, targetId) <= 1) {
        const orders = purifyOrdersOf(room).filter(o => o.unitKey !== unitKeyOf(unit));
        orders.push({ tileId: targetId, unitKey: unitKeyOf(unit), seatKey: player.key, settledAt: now });
        room.purifies = orders;
        room.curseStruck = true;
        tell(room, `🌿 ${player.name} sets ${unit.card.name} to purify the cursed ground — the drain begins where it stands.`);
        sendState(room);
        return;
      }
      // Out of reach: the standing tiles at the cursed
      // ground's edge, chosen the homeland's way — pure
      // ground at distance exactly one from the target
      // (every candidate here is pure; a march ends only
      // on pure ground), the seed's tile never among them,
      // a full tile never, and the shortest road wins.
      const stands: { id: string; road: string[] }[] = [];
      for (const t of room.map.values()) {
        if (t.cursed || t.id === SEED_TILE) continue;
        if (axialDist(t.id, targetId) !== 1) continue;
        if (unitsAt(room, t.id).length >= STACK_CAP) continue;
        const road = findAnyRoad(unit.hex, t.id, boardOf(room));
        if (road && road.length >= 2) stands.push({ id: t.id, road });
      }
      stands.sort((a, b) => a.road.length - b.road.length || (a.id < b.id ? -1 : 1));
      const dest = stands[0];
      if (!dest) { ws.send(JSON.stringify({ type: "error", message: "No road of yours reaches the cursed ground's edge — the purify cannot begin." })); return; }
      const hexes = dest.road.length - 1;
      const cost = hexes * marchRateFor(unit.card.power);
      if (!chargePurse(room, player, cost)) {
        ws.send(JSON.stringify({ type: "error", message: `The road to the cursed ground's edge costs ✦${cost} (${hexes} hex${hexes === 1 ? "" : "es"} at ✦${marchRateFor(unit.card.power)} for ${unit.card.name}'s power) — ${room.campaign && !room.campaign.over && room.campaign.seeded ? `the bank holds ✦${Math.floor(room.campaign.bank)}` : `you hold ✦${player.energy}`}.` }));
        return;
      }
      // The march is written as the march handler writes
      // it: the follow ends, the party is left, the glide
      // rides the gait. The order is written with it, its
      // goal the cursed tile — the settle waits out the
      // march, and the drain begins on arrival by itself.
      unit.follow = false;
      const leftParty = player.expKey && unit.card.awokenId
        ? removePartyMember(player.expKey, unit.card.awokenId)
        : false;
      unit.target = { ...tileCenter(dest.id)! };
      // SAVED COMPANIES (Nigel, 2026-12-26): the company's
      // combined elements quicken the march here exactly as
      // on the homeland — one ledger, one reckoning.
      unit.speedPx = Math.max(34, 69 / marchSecondsPerHexFor(unit.card))
        * (1 + (player.expKey && unit.card.awokenId ? companyBonusesFor(player.expKey, unit.card.awokenId).pace : 0));
      const orders = purifyOrdersOf(room).filter(o => o.unitKey !== unitKeyOf(unit));
      orders.push({ tileId: targetId, unitKey: unitKeyOf(unit), seatKey: player.key, settledAt: now });
      room.purifies = orders;
      room.curseStruck = true;
      tell(room, `🚶 ${player.name} marches ${unit.card.name} to the cursed ground's edge (✦${cost}) — the purify begins on arrival.`);
      if (leftParty) tell(room, `${unit.card.name} leaves ${player.name}'s party — an Awokin under orders stands outside it.`);
      sendState(room);
      return;
    }

    // ATTUNE (the Table Fix Pass, 2026-10-20 — Nigel's play
    // report: "the Attune skill isn't working." In truth the
    // act did not exist at the Table at all: no client
    // surface, no act on the wire. Built then in its minimal
    // true form: one pool point turned the tile, whole.)
    // POINTS REST ON THE TILE (Nigel, 2026-10-20, later the
    // same night: "make the attune ability add element
    // points to a hex tile" — Part B §6 of the tile
    // attunement law: tiles hold element points, and
    // attuning adds them). One point of an element leaves
    // his aspect pool through the pools' own door
    // (spendAttunement) and RESTS ON THE TILE (tile.points);
    // the tile holds the element with the most points
    // resting on it, ties holding the standing element
    // (elementFromPoints). So a single spend claims any
    // ground no points rest on yet — its born element is
    // birthright, not points — while ground a Tender has
    // laid points on takes out-laying, point for point.
    // Spending MORE of the element the ground already holds
    // deepens it: there is no "already holds" refusal.
    // ATTUNE IS AN ABILITY NOW (Nigel, 2026-10-21 16:37):
    // the door is the action wheel — Ability → Attune →
    // element → tap a tile — on every ground; the Table's
    // attune row is retired. The tap may name a TILE, or
    // ground a placed RUNE or WARD stands on: the point
    // rests in the tile's ledger either way (the working's
    // ground is the tile's ground), and the tale names the
    // working when one stands there. THE RANGE (Nigel,
    // 2026-10-21 16:40, striking the Keeper's no-limit
    // pencil): a Tender's reach is the tile he stands on
    // and its ring — one tile away — PLUS the zodiac's
    // attunement-reach bonus (attuneReachFor; no stars
    // carry it yet). The old "his own ground only" law (his
    // standing tile, or his landing, from anywhere) is
    // superseded by the reach: any purified ground within
    // it may be attuned, whoever's landing it is, and his
    // own landing is beyond him once he has walked away
    // from it. The ground must stand purified: cursed
    // ground is refused plainly, for purifying is the
    // light's other work; the seed tile takes no points,
    // as it never has.
    // THE STORYTELLER'S JOIN (the Attune Ability build,
    // 2026-10-21): the seated storyteller attunes through
    // this same door with UNBOUNDED reach — the Keeper's
    // standing pencil, standing in for Campaign Build 3's
    // console attune — spending from their existing purse
    // (their bound Tender's pools), so removing the row
    // strands no one mid-campaign. The storyteller does not
    // stand on the board, so no ring is measured for them.
    // THE PRICE IS A PENCIL (the Keeper, 2026-10-20): the
    // homeland has no per-tile attune spend to mirror — its
    // land drinks by presence and by building pours of ten —
    // so the Table's price stands at 1 point per spend until
    // Nigel rules a measure of his own.
    if (msg.type === "attuneTile") {
      if (player.watcher) { ws.send(JSON.stringify({ type: "error", message: "Watchers hold no attunement — bind in the game to attune." })); return; }
      if (!player.storytender && player.fallen) { ws.send(JSON.stringify({ type: "error", message: "You have fallen — you will rise between waves." })); return; }
      if (!player.expKey) { ws.send(JSON.stringify({ type: "error", message: "Attuning draws on your aspect pools — bind your Tender at the Table to attune." })); return; }
      const hex = String(msg.hex ?? "");
      const element = String(msg.element ?? "");
      if (!(element in ELEMENT_REACH)) { ws.send(JSON.stringify({ type: "error", message: "That is no element of the five." })); return; }
      const tile = room.map.get(hex);
      if (!tile || hex === SEED_TILE) { ws.send(JSON.stringify({ type: "error", message: "That is no tile of this land to attune." })); return; }
      if (!player.storytender) {
        if (!player.hex) { ws.send(JSON.stringify({ type: "error", message: "You stand nowhere on this field — no ground lies within your attuning reach." })); return; }
        const reach = 1 + attuneReachFor(player.expKey);
        if (axialDist(player.hex, hex) > reach) { ws.send(JSON.stringify({ type: "error", message: `That ground lies beyond your attuning reach — Attune touches your own hex and its ring${reach > 1 ? `, and ${reach - 1} ring${reach > 2 ? "s" : ""} more by your skill` : ""}. Step closer, and attune again.` })); return; }
      }
      if (tile.cursed) { ws.send(JSON.stringify({ type: "error", message: "That ground is still cursed — attunement rests only on purified land. Fell what holds it, or grind it down, and it will turn." })); return; }
      // THE BINDER'S GIFT (Nigel, 2026-10-22; Recovery R9):
      // one point still leaves her pool, but what the spend
      // LAYS is the book's one reckoning (pourLaidFor, no
      // page kind at this door): a Binder's Attune lays
      // triple the points resting on the tile.
      const laid = pourLaidFor(player.classKey, null, 1);
      const spent = await spendAttunement(player.expKey, element, 1);
      if (!spent.ok) { ws.send(JSON.stringify({ type: "error", message: `Attuning a tile costs 1 ${element} point — your ${element} pool holds ${spent.held}.` })); return; }
      if (player.pools) player.pools[element] = Math.max(0, (player.pools[element] ?? 0) - 1);
      // THE ATTUNEMENT RATE (the zodiac's clause, Recovery
      // #1): "every attunement point laid grants one more"
      // — the SPEND stays one point; every point the lay
      // above reckons (pourLaidFor's, the Binder's triple
      // included) grants one more per rate point held —
      // the homeland door composes the two the same way.
      const laidTotal = laid * (1 + (player.expKey ? fxSum(player.expKey, "attunementRate") : 0));
      tile.points[element] = (tile.points[element] ?? 0) + laidTotal;
      tile.element = elementFromPoints(tile);
      saveHostedLand(room); // HOSTED LAND (Twelve #2): points laid on the host's ground rest in the host's record
      // A working standing on the tapped ground lends the
      // tale its name — the point still rests in the tile's
      // ledger, as the tile law holds.
      const mySeatKey = player.key;
      const runeHere = room.workings.filter(w => w.kind === "rune" && w.hex === hex)
        .sort((a, b) => Number(b.ownerKey === mySeatKey) - Number(a.ownerKey === mySeatKey))[0];
      const wardHere = !runeHere ? room.workings.filter(w => w.kind === "ward" && (w.hexA === hex || w.hexB === hex))
        .sort((a, b) => Number(b.ownerKey === mySeatKey) - Number(a.ownerKey === mySeatKey))[0] : undefined;
      const workingHere = runeHere ?? wardHere;
      if (workingHere) {
        tell(room, laidTotal !== laid
          ? `✦ ${player.name} attunes the ${workingHere.name} — ${laidTotal} ${element} points rest on its ground now (${tile.points[element]} ${element} in all), and the ground holds ${tile.element}.`
          : laid > 1
            ? `✦ ${player.name} attunes the ${workingHere.name} — her Attune lays triple: ${laid} ${element} points rest on its ground now (${tile.points[element]} ${element} in all), and the ground holds ${tile.element}.`
            : `✦ ${player.name} attunes the ${workingHere.name} — a ${element} point rests on its ground now (${tile.points[element]} ${element} in all), and the ground holds ${tile.element}.`);
      } else {
        tell(room, laidTotal !== laid
          ? `✦ ${player.name} attunes the ground — ${laidTotal} ${element} points rest on it now (${tile.points[element]} ${element} in all), and the ground holds ${tile.element}.`
          : laid > 1
            ? `✦ ${player.name} attunes the ground — her Attune lays triple: ${laid} ${element} points rest on it now (${tile.points[element]} ${element} in all), and the ground holds ${tile.element}.`
            : `✦ ${player.name} attunes the ground — a ${element} point rests on it now (${tile.points[element]} ${element} in all), and the ground holds ${tile.element}.`);
      }
      sendState(room);
      return;
    }

    // BEGIN THE UNRAVELING: any standing seat may call the
    // wave down. The referee deals and the rounds begin.
    // THE WRITTEN LIGHT (2026-10-17): wards raised on edges,
    // runes written on ground, heal by a Tender's tier. Priced in
    // energy, gated by Tender level (wards & runes at Lv 3+), and
    // refused plainly when the Table cannot honor them. The hue
    // is chosen at the pour: in this first seating it names and
    // dresses the working; the attunement twists ride the
    // Tender's own elemental tree when that is built.
    if (msg.type === "castHeal") {
      if (!player) return;
      if (player.watcher) { ws.send(JSON.stringify({ type: "error", message: "Watchers hold no mending — bind in the game to cast." })); return; }
      // SPELL POINTS (Nigel, 2026-11-03): Heal's page locks
      // like every page of the book — a bound seat casts it
      // once it stands unlocked for a spell point, judged
      // fresh from the one ledger. A seat with no Tender
      // behind it holds no book and is judged by no ledger.
      if (player.expKey && !spellUnlockedSync(player.expKey, "heal")) { ws.send(JSON.stringify({ type: "error", message: `“${healSpell()?.name ?? "Heal"}” is locked — its page wakes for a spell point, spent in the Grimoire. Condense Shadow Matter in the book's vial to earn one.` })); return; }
      const myKey = player.key;
      // NO HEX-LOCK (Nigel, 2026-10-23 23:04): the mending
      // may be aimed by the tapped POINT — the most-hurt of
      // the caster's own Awokin standing within half a hex of
      // it answers. The hex road stands for older clients;
      // both roads are one reckoning below: the DISTANCE
      // from where the caster stands to where the mended one
      // stands, against the class's binding reach, is the
      // only gate.
      const aimPt = pointOf((msg as any).point);
      const unit = aimPt
        ? standingUnits(room).filter(u => u.ownerKey === myKey && distPx(u.pos, aimPt) <= POINT_SPRING_PX)
            .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0]
        : unitsAt(room, String(msg.hex || "")).filter(u => u.ownerKey === myKey)
            .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
      if (!unit) { ws.send(JSON.stringify({ type: "error", message: "Heal reaches only your own standing Awokin." })); return; }
      // THE BINDER'S RANGE (Nigel, 2026-10-22; Recovery R9):
      // Heal is a Binding working that heals, and its reach
      // is the casting ring — six hexes, the measure the
      // homeland reads from this ground's own size
      // (HOMELAND_CAST_RING) — from where the caster stands
      // to the mended one, doubled for a Binder's cast
      // (bindingHealRangeFor). Judged before any charge, as
      // every reach refusal is. A seat that stands nowhere
      // (the storytender) is measured by no ring, as with
      // Attune at this Table. (2026-10-24: the measure is
      // the distance between the two standing points, not
      // the hexes they happen to stand on.)
      const bpHeal = spellGraphChangesFor(healSpell()?.key ?? "heal"); // BLUEPRINTS: reach/roll/cost/mend, both grounds
      {
        const from = casterPointOf(player);
        if (from) {
          const healRange = bindingHealRangeFor(player.classKey, HOMELAND_CAST_RING) + (bpHeal?.reachBonus ?? 0);
          if (distPx(from, unit.pos) > columnPx(healRange) + 1) { ws.send(JSON.stringify({ type: "error", message: `Heal reaches ${healRange} columns from where you stand — ${unit.card.name} stands beyond it.` })); return; }
        }
      }
      if (unit.hp >= unit.maxHp && unit.shield >= unit.maxShield) { ws.send(JSON.stringify({ type: "error", message: `${unit.card.name} stands whole already — body and shield alike.` })); return; }
      const healDef = healSpell();
      // REAGENT EMPOWERMENT (the Table half, Fork A): Heal
      // carries no line of record, so its empowerment never
      // stands — its price and roll pass through the same
      // reckoning as every door's, inert, until a line is
      // ruled for its page. As at the homeland door.
      const healEmpowerment = castEmpowermentFor(player, healDef?.key ?? "heal");
      const healCost = empoweredCastPrice(healEmpowerment, witchCompanyPrice(room, player, Math.max(0, (healDef?.cost ?? 2) + (bpHeal?.costDelta ?? 0))));
      if (!chargePurse(room, player, healCost)) { ws.send(JSON.stringify({ type: "error", message: `Heal costs ✦${healCost} — ${room.campaign && !room.campaign.over && room.campaign.seeded ? `the bank holds ✦${Math.floor(room.campaign.bank)}` : `you hold ✦${player.energy}`}.` })); return; }
      spendCastEmpowerment(player, healEmpowerment);
      // THE CASTING LAW (Phase C): Heal is a binding-school
      // cast and rolls for its standing, energy already spent.
      if (healDef) { const reck = rollCast(room, player, healDef, (healEmpowerment.active ? REAGENT_EMPOWERMENT_BONUS : 0) + (bpHeal?.rollBonus ?? 0)); if (!reck.ok) { castUnravels(room, player, healDef.name, reck, healCost); mercyRefund(room, player, healCost); sendState(room); return; } }
      // FATE's healing dice (the skeleton, Nigel 2026-10-17):
      // the mended Awoken's own element die — stone d4, sky
      // d6, tide d8, root d12, fire d10 — rolled once per
      // heal tier. The body mends first; overflow reweaves
      // the shield.
      let dieAmount = 0;
      const dieSides = FATE_DIE[unit.card.element] ?? 6;
      for (let i = 0; i < Math.max(1, player.healTier); i++) dieAmount += dN(dieSides);
      // The Mending Art and the Long Watch (the Heart,
      // 2026-10-18): the tree's promised heal rides on top of
      // the dice — flat mending, named in the tale.
      const heartHeal = player.expKey ? heartEffects(player.expKey).heal : 0;
      // THE BINDER'S COMPANY (Nigel, 2026-10-22 12:27;
      // Recovery R7): Heal is a Binding working, and a
      // Binder's Binding healing mends +4 more.
      const binderHeal = bindingHealBonusFor(player.classKey, player.expKey);
      const amount = dieAmount + heartHeal + binderHeal + (bpHeal?.healBonus ?? 0);
      const toHp = Math.min(unit.maxHp - unit.hp, amount);
      unit.hp += toHp;
      const toShield = Math.min(unit.maxShield - unit.shield, amount - toHp);
      unit.shield += toShield;
      tell(room, `${player.name} mends ${unit.card.name} — ${toHp + toShield} restored (${dieAmount} by the ${unit.card.element} die${heartHeal ? `, ${heartHeal} by the Heart's mending` : ""}${binderHeal ? `, ${binderHeal} by the Binder's company` : ""}; Heal, Tier ${player.healTier}).`);
      player.castAt = Date.now();
      sendState(room);
      return;
    }

    if (msg.type === "castWard") {
      if (!player) return;
      const caster = player;
      if (caster.watcher) { ws.send(JSON.stringify({ type: "error", message: "Watchers raise no wards — bind in the game to cast." })); return; }
      const def = spellByKey(String(msg.root || ""));
      // THE SPRINGLEAF (Phase C): its def kind is "binding",
      // not "ward" — it is routed through this handler with an
      // engine branch below, the old refusal gone for this
      // engine only. Every other non-ward def is still refused.
      const isSpringleaf = def?.engine === "springleaf";
      if (!def || (def.kind !== "ward" && !isSpringleaf)) { ws.send(JSON.stringify({ type: "error", message: "That is not a ward of the Written Light." })); return; }
      // BLACK GATE — THE TABLE SEAM, ANSWERED (Nigel,
      // 2026-10-23 — Recovery R13 flagged it; the
      // no-hex-lock law of 2026-10-23 23:04 frees it, built
      // 2026-10-24): R13 refused the Gate here because this
      // door named aims by hexes and the Table keeps no
      // facing. Under the range law the player POINTS: the
      // tapped point within range aims the Gate — the wall
      // stands one hex-length from where the caster stands,
      // in the direction of their point, which IS the
      // facing the homeland reads from the figure. A Gate
      // cast naming no point is refused in plain words
      // before any charge; the Gate's branch stands below,
      // after this door's common charge and roll. (Its ward
      // filing and ✦8 price remain an UNRULED derivation —
      // see its page in grimoire.ts.)
      const bpSpell = spellGraphChangesFor(def.key); // BLUEPRINTS: reach/roll/cost/mend, both grounds
      const isGate = def.engine === "blackgate";
      const gateAim = isGate ? pointOf((msg as any).point) : null;
      if (isGate) {
        if (!gateAim) { ws.send(JSON.stringify({ type: "error", message: "The Black Gate stands where you point — tap the ground within reach, and the Gate rises one hex-length from where you stand, in the direction of your point. A cast that names no point cannot raise it." })); return; }
        const gateRefusal = rangeRefusal(caster, gateAim, HOMELAND_CAST_RING + (bpSpell?.reachBonus ?? 0), def.name);
        if (gateRefusal) { ws.send(JSON.stringify({ type: "error", message: gateRefusal })); return; }
      }
      // THE DOOR'S GRANT (ENTRANCE BUILD 3, 2026-11-02): the
      // one working an entrance Tender chose at the door is
      // theirs from the start at this Table too — this gate
      // does not hold IT back, and holds every other ward
      // back exactly as today. The grant is the door's own
      // record (visitors.entrance_spell), read onto the seat
      // at its making as caster.startingSpellKey — the same
      // reading castMapWorking makes on the homeland. (No
      // ward carries a door key today — Bats, Shard Rain and
      // Rune Hold all walk the rune door — but the law stands
      // whole on both doors, as it stands whole at home.)
      if (!caster.wardRuneUnlocked && def.key !== caster.startingSpellKey) { ws.send(JSON.stringify({ type: "error", message: `Wards wake at Tender Lv 3 — you stand at Lv ${caster.tenderLevel}.` })); return; }
      // SPELL POINTS (Nigel, 2026-11-03): behind the Lv 3
      // waking, the unlock — this page casts at the Table
      // only once a spell point has woken it, judged fresh
      // from the same ledger the homeland book keeps. The
      // door's granted working is exempt by its key.
      if (caster.expKey && def.key !== entranceSpellKeyFor(caster.expKey) && !spellUnlockedSync(caster.expKey, def.key)) { ws.send(JSON.stringify({ type: "error", message: `“${def.name}” is locked — its page wakes for a spell point, spent in the Grimoire. Condense Shadow Matter in the book's vial to earn one.` })); return; }
      // THE CAST'S COLOUR IS DERIVED, NEVER SENT (Nigel,
      // 2026-10-20 19:35): a hue riding in on this message
      // is inert — the colour is judged from the page's own
      // standing in the book (pageHueFor), and a smuggled
      // hue changes nothing. An unbound seat holds no book
      // and casts unaligned.
      const hue = caster.expKey ? await pageHueFor(caster.expKey, def) : "unaligned";
      // NO HEX-LOCK — THE AIM IS A POINT (Nigel, 2026-10-23
      // 23:04): a ward cast may carry the two tapped POINTS
      // (pointA the anchor tap, pointB the facing tap). The
      // edge the ward stands on is the edge between the two
      // tiles those points fall in — the points are the aim;
      // the hexes remain only as the edge's name for the
      // strike-side machinery that reads edges. The
      // Springleaf's grove stands at its tapped point itself.
      const ptA = pointOf((msg as any).pointA);
      const ptB = pointOf((msg as any).pointB);
      const grovePt: Pt | null = isSpringleaf ? (ptB ?? pointOf((msg as any).point)) : null;
      let hexA = String(msg.hexA || "");
      let hexB = String(msg.hexB || "");
      if (ptA && ptB) { hexA = nearestTileId(ptA, boardOf(room)); hexB = nearestTileId(ptB, boardOf(room)); }
      if (grovePt) {
        hexB = nearestTileId(grovePt, boardOf(room));
        const nb = neighborsOf(hexB, boardOf(room));
        const fromPt = casterPointOf(caster);
        hexA = fromPt && nb.length
          ? nb.reduce((best, h) => (distPx(tileCenter(h)!, fromPt) < distPx(tileCenter(best)!, fromPt) ? h : best), nb[0])
          : (nb[0] ?? hexB);
      }
      // WARDS STAND ANYWHERE (Nigel, 2026-10-20): "wards and
      // runes should be able to be cast anywhere." The held-
      // ground anchor is LIFTED — any edge of the map may
      // take a ward, cursed ground included. What the freedom
      // costs stands in settleWorkingWithering: a ward on
      // cursed ground suffers the curse's attrition, like the
      // Tender. The edge itself must still exist — the two
      // tiles share a side — for that is geometry, not ground.
      // THE RANGE LAW (Nigel, 2026-10-23 23:04) now gates
      // where "anywhere" reaches: the six-hex casting ring
      // from where the caster stands, the homeland's own
      // measure — distance is the only gate on the cast.
      if (!isGate) {
        // RANGE IS JUDGED FIRST (2026-10-24): a cast aimed
        // by points at far ground meets the range refusal,
        // not an edge refusal — the edge is only the aim's
        // name, read from the points after range allows it.
        // The Springleaf keeps its own reach reckoning —
        // the Binder's doubled ring, as on the homeland.
        const aimForRange = ptB ?? grovePt ?? tileCenter(hexB) ?? null;
        if (aimForRange) {
          const rr = rangeRefusal(caster, aimForRange, (isSpringleaf ? bindingHealRangeFor(caster.classKey, HOMELAND_CAST_RING) : HOMELAND_CAST_RING) + (bpSpell?.reachBonus ?? 0), def.name);
          if (rr) { ws.send(JSON.stringify({ type: "error", message: rr })); return; }
        }
      }
      if (!isGate && !neighborsOf(hexA, boardOf(room)).includes(hexB)) { ws.send(JSON.stringify({ type: "error", message: "That edge does not exist — the two tiles must share a side." })); return; }
      // BULWARK (Recovery R12) stands apart from the edge
      // law below: its line does not stand ON the edge the
      // cast names — the edge is the cast's aim (hexA the
      // anchor, hexB the neighbour the line faces) — so no
      // edge-occupancy refusal stands over it, and it takes
      // no edge away from another ward.
      // NO ONE-PER-HEX (Nigel, 2026-10-26: "NO hexs wards
      // or runs should be locked to one per rune"): the
      // edge refusal that stood here — a ward barring a
      // second ward from the same edge — is STRUCK, and
      // with it the passive wall's displacement: a cast
      // ward no longer pushes a standing passive wall off
      // the edge. Wards share an edge now, each keeping
      // its own health, stops and answer; the battle reads
      // the edge's wards in turn (the first unspent Seal,
      // then the Trees, then the passive), as it reads
      // them above. Bulwark never took an edge and still
      // does not; the Springleaf was never an edge ward.
      if (def.engine === "standard" && room.workings.some(w => w.engine === "standard" && w.ownerKey === caster.key)) { ws.send(JSON.stringify({ type: "error", message: "One Standard per Tender — yours already flies." })); return; }
      // The Zodiac's workings tranche (2026-10-17): the
      // holder's skills ride the cast. Second Wall: once per
      // battle, a ward at half cost.
      const eff = workingEffects(caster.expKey);
      let castCost = Math.max(0, def.cost + (bpSpell?.costDelta ?? 0));
      let secondWallSpent = false;
      // The Springleaf is a binding cast, not a ward: the
      // ward-side economies (Second Wall, Steady Attention)
      // do not ride it — its price is the def's ✦3, plain.
      if (!isSpringleaf && !isGate && eff.secondWall && !caster.secondWallUsed) { castCost = Math.ceil(castCost / 2); secondWallSpent = true; }
      // Steady Attention (the Heart, 2026-10-18): the first
      // ward or rune of the battle costs 1✦ less — it rides
      // after the Second Wall's halving when both are held.
      let steadySpent = false;
      const steadyAmt = caster.expKey ? heartEffects(caster.expKey).steadyAmount : 0;
      if (!isSpringleaf && !isGate && steadyAmt > 0 && !caster.steadyUsed) { castCost = Math.max(0, castCost - steadyAmt); steadySpent = true; }
      // THE WITCH'S COMPANY PRICE (Recovery R7): the ward
      // door's final reckoned price, halved while a party
      // member she has cast stands. THE BLACK GATE is
      // excepted (2026-10-24): its filed price is ✦8 as a
      // ward on BOTH grounds, flat — the homeland's Gate
      // door takes no economy either, and the price is
      // UNRULED besides; no economy may quietly reprice it.
      if (!isGate) castCost = witchCompanyPrice(room, caster, castCost);
      // REAGENT EMPOWERMENT (the Table half, Fork A): the
      // halving reads off this door's FINAL reckoned price —
      // after the Second Wall, Steady Attention and the
      // Witch's company price have had their say — exactly
      // as the homeland door reads off its final price, so
      // both fizzle mercies below reckon against the figure
      // actually charged. The Black Gate carries no line of
      // record, so its filed price stands untouched here,
      // as everywhere.
      const empowerment = castEmpowermentFor(caster, def.key);
      castCost = empoweredCastPrice(empowerment, castCost);
      if (purseOf(room, caster) < castCost) { ws.send(JSON.stringify({ type: "error", message: `${def.name} costs ✦${castCost} — ${purseName(room) === "the bank" ? `the bank holds ✦${room.campaign!.bank}` : `you hold ✦${caster.energy}`}.` })); return; }
      if (!chargePurse(room, caster, castCost)) { ws.send(JSON.stringify({ type: "error", message: `${def.name} costs ✦${castCost} — the purse no longer holds it.` })); return; }
      spendCastEmpowerment(caster, empowerment);
      // THE CASTING LAW (Phase C): the roll comes after the
      // purse is charged — on a fizzle the energy is spent
      // and the working simply does not happen.
      { const reck = rollCast(room, caster, def, (empowerment.active ? REAGENT_EMPOWERMENT_BONUS : 0) + (bpSpell?.rollBonus ?? 0)); if (!reck.ok) { castUnravels(room, caster, def.name, reck, castCost); mercyRefund(room, caster, castCost); sendState(room); return; } }
      if (isGate) {
        // THE BLACK GATE AT THE TABLE (built 2026-10-24,
        // under the no-hex-lock law — Nigel, 2026-10-23
        // 23:04; Recovery R13's flag answered): the wall
        // stands ONE HEX-LENGTH from where the caster
        // stands, in the direction of the point they
        // tapped — the tapped point gives the wall its
        // facing, exactly as the homeland's cast steps one
        // axial unit along the figure's facing. Its body
        // is the shared HP table read at the caster's
        // level (rockWallHpForLevel — the one reckoning in
        // actions.ts, never a forked copy), and it stands
        // in the battle pass as a wall body: the dark halts
        // at it, strikes it, and is shoved back from it
        // (nearestStandingWall), impassable to the dark as
        // the homeland's Gate is impassable. The curse does
        // not wither it (settleWorkingWithering skips it,
        // as the homeland's defence works carry no wither).
        // Its price was the def's ✦8, charged above by this
        // door's common law — UNRULED, flagged on its page.
        const from = casterPointOf(caster);
        const aim = gateAim!;
        let wallPt: Pt;
        if (from) {
          const dx = aim.x - from.x, dy = aim.y - from.y;
          const len = Math.hypot(dx, dy);
          wallPt = len > 0.001
            ? { x: from.x + (dx / len) * HEX_PX, y: from.y + (dy / len) * HEX_PX }
            : { x: from.x, y: from.y - HEX_PX };
        } else {
          wallPt = { ...aim };
        }
        const gateHp = rockWallHpForLevel(caster.tenderLevel);
        room.workings.push({
          id: randomUUID(), kind: "ward", root: def.key, engine: "blackgate", nums: { ...def.numbers },
          name: def.forms[hue] ?? def.name, hue,
          ownerKey: caster.key, ownerName: caster.name, hex: nearestTileId(wallPt, boardOf(room)), hexA: null, hexB: null,
          hp: gateHp, maxHp: gateHp, pour: 0, stops: 0, charges: 0,
          pos: { ...wallPt }, wall: { x: wallPt.x, y: wallPt.y, hp: gateHp, maxHp: gateHp },
        });
        tell(room, `${caster.name} raises ${def.forms[hue] ?? def.name} — a black wall of ${gateHp} HP stands a hex-length before them, where they pointed. The dark cannot pass it; what strikes it is shoved back.`);
        caster.castAt = Date.now();
        sendState(room);
        return;
      }
      if (isSpringleaf) {
        // THE SPRINGLEAF AT THE TABLE (Phase C; shape ruled in
        // the book): a GROVE stands at the target hex — hexB,
        // the second hex the client names, its anchor hexA
        // held ground by this handler's existing law. Its
        // radius is the tender ward size: (66 + 12 × level)
        // × 2.75, read in Table pixels (× 69/80), QUARTERED
        // by Nigel's 2026-10-27 ruling ("the range of spring
        // leaf needs reduces to 25% all around", every
        // ground) — the Table's radius was already continuous,
        // so the quartering is arithmetic here, as the
        // homeland's is fractional in bindingRadiusFor.
        // The grove stands where the player pointed when
        // the cast carries a point (2026-10-24); the hex
        // road stands at the named tile's heart, as ever.
        const centre = grovePt ?? tileCenter(hexB);
        if (!centre) { ws.send(JSON.stringify({ type: "error", message: "That is no tile of this land." })); return; }
        // THE BINDER'S RANGE (Recovery R9): the grove's
        // radius is the reach its burst and mending work
        // by — a Binder's grove spans twice the measure,
        // and the doubled radius is what stands on the
        // working the tick reads (its saplings' spread and
        // half-glow derive from it there, as for every hand).
        const radiusPx = bindingHealRangeFor(caster.classKey, (66 + 12 * caster.tenderLevel) * 2.75 * (69 / 80)) * 0.25;
        const groveHue = hue === "unaligned" ? "root" : hue;
        // The BURST: every ally in the glow rolls its own
        // element die once, hp-then-shield — a Binder's
        // burst +4 more a head (her company, Recovery R7).
        let burst = 0;
        const castBinderBonus = bindingHealBonusFor(caster.classKey, caster.expKey) + (bpSpell?.healBonus ?? 0); // blueprint mend node rides the burst, a head, both grounds
        for (const u of alliesInRadius(room, centre, radiusPx)) burst += groveBurstHeal(u, false, castBinderBonus);
        // 1d4 saplings, rooting ~1.6s apart within 0.55 × the
        // radius — their rooting points are rolled now, their
        // rooting itself rides processGroves on the tick.
        const sapCount = dN(4);
        const nowG = Date.now();
        const saplingDue: number[] = [];
        const saplingPos: Pt[] = [];
        for (let i = 0; i < sapCount; i++) {
          saplingDue.push(nowG + 1600 * (i + 1));
          const ang = Math.random() * Math.PI * 2;
          const rad = Math.random() * 0.55 * radiusPx;
          saplingPos.push({ x: centre.x + Math.cos(ang) * rad, y: centre.y + Math.sin(ang) * rad });
        }
        room.workings.push({
          id: randomUUID(), kind: "grove", root: def.key, engine: "springleaf", nums: { ...def.numbers },
          name: def.forms[hue] ?? def.name, hue: groveHue,
          ownerKey: caster.key, ownerName: caster.name, hex: hexB, hexA: null, hexB: null,
          hp: 0, maxHp: 0, pour: 0, stops: 0, charges: 0,
          pos: { ...centre }, radiusPx, expiresAt: nowG + 34_000, saplingDue, saplingPos, lastMend: nowG, mother: true,
        });
        tell(room, `${caster.name} plants ${def.forms[hue] ?? def.name} — a grove takes root on ${hexB}, its first breath mending ${burst} among those in its glow. ${sapCount} sapling${sapCount === 1 ? "" : "s"} will follow.`);
        caster.castAt = Date.now();
        sendState(room);
        return;
      }
      if (secondWallSpent) { caster.secondWallUsed = true; tell(room, `${caster.name}'s Second Wall rises at half its price — the Warden's economy.`); }
      if (steadySpent) { caster.steadyUsed = true; tell(room, `${caster.name}'s first writing of the battle comes easier — Steady Attention.`); }
      // THE PAGE CARRIES IT (Nigel, 2026-10-20; the slots,
      // 2026-10-21): no pour is named or taken at this cast —
      // powering lives in the Grimoire. The working stands
      // with the page's filled SLOTS in the cast's element,
      // laid into the book beforehand (pageSlotsCastFor, the
      // book's one reading) — each slot +1 power and +1
      // health — and the page's spell level already rode the
      // cast's roll (rollCast: DC = level + 10), counted
      // once, there. An unbound seat carries nothing.
      const slots = caster.expKey ? await pageSlotsCastFor(caster.expKey, def, hue) : 0;
      // The health rating: holding wards are raised with health
      // grown from the book's base, the caster's level, and one
      // per slot the cast carries (hpForCast). The slots'
      // POWER lands in the Seal's riposte below — the answer
      // it gives a striker is the ward's power.
      // The Zodiac rides the snapshot (tranche one): Thick
      // Light's +2 on every ward, the Living Wall's +4 more on
      // the Trees, the Seal's deeper stops and answered
      // riposte, the Engine's deeper song.
      let hp = hpForCast(def, caster.tenderLevel, slots, engineBright(room, caster.key));
      hp += eff.wardHp + (def.engine === "trees" ? eff.treesHp : 0)
        + (caster.expKey ? fxSum(caster.expKey, "wardHp") : 0); // THE ZODIAC'S WARD HEALTH (Recovery #1): "Wards gain +1 HP" per level, deepened
      // Lore Warden (tranche one): a ward raised on an edge
      // where one of yours fell stands at +2 HP — the edge
      // remembers its last state.
      if (eff.loreWarden && room.writtenEdges?.has(edgeKeyOf(hexA, hexB))) hp += 2;
      const wardNums: Record<string, number> = { ...def.numbers };
      if (def.engine === "seal") {
        wardNums.stops = (wardNums.stops ?? 3) + eff.sealStops + (hue === "stone" ? eff.deepSetSealStops : 0);
        wardNums.riposte = (wardNums.riposte ?? 3) + eff.riposte + slots;
      }
      if (def.engine === "engine") wardNums.energyPerRound = (wardNums.energyPerRound ?? 1) + eff.engineEnergy;
      // BULWARK (Nigel, 2026-10-23 — Recovery R12): the line
      // of shields, raised across the cast's aim — hexA the
      // anchor, hexB the neighbour it faces: the line stands
      // centred on the midpoint between the two hexes'
      // hearts, its shields spread along the perpendicular
      // at the Rock Wall's spacing (0.55 of a hex ≈ 38px on
      // this ground). The count follows the warding cast
      // level and each shield's HP reads the shared 5–10
      // table at that level — the one reckoning in
      // actions.ts (bulwarkShieldCountFor /
      // rockWallHpForLevel), read here at the caster's
      // Tender level, never a forked copy. The book's
      // hpForCast and the Zodiac's wardHp do NOT ride it:
      // its health is the ruled table's, whole. The purse
      // was charged and the roll rolled above, by this
      // door's common law (the ward economies rode the
      // price there, as for every ward).
      if (def.engine === "bulwark") {
        // The line stands across the cast's aim — the two
        // tapped points when the cast carries them
        // (2026-10-24), the two hexes' hearts on the hex road.
        const aC = ptA ?? tileCenter(hexA);
        const bC = ptB ?? tileCenter(hexB);
        if (!aC || !bC) { ws.send(JSON.stringify({ type: "error", message: "That is no edge of this land." })); return; }
        const count = bulwarkShieldCountFor(caster.tenderLevel);
        const shieldHp = rockWallHpForLevel(caster.tenderLevel);
        const mx = (aC.x + bC.x) / 2, my = (aC.y + bC.y) / 2;
        const dx = bC.x - aC.x, dy = bC.y - aC.y;
        const dl = Math.hypot(dx, dy) || 1;
        const px = -dy / dl, py = dx / dl;
        const shields: { x: number; y: number; hp: number; maxHp: number }[] = [];
        for (let i = 0; i < count; i++) {
          const off = (i - (count - 1) / 2) * 38;
          shields.push({ x: mx + px * off, y: my + py * off, hp: shieldHp, maxHp: shieldHp });
        }
        room.workings.push({
          id: randomUUID(), kind: "ward", root: def.key, engine: "bulwark", nums: wardNums, name: def.forms[hue] ?? def.name, hue,
          ownerKey: caster.key, ownerName: caster.name, hex: null, hexA, hexB,
          hp: shieldHp * count, maxHp: shieldHp * count, pour: slots, stops: 0, charges: 0,
          shields,
        });
        tell(room, `${caster.name} raises ${def.forms[hue] ?? def.name} — a line of ${count} shield${count === 1 ? "" : "s"} stands across the way, each with ${shieldHp} HP. What strikes them is shoved back.`);
        caster.castAt = Date.now();
        sendState(room);
        return;
      }
      room.workings.push({
        id: randomUUID(), kind: "ward", root: def.key, engine: def.engine, nums: wardNums, name: def.forms[hue] ?? def.name, hue,
        ownerKey: caster.key, ownerName: caster.name, hex: null, hexA, hexB,
        // A point-aimed ward also carries the midpoint of
        // its two tapped points — the spot the player
        // actually meant — for the view (2026-10-24).
        pos: ptA && ptB ? { x: (ptA.x + ptB.x) / 2, y: (ptA.y + ptB.y) / 2 } : null,
        hp, maxHp: hp, pour: slots, stops: 0, charges: 0,
      });
      tell(room, `${caster.name} raises ${def.forms[hue] ?? def.name} on the edge between ${hexA} and ${hexB}.`);
      caster.castAt = Date.now();
      sendState(room);
      return;
    }

    if (msg.type === "castRune") {
      if (!player) return;
      const caster = player;
      if (caster.watcher) { ws.send(JSON.stringify({ type: "error", message: "Watchers write no runes — bind in the game to cast." })); return; }
      const def = spellByKey(String(msg.root || ""));
      if (!def || (def.kind !== "rune" && def.kind !== "spell")) { ws.send(JSON.stringify({ type: "error", message: "That is not a rune of the Written Light." })); return; }
      // THE DOOR'S GRANT (ENTRANCE BUILD 3, 2026-11-02), as
      // at the ward door above: the entrance Tender's chosen
      // starting spell — Bats, Shard Rain or the Hold Rune,
      // all of which walk this door — casts from Lv 1; every
      // other rune and spell still wakes at Lv 3.
      if (!caster.wardRuneUnlocked && def.key !== caster.startingSpellKey) { ws.send(JSON.stringify({ type: "error", message: `Runes wake at Tender Lv 3 — you stand at Lv ${caster.tenderLevel}.` })); return; }
      // SPELL POINTS (Nigel, 2026-11-03): the rune's page
      // locks as every page locks — unlocked for a spell
      // point, judged fresh from the one ledger, the door's
      // granted working exempt by its key.
      if (caster.expKey && def.key !== entranceSpellKeyFor(caster.expKey) && !spellUnlockedSync(caster.expKey, def.key)) { ws.send(JSON.stringify({ type: "error", message: `“${def.name}” is locked — its page wakes for a spell point, spent in the Grimoire. Condense Shadow Matter in the book's vial to earn one.` })); return; }
      // THE CAST'S COLOUR IS DERIVED, NEVER SENT (Nigel,
      // 2026-10-20 19:35), as at the ward's raising above:
      // the message's hue is inert; the book judges.
      const hue = caster.expKey ? await pageHueFor(caster.expKey, def) : "unaligned";
      const bpSpell = spellGraphChangesFor(def.key); // BLUEPRINTS: reach/roll/cost, both grounds
      const eff = workingEffects(caster.expKey);
      // NO HEX-LOCK — THE AIM IS A POINT (Nigel, 2026-10-23
      // 23:04): a rune cast may carry the tapped POINTS —
      // one per writing, or a single `point` — and the
      // writing is laid where the player pointed, not
      // snapped to a hex's heart. The hex each point falls
      // in is still named on the working: it is the ground
      // the writing stands on (the spring's tile-entry and
      // the one-writing law read it), never the aim. The
      // hex road stands whole for older clients.
      const msgPoints: (Pt | null)[] = Array.isArray((msg as any).points)
        ? (msg as any).points.map((p: unknown) => pointOf(p))
        : [];
      const lonePoint = pointOf((msg as any).point);
      if (!msgPoints.length && lonePoint) msgPoints.push(lonePoint);
      let hexes: string[] = Array.isArray(msg.hexes) ? [...new Set<string>(msg.hexes.map((h: unknown) => String(h)))].slice(0, 12) : [];
      if (!hexes.length && msgPoints.length && msgPoints.every(p => !!p)) {
        hexes = msgPoints.map(p => nearestTileId(p!, boardOf(room)));
      }
      const aimPoints: (Pt | null)[] = hexes.map((_, i) => msgPoints[i] ?? null);
      if (def.engine === "blades") {
        const maxT = (def.numbers.maxTargets ?? 3) + eff.bladesExtra;
        if (hexes.length < 1 || hexes.length > maxT) { ws.send(JSON.stringify({ type: "error", message: `${def.name} is planted on one to ${maxT} hexes.` })); return; }
      } else if (def.engine === "shardrain") {
        const maxT = def.numbers.maxHexes ?? 3;
        if (hexes.length < 1 || hexes.length > maxT) { ws.send(JSON.stringify({ type: "error", message: `${def.name} is written over one to ${maxT} hexes of ground.` })); return; }
      } else if (hexes.length !== 1) { ws.send(JSON.stringify({ type: "error", message: "That rune is written on one hex's ground." })); return; }
      for (const hx of hexes) {
        if (!boardOf(room).byId.has(hx) || hx === SEED_TILE) { ws.send(JSON.stringify({ type: "error", message: hx === SEED_TILE ? "Runes are written on the land's ground — not on the star-seed's tile." : "That is no tile of this land." })); return; }
        // NO ONE-PER-HEX (Nigel, 2026-10-26: "NO hexs wards
        // or runs should be locked to one per rune"): the
        // one-writing-per-hex refusal that stood here is
        // STRUCK for every writing — a hex may carry many
        // runes at once, each keeping its own charges,
        // health and spring. (Bats, the Hold Rune and
        // Shatter were never writings on a hex and stood
        // outside the struck law, as they still do.)
      }
      // NO HEX-LOCK — RANGE IS THE CASTING GATE (Nigel,
      // 2026-10-23 23:04): every writing this door lays is
      // gated by the DISTANCE from where the caster stands
      // — the six-hex casting ring, the homeland's own
      // measure — judged before any charge. "Runes cast
      // anywhere" (2026-10-20) reaches as far as the
      // caster's range and no farther now. Bats names no
      // ground at all — the swarm stands at the caster —
      // so no gate stands over it. The Hold Rune aimed by
      // a point takes the shade standing on that point.
      if (def.engine === "holdrune" && aimPoints[0]) {
        const nearShade = [...room.dark.values()]
          .filter(e => distPx(e.pos, aimPoints[0]!) <= POINT_SPRING_PX)
          .sort((a, b) => distPx(a.pos, aimPoints[0]!) - distPx(b.pos, aimPoints[0]!))[0];
        if (nearShade) hexes[0] = nearShade.hex;
      }
      if (def.engine !== "bats") {
        for (let i = 0; i < hexes.length; i++) {
          const aimC = aimPoints[i] ?? tileCenter(hexes[i]);
          if (!aimC) continue;
          const rr = rangeRefusal(caster, aimC, HOMELAND_CAST_RING + (bpSpell?.reachBonus ?? 0), def.name);
          if (rr) { ws.send(JSON.stringify({ type: "error", message: rr })); return; }
        }
      }
      // THE NEW WORKINGS' OWN GATES (Nigel, 2026-10-22),
      // judged before any charge, as the page judged them:
      // Bats' cap of three standing swarms (the Witch suffers
      // none), the Hold Rune's need of a shade under the tap,
      // and Rune Shatter's 2-tile reach from the caster's
      // standing (a seat that stands nowhere — the
      // storytender — is measured by no ring, as with Attune).
      // (2026-10-24: Shatter's reach is the DISTANCE between
      // the two standing points, not a count of hexes.)
      if (def.engine === "bats" && caster.classKey !== "witch"
        && room.workings.filter(w => w.engine === "bats" && w.ownerKey === caster.key).length >= 3) {
        ws.send(JSON.stringify({ type: "error", message: "Three swarms already hunt for you — the cap is three to a caster, and the Witch alone suffers none." })); return;
      }
      if (def.engine === "holdrune" && !darkAt(room, hexes[0])) {
        ws.send(JSON.stringify({ type: "error", message: "Hold Rune needs a shade under the tap." })); return;
      }
      if (def.engine === "shatter") {
        const fromPt = casterPointOf(caster);
        const aimC = aimPoints[0] ?? tileCenter(hexes[0]);
        if (fromPt && aimC && distPx(fromPt, aimC) > columnPx(2 + (bpSpell?.reachBonus ?? 0)) + 1) {
          ws.send(JSON.stringify({ type: "error", message: `Beyond reach — ${2 + (bpSpell?.reachBonus ?? 0)} columns is Rune Shatter's edge.` })); return;
        }
      }
      // Steady Attention (the Heart, 2026-10-18): the first
      // ward or rune of the battle costs 1✦ less — one flag,
      // shared with the ward's raising.
      let runeCost = Math.max(0, def.cost + (bpSpell?.costDelta ?? 0));
      let runeSteadySpent = false;
      const runeSteadyAmt = caster.expKey ? heartEffects(caster.expKey).steadyAmount : 0;
      if (runeSteadyAmt > 0 && !caster.steadyUsed) { runeCost = Math.max(0, runeCost - runeSteadyAmt); runeSteadySpent = true; }
      // THE WITCH'S COMPANY PRICE (Recovery R7), as at the
      // ward door: the rune door's final price, halved while
      // a party member she has cast stands.
      runeCost = witchCompanyPrice(room, caster, runeCost);
      // REAGENT EMPOWERMENT (the Table half, Fork A): the
      // halving reads off this door's final reckoned price,
      // as at the ward door and at home. Rune Shatter's held
      // stream is untouched by it — the stream's per-second
      // ticks in the settle are the standing working's own
      // reckoning, not this cast's price, exactly the
      // homeland door's reading.
      const empowerment = castEmpowermentFor(caster, def.key);
      runeCost = empoweredCastPrice(empowerment, runeCost);
      if (purseOf(room, caster) < runeCost) { ws.send(JSON.stringify({ type: "error", message: `${def.name} costs ✦${runeCost} — ${purseName(room) === "the bank" ? `the bank holds ✦${room.campaign!.bank}` : `you hold ✦${caster.energy}`}.` })); return; }
      if (!chargePurse(room, caster, runeCost)) { ws.send(JSON.stringify({ type: "error", message: `${def.name} costs ✦${runeCost} — the purse no longer holds it.` })); return; }
      spendCastEmpowerment(caster, empowerment);
      // THE CASTING LAW (Phase C): the roll comes after the
      // purse is charged — on a fizzle the energy is spent
      // and no writing stands.
      { const reck = rollCast(room, caster, def, (empowerment.active ? REAGENT_EMPOWERMENT_BONUS : 0) + (bpSpell?.rollBonus ?? 0)); if (!reck.ok) { castUnravels(room, caster, def.name, reck, runeCost); mercyRefund(room, caster, runeCost); sendState(room); return; } }
      // ── THE NEW WORKINGS (Nigel, 2026-10-22; seated
      // 2026-10-23): they stand here, past the roll — Bats
      // loosed as a living swarm, the Hold Rune forming over
      // its shade, Rune Shatter's volley fired at once and
      // its held stream set running. Their reckoning rides
      // processTransientWorkings on the room's tick.
      if (def.engine === "bats" || def.engine === "holdrune" || def.engine === "shatter") {
        if (runeSteadySpent) { caster.steadyUsed = true; tell(room, `${caster.name}'s first writing of the battle comes easier — Steady Attention.`); }
        const nowC = Date.now();
        if (def.engine === "bats") {
          const from = caster.pos ?? tileCenter(caster.hex ?? "") ?? { x: 0, y: 0 };
          room.workings.push({
            id: randomUUID(), kind: "spell", root: def.key, engine: "bats", nums: { ...def.numbers },
            name: def.forms[hue] ?? def.name, hue, ownerKey: caster.key, ownerName: caster.name,
            hex: null, hexA: null, hexB: null, hp: 0, maxHp: 0, pour: 0, stops: 0, charges: 0,
            pos: { x: from.x, y: from.y - 58 }, bornAt: nowC, nextBiteAt: nowC + 3000, bites: 0, targetId: null, heading: -Math.PI / 2,
          });
          tell(room, `${caster.name} looses ${def.forms[hue] ?? def.name} — the swarm hunts the strongest standing.`);
        } else if (def.engine === "holdrune") {
          const target = darkAt(room, hexes[0])!;
          room.workings.push({
            id: randomUUID(), kind: "rune", root: def.key, engine: "holdrune", nums: { ...def.numbers },
            name: def.forms[hue] ?? def.name, hue, ownerKey: caster.key, ownerName: caster.name,
            hex: target.hex, hexA: null, hexB: null, hp: 0, maxHp: 0, pour: 0, stops: 0, charges: 0,
            pos: { ...target.pos }, bornAt: nowC, targetId: target.id, struckAt: null, holdUntil: 0,
          });
          tell(room, `${caster.name} casts ${def.forms[hue] ?? def.name} — the rune forms over the ${target.label}'s head.`);
        } else {
          const from = caster.pos ?? tileCenter(caster.hex ?? "") ?? { x: 0, y: 0 };
          const aimHex = hexes[0];
          // A tap looses the three pieces, 60 ms apart on the
          // page — the referee fires them in one breath here,
          // each its own shot (fireShatterPiece).
          for (let j = 0; j < 3; j++) fireShatterPiece(room, caster, { x: from.x, y: from.y - 58 }, aimHex);
          // HELD: the stream stands as a working — its
          // seconds and pieces are the tick's to reckon.
          const heldSeconds = Math.floor(Math.max(0, Math.min(60000, Number((msg as any).heldMs ?? 0))) / 1000);
          if (heldSeconds >= 1) {
            room.workings.push({
              id: randomUUID(), kind: "spell", root: def.key, engine: "shatter", nums: { ...def.numbers },
              name: def.forms[hue] ?? def.name, hue, ownerKey: caster.key, ownerName: caster.name,
              hex: aimHex, hexA: null, hexB: null, hp: 0, maxHp: 0, pour: 0, stops: 0, charges: 0,
              pos: { ...(aimPoints[0] ?? tileCenter(aimHex) ?? from) },
              streamUntil: nowC + heldSeconds * 1000, nextChargeAt: nowC + 1000, nextPieceAt: nowC + SHATTER_STREAM_PIECE_MS,
            });
            tell(room, `${caster.name} holds Rune Shatter — the pieces stream on.`);
          }
        }
        caster.castAt = Date.now();
        sendState(room);
        return;
      }
      if (runeSteadySpent) { caster.steadyUsed = true; tell(room, `${caster.name}'s first writing of the battle comes easier — Steady Attention.`); }
      // THE PAGE CARRIES IT (Nigel, 2026-10-20; the slots,
      // 2026-10-21), as at the ward's raising: the cast takes
      // no pour — the writing holds the page's filled SLOTS
      // in the cast's element, laid into the book beforehand
      // (pageSlotsCastFor) — for the Lattice, health by
      // hpForCast; for the Crown Shard, the slots stand in
      // the working's measure, which is what its spring
      // reads. One standing measure feeds the whole cast,
      // however many hexes it writes.
      const slots = caster.expKey ? await pageSlotsCastFor(caster.expKey, def, hue) : 0;
      const hp = hpForCast(def, caster.tenderLevel, slots, false);
      // SHARD RAIN (Nigel, 2026-10-17): the caster's attunement
      // LEVEL in the spell's element is snapshotted at the cast,
      // as HP is — the rain that falls later rolls by the sky
      // the caster stood under when they wrote it. The element
      // is the DERIVED one (pageHueFor judged the Rain by these
      // same pool bands), and the band is the dice's ONE feed —
      // the page's slots never feed the Rain — its dice answer the bands alone.
      // An unaligned cast rolls the base dice alone.
      let rainNums: Record<string, number> = { ...def.numbers };
      // The Zodiac rides the rune's snapshot (tranche one):
      // Deep Ink and the Everlasting Inscription deepen its
      // harm and its pins; Patient Light lengthens the hold;
      // the Lowered Crown feeds the Shard on lesser power;
      // Ebb Walker fattens the Coil's return.
      if (typeof rainNums.power === "number") rainNums.power += eff.runePower
        + (caster.expKey ? fxSum(caster.expKey, "runeDamage") : 0); // THE ZODIAC'S RUNE DAMAGE (Recovery #1): "Rune damage +1" per level, deepened, snapshotted with the rest
      if (typeof rainNums.pinRounds === "number") rainNums.pinRounds += eff.runePin;
      if (def.engine === "shard" && eff.crownThreshold != null) rainNums.minPower = Math.min(rainNums.minPower ?? 5, eff.crownThreshold);
      if (def.engine === "coil") rainNums.energyPerDark = (rainNums.energyPerDark ?? 1) + eff.coilReturn;
      if (def.engine === "shardrain") {
        let lvl = 0;
        if (hue !== "unaligned" && caster.expKey) {
          const pools = await attunementPools(caster.expKey).catch(() => null);
          if (pools) lvl = attunementLevel((pools[hue] ?? 0) + (skillAttunementGrants(caster.expKey)[hue] ?? 0));
        }
        rainNums = { ...def.numbers, rainLevel: lvl };
      }
      const group = randomUUID();
      let castIndex = 0;
      for (const [aimIdx, hx] of hexes.entries()) {
        // Split Writing (tranche one): the FOURTH blade is
        // planted at half power — its own numbers, its own
        // hunger.
        let thisNums = rainNums;
        if (def.engine === "blades" && eff.bladesExtra > 0 && castIndex === (def.numbers.maxTargets ?? 3)) {
          thisNums = { ...rainNums, power: Math.floor((rainNums.power ?? 3) / 2) };
        }
        castIndex++;
        const chargesNow = (def.engine === "blade" || def.engine === "blades" || def.engine === "springblade") ? (def.numbers.charges ?? 2) + eff.bladeSprings : def.engine === "coil" ? 1 + eff.coilTurns : 1;
        const wNew: Working = {
          id: randomUUID(), kind: "rune", root: def.key, engine: def.engine, nums: thisNums, name: def.forms[hue] ?? def.name, hue,
          ownerKey: caster.key, ownerName: caster.name, hex: hx, hexA: null, hexB: null,
          // The point the player tapped, when the cast
          // carried one (2026-10-24): the writing stands
          // THERE — the spring and the loose read it, and
          // the view draws it there.
          pos: aimPoints[aimIdx] ?? null,
          hp, maxHp: hp, pour: slots, stops: 0, charges: chargesNow, maxCharges: chargesNow,
          group,
        };
        if (def.engine === "blade") {
          // THE SINGLE BLADE POINTS AWAY FROM ITS CASTER
          // (Nigel, 2026-11-03): the cast's direction — from
          // the caster's standing point to the writing's
          // ground — kept in the writing's numbers as an
          // axial unit vector (faceQ/faceR), the one tongue
          // both grounds' drawings read; the homeland stores
          // it the same way. This ground speaks pixels, so
          // the delta is carried through the iso basis'
          // inverse into axial terms here. Fixed at the
          // cast; it never tracks the caster after. A cast
          // at his own feet has no direction: the map's
          // east answers, as at home.
          const fromPt = casterPointOf(caster);
          const landPt = aimPoints[aimIdx] ?? tileCenter(hx);
          let dq = 0, dr = 0;
          if (fromPt && landPt) {
            const k = TILE_SIZE / ISO_DEN;
            dq = (landPt.x - fromPt.x) / (ISO_E[0] * k);
            dr = ((landPt.y - fromPt.y) - ISO_E[1] * k * dq) / (ISO_SE[1] * k);
          }
          let dLen = Math.sqrt(dq * dq + dq * dr + dr * dr);
          if (!(dLen > 1e-6)) { dq = 1; dr = -0.5; dLen = Math.sqrt(0.75); }
          wNew.nums = { ...wNew.nums, faceQ: dq / dLen, faceR: dr / dLen };
        }
        // The Ground Remembers (tranche one): the FIRST rune
        // a holder writes each battle is marked to wait.
        if (eff.groundRemembers && !caster.groundRemembered) {
          wNew.rememberMark = true;
          caster.groundRemembered = true;
        }
        room.workings.push(wNew);
        if (def.engine === "blade") {
          // THE DELIVERY (Nigel, 2026-10-24): record the
          // cast's flight — from the caster's standing
          // point to the writing's ground; where a dark
          // thing stands on that ground or at the aim, the
          // flight's end is the dark thing itself.
          const fromPt = casterPointOf(caster);
          const aimPt = aimPoints[aimIdx] ?? null;
          const mark = darkAt(room, hx)
            ?? (aimPt ? [...room.dark.values()].find(e => distPx(e.pos, aimPt) <= POINT_SPRING_PX) : undefined);
          const toPt = mark?.pos ?? aimPt ?? tileCenter(hx);
          if (fromPt && toPt) {
            room.bladeCasts = [...(room.bladeCasts ?? []).filter(f => Date.now() - f.at < 3000),
              { id: randomUUID(), at: Date.now(), workingId: wNew.id, fromPos: { ...fromPt }, to: { ...toPt } }];
          }
        }
      }
      tell(room, hexes.length > 1
        ? `${caster.name} writes ${def.forms[hue] ?? def.name} across ${hexes.length} hexes.`
        : `${caster.name} writes ${def.forms[hue] ?? def.name} on the ground of the field.`);

      for (const hx of hexes) springHex(room, hx, new Set());
      caster.castAt = Date.now();
      sendState(room);
      return;
    }

    // THE PACK — CLAIM AND GIVE (the loot table fix,
    // Nigel, ruled 2026-10-25 09:48 + 18:46): a click on
    // an entry of the room's shared Pack claims it into
    // the clicker's own inventory, purse or pools; GIVE
    // lands the same entry on another seated player
    // instead. The referee holds the Pack — the claim is
    // validated here, the entry is spent only when its
    // landing is proven, and two clicks on one entry
    // land it once: the second finds it gone.
    if (msg.type === "claimPack" || msg.type === "givePack") {
      if (!player) return;
      const actor = player;
      if (actor.watcher || actor.storytender) { ws.send(JSON.stringify({ type: "error", message: "Watchers hold no bag — bind in the game to take a seat, and the Pack can pay you." })); return; }
      if (room.campaign && !room.campaign.over) { ws.send(JSON.stringify({ type: "error", message: "The Pack gathers on the free field — this room's road pays its own way." })); return; }
      const entryId = String((msg as any).entryId ?? "");
      const entry = (room.pack ?? []).find(e => e.id === entryId);
      if (!entry) { ws.send(JSON.stringify({ type: "error", message: "That drop is no longer in the Pack — another hand may have claimed it." })); return; }
      let target = actor;
      if (msg.type === "givePack") {
        const targetKey = String((msg as any).targetKey ?? "");
        const found = seatByKey(room, targetKey);
        if (!found || found.watcher || found.storytender) { ws.send(JSON.stringify({ type: "error", message: "Name a seated player to give it to." })); return; }
        if (found === actor) { ws.send(JSON.stringify({ type: "error", message: "That drop would only come home — claim it, and it is yours." })); return; }
        target = found;
      }
      const refusal = landPackEntryOn(room, target, entry);
      if (refusal) { ws.send(JSON.stringify({ type: "error", message: refusal })); return; }
      room.pack = room.pack.filter(e => e.id !== entry.id);
      tell(room, msg.type === "givePack"
        ? `${actor.name} gives the ${entry.name} to ${target.name} — the Pack is lighter by it.`
        : `${actor.name} claims the ${entry.name} from the Pack.`);
      sendState(room);
      return;
    }

    // EMPTY THE PACK (Nigel, ruled 2026-10-26 00:41:
    // "Empty the pack = throw everything away"): ONE
    // seated player's single act destroys the room's
    // whole gathered Pack — every entry, of every kind,
    // gone for good; nothing lands on anyone and no
    // purse is credited. One tap, no second step and no
    // consent of the other seats: the ruling was made
    // knowing the Pack is shared. The room hears of it
    // in the tale, and the emptied Pack is served to
    // every seat at once.
    if (msg.type === "emptyPack") {
      if (!player) return;
      const actor = player;
      if (actor.watcher || actor.storytender) { ws.send(JSON.stringify({ type: "error", message: "Watchers hold no bag — bind in the game to take a seat, and the Pack can pay you." })); return; }
      if (room.campaign && !room.campaign.over) { ws.send(JSON.stringify({ type: "error", message: "The Pack gathers on the free field — this room's road pays its own way." })); return; }
      if (!(room.pack ?? []).length) { ws.send(JSON.stringify({ type: "error", message: "The Pack already stands empty — there is nothing to throw away." })); return; }
      room.pack = [];
      tell(room, `${actor.name} empties the Pack — everything gathered in it is thrown away.`);
      sendState(room);
      return;
    }
    if (msg.type === "looseBlade") {
      // LOOSE THE SINGLE BLADE (Nigel, 2026-10-20, spec
      // single-blade-click-spring; re-ruled 2026-10-23 —
      // Recovery R4; the volley re-ruled 2026-11-03): the
      // click on a dark thing is an ORDER to the written
      // Blade, not a cast — no roll, no energy. THE VOLLEY
      // (Nigel, 2026-11-03: "clicking the nearest thing
      // launches all blades"): one click launches EVERY
      // armed Blade of the clicker's that answers it — each
      // dealing the book's flat power (6 on the page), no
      // die, no AC, and each spending a charge, as a spring
      // spent it. There is NO nearest-blade selection: the
      // 2026-10-24 delivery's nearest-only road is struck.
      // Which blades answer is ONE reckoning
      // (bladeAnswersClick below), marked as such. When no
      // blade answers, the answer is plain and every Blade
      // stays armed.
      if (!player) return;
      const caster = player;
      if (caster.watcher) { ws.send(JSON.stringify({ type: "error", message: "Watchers loose no blades — bind in the game to write and loose." })); return; }
      const enemy = room.dark.get(String((msg as any).enemyId ?? ""));
      if (!enemy) { ws.send(JSON.stringify({ type: "error", message: "That dark thing is gone — no blade answers, and every armed blade stays armed." })); return; }
      const armed = room.workings.filter(w => w.kind === "rune" && w.engine === "blade" && w.ownerKey === caster.key && !!w.hex && (w.charges ?? 0) > 0);
      if (!armed.length) { ws.send(JSON.stringify({ type: "error", message: "No Single Blade of yours stands armed — write one, and it will wait for your click." })); return; }
      // ── THE SCOPE OF THE ANSWER — ONE RECKONING ──────
      // (Nigel, 2026-11-03 09:56: "All blades within 2
      // hexes of the clicked enemy fly"): every armed
      // Blade lying within two hexes of the clicked dark
      // looses; blades beyond two hexes stay armed and
      // waiting. There is no nearest-blade selection
      // anywhere in this door. WHICH blades answer is
      // this one predicate and no other. The reach is
      // reckoned from each blade's own ground (NO
      // HEX-LOCK, 2026-10-23 23:04): from its written
      // point where it carries one, else by its hex —
      // exactly as its twin in the homeland's looseBlade
      // door (actions.ts).
      const bladeAnswersClick = (w: Working): boolean => {
        const dist = w.pos ? distPx(w.pos, enemy.pos) / HEX_PX : axialDist(w.hex!, enemy.hex);
        return dist <= 2 / COLUMNS_PER_TERRITORY;
      };
      const answering = armed.filter(bladeAnswersClick);
      if (!answering.length) { ws.send(JSON.stringify({ type: "error", message: "Beyond its reach — a Single Blade answers only a dark thing within two columns of its writing, and no blade of yours stands within reach of this one. Every blade stays armed." })); return; }
      const eff = workingEffects(caster.expKey);
      // The spring's own honours ride the loose, as they
      // rode the spring (springHex's preamble): Lore keeps
      // the tale (once for the order), and a first loose
      // pays as a first spring (each blade's own first).
      if (caster.expKey && eff.rememberingRay) void awardTenderExp(caster.expKey, 1).catch(() => {});
      const bright = engineBright(room, caster.key) ? 1 : 0;
      const wasStruck = !!enemy.struck;
      // THE VOLLEY'S RECKONING: each answering blade deals
      // the book's flat power (its own snapshot, the bright
      // and the War-Runewright's riders as they stood at
      // the click), flies its own flight from its own
      // ground, and spends one charge; the harm lands on
      // the dark as one volley.
      let totalHarm = 0;
      const spent: Working[] = [];
      for (const rune of answering) {
        if (eff.loreRunewright && !rune.firstPaid) {
          rune.firstPaid = true;
          caster.energy = Math.min(caster.maxEnergy + 10, caster.energy + 1);
        }
        const power = (rune.nums.power ?? 6) + bright * ((rune.nums.brightBonus ?? 1) + (eff.millwright ? 1 : 0))
          + (eff.warRunewright && !wasStruck ? 2 : 0);
        totalHarm += power;
        room.bladeFlights = [...(room.bladeFlights ?? []).filter(f => Date.now() - f.at < 3000),
          { id: randomUUID(), at: Date.now(), fromHex: rune.hex!, fromPos: rune.pos ? { ...rune.pos } : null, to: { ...enemy.pos } }];
        rune.charges--;
        if (rune.charges <= 0) spent.push(rune);
      }
      tell(room, answering.length === 1
        ? `${answering[0].name} is LOOSED at ${caster.name}'s word — its blades rise from the written ground and spear down into the ${enemy.label} from above: ${totalHarm} harm.`
        : `At ${caster.name}'s word EVERY armed Blade answers — ${answering.length} blades rise from their written ground and spear down into the ${enemy.label} from above: ${totalHarm} harm in all.`);
      enemy.hp -= totalHarm;
      bpTableHurt(room, enemy);
      let felledByBlade = 0;
      if (enemy.hp <= 0) { felledByBlade = 1; fellDark(room, enemy, caster); }
      if (eff.hungryInk && felledByBlade > 0) caster.energy = Math.min(caster.maxEnergy + 10, caster.energy + felledByBlade);
      for (const rune of spent) retireSprungRune(room, rune);
      const humming = answering.filter(r => r.charges > 0);
      if (humming.length === 1) tell(room, `${humming[0].name} hums on, waiting for one more word.`);
      else if (humming.length > 1) tell(room, `${humming.length} Blades hum on, waiting for one more word.`);
      sendState(room);
      return;
    }

    // ════════════════════════════════════════════════════════
    // HOSTED LAND AT THE TABLE (Twelve #2) — the beacon is the
    // door: one small pinned button on the client's right side,
    // and its popup carries protection and hosting alike (Nigel,
    // 2026-10-24 19:05). Four acts ride it: open a land here,
    // fold it away, set its door, and tend its light. Guests
    // are their own Tenders throughout — their deck, party,
    // purse and Pack are untouched by every act below; only
    // the GROUND is the host's, and every change to it counts
    // on the host's land for real, both ways.
    // ════════════════════════════════════════════════════════
    if (msg.type === "beaconOpen") {
      if (player.watcher) { ws.send(JSON.stringify({ type: "error", message: "Watchers open no lands — bind your Tender at the Table, and the land is yours to open." })); return; }
      if (!player.expKey) { ws.send(JSON.stringify({ type: "error", message: "A land is a Tender's record — bind your Tender at the Table to open yours." })); return; }
      if (room.campaign) { ws.send(JSON.stringify({ type: "error", message: "A campaign room keeps its own ground — hosted lands open at the casual Table." })); return; }
      if (room.hosted) {
        if (room.hosted.ownerKey === player.expKey) {
          // Already open — unless the act asks for the OTHER
          // ground. THE HOMELAND DOOR FIX: that ask now folds
          // the standing ground and opens the other IN ONE
          // ACT — no notice-only dead end, no added step or
          // confirmation: the fold's own guards speak first,
          // in the fold's own words, then the fold is told
          // and the opening below runs as it always has.
          const wantSource = msg.source === "homeland" ? "homeland" : "tableland";
          if ((msg.source !== undefined || msg.fresh !== undefined) && wantSource !== room.hosted.source) {
            if (room.battle.active || room.dark.size > 0) { ws.send(JSON.stringify({ type: "error", message: "The dark stands on this land — the ground cannot fold away mid-battle. Finish the fight first." })); return; }
            if (room.bastion && !room.bastion.resolved) { ws.send(JSON.stringify({ type: "error", message: "A call stands claimed on this land — resolve it before the ground folds away." })); return; }
            const folded = foldHostedGround(room);
            tell(room, folded.wasHomeland
              ? `🏠 ${folded.hostName}'s homeland folds away — the room stands on the instanced world again. The homeland keeps every change made here, in its own record.`
              : `🏠 ${folded.hostName}'s land folds away — the room stands on the instanced world again. The land keeps every change made here.`);
            // Fall through to the opening below: it re-checks
            // its own guards and re-lands every seat on the
            // new ground, as both open paths already do.
          } else {
            ensureJoinCode(room);
            sendState(room); return;
          }
        } else {
          // Another Tender's land stands: that door is theirs.
          ws.send(JSON.stringify({ type: "error", message: `This room already stands on ${room.hosted.hostName}'s land.` })); return;
        }
      }
      if (room.battle.active || room.dark.size > 0) { ws.send(JSON.stringify({ type: "error", message: "The dark stands on this ground — a land opens in the quiet, not mid-battle. Finish the fight first." })); return; }
      if (room.bastion && !room.bastion.resolved) { ws.send(JSON.stringify({ type: "error", message: "A call stands claimed in this room — the land cannot open under it. Resolve the call first." })); return; }
      // THE HOMELAND PORT (Nigel, 2026-10-25): the main
      // page's beacon button carries its choice into the
      // room as this act's source. "homeland" stands the
      // room on the Tender's original homeland, read from
      // its own tables; anything else is the table land of
      // Twelve #2, unchanged — save that the button's hunt
      // (fresh) deals a NEW table land, in the open, rather
      // than quietly reopening the kept one.
      if (msg.source === "homeland") {
        const port = loadHomelandPort(player.expKey);
        if (!port.ok) { ws.send(JSON.stringify({ type: "error", message: port.refusal })); return; }
        const door = loadHomelandDoor(player.expKey);
        if (msg.privacy !== undefined || msg.password !== undefined) {
          const refusal = readDoorAct(msg, door);
          if (refusal) { ws.send(JSON.stringify({ type: "error", message: refusal })); return; }
          storeHomelandDoor(player.expKey, door);
        }
        room.hosted = { ownerKey: player.expKey, hostName: player.name, privacy: door.privacy, passwordHash: door.passwordHash, source: "homeland" };
        room.homeland = {
          seedId: port.seedId, tileIds: port.tileIds, baseTiles: port.baseTiles,
          superseded: new Set<string>(), baseFed: port.seedGrowth.fedEnergy, baseLevel: port.seedGrowth.level,
        };
        clearRoomGround(room);
        room.map = port.map;
        room.board = boardForRadius(port.radius);
        room.seedGrowth = { ...port.seedGrowth };
        for (const p of room.players.values()) {
          if (p.watcher) continue;
          p.hex = undefined; p.pos = undefined; p.target = null;
          assignLanding(room, p);
          ensureTenderHex(room, p);
        }
        refreshHostedBeacon(room);
        mintJoinCode(room); // the world opens with its code standing, the host's to share
        tell(room, `🏠 ${player.name} opens their HOMELAND at this Table — the ground around their first seed, as it stands at home. What is won, purified, fed or lost here counts back home, for real.${port.radius > MAP_RADIUS ? ` (The homeland outgrows the Table's usual board, so the board grows to fit the heartland — all ${port.map.size} tiles of it stand here.)` : ""}`);
        sendState(room);
        return;
      }
      let rec: HostedLandRecord | null = null;
      if (msg.fresh === true) {
        // A hunted starseed deals fresh — the kept record's
        // DOOR is carried over (a word set for guests is not
        // silently dropped), its ground is let go, in the
        // open: the tale below says a new land was dealt.
        const kept = loadHostedLand(player.expKey);
        rec = dealHostedLand(player.expKey, player.name);
        if (kept) { rec.privacy = kept.privacy; rec.passwordHash = kept.passwordHash; }
      } else {
        rec = loadHostedLand(player.expKey);
        if (!rec) rec = dealHostedLand(player.expKey, player.name);
      }
      // The door the act carries rules the opening; an act
      // carrying no door settings opens the land under the
      // door its record already keeps.
      const door = { privacy: rec.privacy, passwordHash: rec.passwordHash };
      if (msg.privacy !== undefined || msg.password !== undefined) {
        const refusal = readDoorAct(msg, door);
        if (refusal) { ws.send(JSON.stringify({ type: "error", message: refusal })); return; }
      }
      rec.privacy = door.privacy; rec.passwordHash = door.passwordHash; rec.hostName = player.name;
      room.hosted = { ownerKey: player.expKey, hostName: player.name, privacy: door.privacy, passwordHash: door.passwordHash, source: "tableland" };
      storeHostedLand(player.expKey, rec);
      // The ground swaps whole: the sitting's field, dark and
      // written light belong to the instanced world and are
      // dismissed; every seated Tender is landed anew on the
      // host's ground.
      clearRoomGround(room);
      layHostedLand(room, rec);
      for (const p of room.players.values()) {
        if (p.watcher) continue;
        p.hex = undefined; p.pos = undefined; p.target = null;
        assignLanding(room, p);
        ensureTenderHex(room, p);
      }
      refreshHostedBeacon(room);
      mintJoinCode(room); // the world opens with its code standing, the host's to share
      tell(room, msg.fresh === true
        ? `🌠 ${player.name} hunts a new starseed — a fresh table land is dealt at this Table, and the table land kept before is let go. What is won, purified, fed or lost here counts on this new land, for real.`
        : `🏠 ${player.name} opens their land at this Table — what is won, purified, fed or lost here now counts on ${player.name}'s land, for real.`);
      sendState(room);
      return;
    }

    // JOIN BY CODE, THE HOST'S HAND (Nigel, 2026-12-20): a
    // fresh code strikes the old one dead; revoking stills
    // the door until the host mints again or reopens.
    if (msg.type === "joinCodeNew" || msg.type === "joinCodeRevoke") {
      if (!room.hosted) { ws.send(JSON.stringify({ type: "error", message: "No land stands open in this room — open your world, and its code stands with it." })); return; }
      if (player.expKey !== room.hosted.ownerKey) { ws.send(JSON.stringify({ type: "error", message: `The code of ${room.hosted.hostName}'s world is the host's to tend.` })); return; }
      if (msg.type === "joinCodeNew") {
        mintJoinCode(room);
        ws.send(JSON.stringify({ type: "notice", message: "A fresh join code stands — the old code is dead." }));
      } else {
        killJoinCode(room);
        room.joinCodeRevoked = true;
        ws.send(JSON.stringify({ type: "notice", message: "The join code is struck — no one joins by code until you mint a new one." }));
      }
      sendState(room);
      return;
    }

    if (msg.type === "beaconClose") {
      if (!room.hosted) { ws.send(JSON.stringify({ type: "error", message: "No land stands open in this room." })); return; }
      if (player.expKey !== room.hosted.ownerKey) { ws.send(JSON.stringify({ type: "error", message: `This land is ${room.hosted.hostName}'s to fold away.` })); return; }
      if (room.battle.active || room.dark.size > 0) { ws.send(JSON.stringify({ type: "error", message: "The dark stands on this land — the ground cannot fold away mid-battle. Finish the fight first." })); return; }
      if (room.bastion && !room.bastion.resolved) { ws.send(JSON.stringify({ type: "error", message: "A call stands claimed on this land — resolve it before the ground folds away." })); return; }
      const { hostName, wasHomeland } = foldHostedGround(room);
      for (const p of room.players.values()) {
        if (p.watcher) continue;
        p.hex = undefined; p.pos = undefined; p.target = null;
        assignLanding(room, p);
        ensureTenderHex(room, p);
      }
      tell(room, wasHomeland
        ? `🏠 ${hostName}'s homeland folds away — the room stands on the instanced world again. The homeland keeps every change made here, in its own record.`
        : `🏠 ${hostName}'s land folds away — the room stands on the instanced world again. The land keeps every change made here.`);
      sendState(room);
      return;
    }

    if (msg.type === "beaconDoor") {
      if (!player.expKey) { ws.send(JSON.stringify({ type: "error", message: "The door is a Tender's to set — bind your Tender at the Table." })); return; }
      if (room.hosted) {
        if (player.expKey !== room.hosted.ownerKey) { ws.send(JSON.stringify({ type: "error", message: `The door of ${room.hosted.hostName}'s land is the host's to set.` })); return; }
        const door = { privacy: room.hosted.privacy, passwordHash: room.hosted.passwordHash };
        const refusal = readDoorAct(msg, door);
        if (refusal) { ws.send(JSON.stringify({ type: "error", message: refusal })); return; }
        room.hosted.privacy = door.privacy;
        room.hosted.passwordHash = door.passwordHash;
        // Each ground keeps its own door: a homeland standing
        // open writes its word to the homeland's door record;
        // a table land writes through its land record as ever.
        if (room.hosted.source === "homeland") storeHomelandDoor(room.hosted.ownerKey, door);
        else saveHostedLand(room);
        tell(room, door.privacy === "password"
          ? `🚪 ${player.name} keeps their land's door by a word now — guests speak it to sit. (Seats already held keep their sitting.)`
          : `🚪 ${player.name} throws their land's door open — any Tender in the channel may sit.`);
        sendState(room);
        return;
      }
      // No land open: the act sets the Tender's OWN door, kept
      // on their land's record for the next opening.
      let rec = loadHostedLand(player.expKey);
      if (!rec) rec = dealHostedLand(player.expKey, player.name);
      const door = { privacy: rec.privacy, passwordHash: rec.passwordHash };
      const refusal = readDoorAct(msg, door);
      if (refusal) { ws.send(JSON.stringify({ type: "error", message: refusal })); return; }
      rec.privacy = door.privacy; rec.passwordHash = door.passwordHash; rec.hostName = player.name;
      storeHostedLand(player.expKey, rec);
      sendState(room);
      return;
    }

    if (msg.type === "beaconLight") {
      if (!room.hosted) { ws.send(JSON.stringify({ type: "error", message: "No lighthouse stands over the instanced world — the light keeps a hosted land. Open your land here, and light it." })); return; }
      if (player.expKey !== room.hosted.ownerKey) { ws.send(JSON.stringify({ type: "error", message: `The light over this land is ${room.hosted.hostName}'s to tend.` })); return; }
      refreshHostedBeacon(room); // settle the burn to this moment before the hand moves
      const row = sqlite.prepare("SELECT protection_bank_ms AS bankMs, lighthouse_lit AS lit FROM tender_progress WHERE owner_key = ?").get(room.hosted.ownerKey) as { bankMs: number; lit: number } | undefined;
      if (!row) { ws.send(JSON.stringify({ type: "error", message: "Your lighthouse has no purse to burn — fell the dark on this land, and their minutes are yours." })); return; }
      const want = msg.lit === true;
      if (want && !row.lit) {
        // The homeland's own refusal, in its own words: a
        // light is lit only from a standing bank.
        if ((row.bankMs ?? 0) <= 0) { ws.send(JSON.stringify({ type: "error", message: "The lighthouse stands dark for want of banked protection — kills buy the light. Fell the dark, and their minutes are yours to burn." })); return; }
        sqlite.prepare("UPDATE tender_progress SET lighthouse_lit = 1, lighthouse_settled_at = ? WHERE owner_key = ?").run(Date.now(), room.hosted.ownerKey);
        refreshHostedBeacon(room);
        tell(room, `🕯 ${player.name} lights the beacon over their land — while it burns, no dark can be dealt here, and every minute is bought with Shadow.`);
      } else if (!want && row.lit) {
        sqlite.prepare("UPDATE tender_progress SET lighthouse_lit = 0, lighthouse_settled_at = ? WHERE owner_key = ?").run(Date.now(), room.hosted.ownerKey);
        refreshHostedBeacon(room);
        tell(room, `🕯 ${player.name} douses the beacon — its unburned minutes stay banked for the next lighting.`);
      }
      sendState(room);
      return;
    }

    // THE BEGINNING-OF-WAVES DOOR IS REMOVED (Nigel,
    // 2026-10-25: "The beginning of waves button should be
    // removed if it isn't and enemies just start at
    // intensity one like they do on homeland"). There is no
    // startWave road: the free field's dark enters on its
    // own, at intensity one, at the furthest cursed ring
    // (settleCasualEntry), and a wave ladder climbs nowhere
    // at the casual Table. A startWave message now meets
    // silence, as any unbuilt word does. The fallen's rise
    // the button used to carry stands in the endings
    // themselves (runRound): at a broken field, and when
    // the party is down and the field goes quiet.

    // CLAIM A CALL (the Columns, 2026-10-17): the host seat of a
    // standing call seats it in this room. The pool is struck
    // from the seats then present — their max energy, each
    // scaled +2 per level above the first.
    if (msg.type === "claimBastion") {
      if (room.campaign) {
        ws.send(JSON.stringify({ type: "error", message: "A campaign table answers no column calls — the Convergence here is the Storytender's to deal." }));
        return;
      }
      if (player.watcher || !player.expKey) {
        ws.send(JSON.stringify({ type: "error", message: "Only a bound seat can claim its call." }));
        return;
      }
      if (room.bastion) {
        ws.send(JSON.stringify({ type: "error", message: "A call already stands claimed in this room." }));
        return;
      }
      const callId = Math.floor(Number(msg.callId ?? 0));
      const call = sqlite.prepare("SELECT * FROM bastion_calls WHERE id = ? AND state = 'open'").get(callId) as any;
      if (!call) { ws.send(JSON.stringify({ type: "error", message: "No open call by that name stands." })); return; }
      if (call.owner_key !== player.expKey) { ws.send(JSON.stringify({ type: "error", message: "That call is another Tender's to claim." })); return; }
      // AN INSTANCE CLAIMED (Station 4, Nigel 2026-10-20): the
      // call is a doorway, not a battle — claiming it seats the
      // host with the bastion's STAGED company as their wheel
      // company, and the room stays the room's own (its
      // Unraveling is begun the common way). No column is
      // dealt by an instance; the staged company is the cargo,
      // and the band law still caps what of it may stand at
      // once.
      if (call.kind === "instance") {
        const tenderId = Number(String(player.expKey).replace("tender:", "")) || 0;
        const staged = tenderId ? await companyForTender(tenderId, { stagedOnly: true }).catch(() => [] as TableCard[]) : [];
        if (!staged.length) { ws.send(JSON.stringify({ type: "error", message: "No company stands staged at your bastion — the instance has no one to carry." })); return; }
        player.stagedDeal = true;
        player.company = staged;
        player.companySig = undefined; // the refresh now reads the staged set
        tell(room, `${player.name} claims the instance — the bastion's staged company, ${staged.length} strong, answers their wheel now.`);
        sendState(room);
        return;
      }
      let roster: { kind: string; count: number; power: number; hp: number }[] = [];
      let size = 0;
      if (call.column_id) {
        const col = sqlite.prepare("SELECT * FROM incursion_columns WHERE id = ?").get(call.column_id) as any;
        if (!col) { ws.send(JSON.stringify({ type: "error", message: "The column that call named is gone." })); return; }
        roster = incursionRoster(Number(col.size), Number(col.power));
        size = Number(col.size);
      } else if (call.seed_id) {
        const seed = sqlite.prepare("SELECT * FROM star_seeds WHERE id = ?").get(call.seed_id) as any;
        size = 8 + 2 * Number(seed?.level ?? 1);
        roster = incursionRoster(size, 2);
      }
      let pool = 0;
      for (const p of room.players.values()) {
        if (p.watcher) continue;
        // The pool is seeded from the seat's STANDING
        // reckoning, as it always was: the bonus for the
        // unfielded (2026-10-21) governs the seat's own purse,
        // not the pool's seeding — a seat whose members stand
        // fielded at the claim seeds the pool whole, exactly
        // as before the bonus was ruled.
        pool += (p.standingMaxEnergy ?? p.maxEnergy) + 2 * Math.max(0, p.tenderLevel - 1);
      }
      // THE PREPARED BASTION (Station 4, Nigel 2026-10-20):
      // the seed the column came for, still held with its
      // bastion standing, was fortified BEFORE the enemy
      // arrived — arrival corrupts an unheld seed on the spot,
      // so held-at-claim is proof of before-arrival.
      let prepared = false;
      if (call.column_id) {
        const colRow = sqlite.prepare("SELECT target_tile_id FROM incursion_columns WHERE id = ?").get(call.column_id) as any;
        if (colRow?.target_tile_id != null) {
          const held = sqlite.prepare("SELECT id FROM star_seeds WHERE owner_key = ? AND tile_id = ? AND state = 'held' AND bastion_building_id IS NOT NULL").get(call.owner_key, colRow.target_tile_id) as any;
          prepared = !!held;
        }
      }
      room.bastion = {
        callId: call.id, tier: call.column_id ? Number((sqlite.prepare("SELECT power FROM incursion_columns WHERE id = ?").get(call.column_id) as any)?.power ?? 1) : 2, kind: call.kind, hostKey: call.owner_key, hostTenderId: call.host_tender_id,
        hostName: player.name, columnId: call.column_id, seedId: call.seed_id,
        roster, size, ambush: call.kind === "ambush",
        pool, poolMax: pool, begun: false, resolved: false,
        prepared,
      };
      tell(room, `${player.name} claims the call: a ${call.kind.toUpperCase()} — ${size} of the dark. Friends, take your seats; the host begins it when the muster is ready. The pool stands at ✦${pool}.${prepared ? " The bastion stood ready before they came — its walls lend the host and his Awokin +3 AC against this enemy." : ""}`);
      sendState(room);
      return;
    }

    // BEGIN THE BASTION BATTLE: the host alone deals the column.
    if (msg.type === "startBastion") {
      if (!room.bastion) { ws.send(JSON.stringify({ type: "error", message: "No call stands claimed in this room." })); return; }
      if (player.expKey !== room.bastion.hostKey) { ws.send(JSON.stringify({ type: "error", message: "The host begins their own call." })); return; }
      if (room.battle.active || room.bastion.begun) { ws.send(JSON.stringify({ type: "error", message: "The battle is already joined." })); return; }
      // THE LIGHT HOLDS (Twelve #2): no call is dealt onto
      // ground the host's lighthouse stands over.
      if (hostedLightStanding(room)) { ws.send(JSON.stringify({ type: "error", message: `The beacon's light holds ${room.hosted!.hostName}'s land — no dark can be dealt while it burns. Douse it, and the call may come.` })); return; }
      if (room.dark.size > 0) room.dark.clear();
      for (const p of room.players.values()) {
        if (p.fallen) { p.fallen = false; p.tenderHp = Math.ceil(p.maxTenderHp / 2); }
      }
      dealBastion(room);
      sendState(room);
      return;
    }

    // ── THE BOARD'S LAYING (Twelve #12, Build 2): the
    // storyteller lays the campaign's land — a pool tile on
    // a hex, a building piece standing on it, or the hex
    // given back to the curse. The hand is hers, and those
    // she has opened the panel to (Build 1's grant: "they
    // build this encounter together") — the laying is the
    // building the grant names. Every other instrument
    // below stays the seated Storytender's alone. A placed
    // tile HOLDS THE CURSE BACK on its hex (the map law,
    // 2026-10-21): the hex stands purified ground while
    // the tile stands, and giving it back restores the
    // curse whole — corruption by ring, as it was dealt. A
    // building on a reclaimed hex keeps standing, on its
    // held plot, as the proof stood it. ──
    if ((msg.type === "stTile" || msg.type === "stFill" || msg.type === "stBackdrop" || msg.type === "stVeil" || msg.type === "stPropUpload" || msg.type === "stProp" || msg.type === "stPlaceFoe") && room.campaign) {
      if (!room || !player) return;
      const R: Room = room;
      const c = R.campaign as CampaignState;
      const canBuild = !!player.storytender || (c.panelAccess ?? []).includes(player.key);
      if (!canBuild) { ws.send(JSON.stringify({ type: "error", message: "Only the Storytender — and those she opens the panel to — may lay the land." })); return; }
      if (c.over) { ws.send(JSON.stringify({ type: "error", message: "The campaign is over — its tale is told." })); return; }
      R.tile3d ??= new Map();
      R.bld3d ??= new Map();
      R.props3d ??= new Map();
      if (msg.type === "stBackdrop") {
        // THE BOARD'S BACKDROP: the storyteller dresses the
        // screen the map is laid over; every seat's board
        // wears the same sky, and the choice rests with the
        // campaign's saved state.
        const key = msg.key === null ? null : String(msg.key ?? "");
        if (key !== null && !(key in BOARD_BACKDROPS)) { ws.send(JSON.stringify({ type: "error", message: "That is no backdrop the board knows." })); return; }
        c.backdrop = key;
        tell(R, key ? `The board's backdrop turns: ${BOARD_BACKDROPS[key].name}.` : "The board's backdrop returns to the dusk.");
        saveCampaign(R);
        sendState(R);
        return;
      }
      if (msg.type === "stVeil") {
        // THE PARTY-CARD SLIDERS: the storyteller fades one
        // player's story screen toward black (or clears it).
        const target = String(msg.target ?? "");
        const v = Math.max(0, Math.min(1, Number(msg.value) || 0));
        if (![...R.players.values()].some(p => p.key === target)) { ws.send(JSON.stringify({ type: "error", message: "That is no seat at this table." })); return; }
        if (v <= 0) delete c.veils[target]; else c.veils[target] = v;
        saveCampaign(R);
        sendState(R);
        return;
      }
      if (msg.type === "stPropUpload") {
        // THE UPLOAD DOOR: the storyteller's own model joins
        // her personal pool. Single-file .obj text, capped —
        // the board parses it for real on every seat; a file
        // that will not parse stands as a named marker there,
        // in the proof's own honesty.
        const name = String(msg.name ?? "Uploaded piece").trim().slice(0, 60) || "Uploaded piece";
        const objText = String(msg.objText ?? "");
        if (!objText || objText.length > PROP3D_OBJ_CAP || !/^v\s/m.test(objText)) { ws.send(JSON.stringify({ type: "error", message: "That file does not read as an .obj model." })); return; }
        if (c.propsPool.length >= 12) { ws.send(JSON.stringify({ type: "error", message: "Your pool is full — twelve pieces of your own is the shelf's width." })); return; }
        const key = `up${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
        c.propsPool.push({ key, name, objText });
        tell(R, `A new piece joins the Storyteller's pool: ${name}.`);
        saveCampaign(R);
        sendState(R);
        return;
      }
      if (msg.type === "stProp") {
        const hex = String(msg.hex ?? "");
        if (!R.map.get(hex)) { ws.send(JSON.stringify({ type: "error", message: "That is no hex of this land." })); return; }
        if (msg.prop === null) { R.props3d.delete(hex); }
        else {
          const key = String(msg.prop ?? "");
          if (key !== PROP3D_BUILTIN && !c.propsPool.some(e => e.key === key)) { ws.send(JSON.stringify({ type: "error", message: "That is no piece your pool holds." })); return; }
          R.props3d.set(hex, key);
          const nm = key === PROP3D_BUILTIN ? "Dougie" : c.propsPool.find(e => e.key === key)!.name;
          tell(R, `${nm} stands on hex ${hex}.`);
        }
        saveCampaign(R);
        sendState(R);
        return;
      }
      if (msg.type === "stPlaceFoe") {
        // ADVERSARIES WHERE SHE PUTS THEM (the 15:57
        // staging's own Build 2): a roster foe stands on the
        // hex she names, whole — the Table's own enemy body
        // (ENEMY_STATS, the workshop AC, the deal's level),
        // standing in room.dark, where the battle engine
        // strikes it and it strikes back exactly as a dealt
        // foe does. Commanding it — marching orders, waves —
        // is the war hand's build, not this one.
        const kind = String(msg.kind ?? "");
        const hex = String(msg.hex ?? "");
        if (!(kind in ENEMY_STATS)) { ws.send(JSON.stringify({ type: "error", message: "That is no dark the roster knows." })); return; }
        if (!R.map.get(hex)) { ws.send(JSON.stringify({ type: "error", message: "That is no hex of this land." })); return; }
        if (darkOn(R, hex)) { ws.send(JSON.stringify({ type: "error", message: "The dark already stands on that hex." })); return; }
        const lvl = 1 + Math.floor(c.deals / 3);
        const base = ENEMY_STATS[kind];
        const face = R.enemies.find(e => e.name === kind);
        const foe: EnemyUnit = {
          id: nextDarkId(), hex, kind, label: face?.label ?? kind, art: face?.art ?? null,
          power: base.power + Math.floor((lvl - 1) / 3), hp: base.hp + (lvl - 1), maxHp: base.hp + (lvl - 1),
          pinnedUntil: 0, pos: { ...tileCenter(hex)! }, target: null, lastTile: hex, homePos: { ...tileCenter(hex)! },
          armor: enemyACFor(kind) + Math.floor((lvl - 1) / 2), lvl, speedGauge: 0,
        };
        R.dark.set(foe.id, foe);
        springHex(R, hex, new Set());
        if (!R.battle.active && [...R.players.values()].some(p => !p.watcher)) { R.battle.active = true; startBattleTimer(R); }
        tell(R, `${foe.label} rises where the Storyteller puts it — hex ${hex}.`);
        sendState(R);
        return;
      }
      if (msg.type === "stFill") {
        // THE RANDOM FILL: the whole map dressed from the
        // pool in one casting — but only ground the curse
        // still holds is dressed. Held-back ground keeps
        // what holds it: the seed's own hex, the party's
        // arrival landings, ground already laid or cleansed
        // in play, and any hex a building stands on.
        const keys = Object.keys(TILE3D_POOL);
        let laid = 0;
        for (const t of R.map.values()) {
          if (!t.cursed) continue;
          if (t.id === SEED_TILE) continue;
          if (t.landingFor) continue;
          if (R.bld3d.has(t.id)) continue;
          R.tile3d.set(t.id, keys[Math.floor(Math.random() * keys.length)]);
          t.cursed = false;
          t.curseHp = 0;
          laid++;
        }
        tell(R, `🎲 ${player.name} dreams a land whole — ${laid} hexes rise from the tile pool, and the curse is held back where they stand.`);
        saveCampaign(R);
        sendState(R);
        return;
      }
      const hex = String(msg.hex ?? "");
      const t = R.map.get(hex);
      if (!t) { ws.send(JSON.stringify({ type: "error", message: "That is no hex of this land." })); return; }
      if (msg.ground !== undefined) {
        if (msg.ground === null || msg.ground === "curse") {
          // Given back: the default tile of every map.
          R.tile3d.delete(hex);
          t.cursed = true;
          t.element = null;
          t.points = {};
          t.attuneAcc = {};
          t.curseHp = curseHpForRing(ringOf(hex));
          t.curseMaxHp = t.curseHp;
          tell(R, `The curse holds hex ${hex} again — glass over a dark heart.`);
        } else if (typeof msg.ground === "string" && msg.ground in TILE3D_POOL) {
          R.tile3d.set(hex, msg.ground);
          t.cursed = false;
          t.curseHp = 0;
          tell(R, `${TILE3D_POOL[msg.ground].name} is laid on hex ${hex} — the curse is held back there.`);
        } else { ws.send(JSON.stringify({ type: "error", message: "That is no tile the pool holds." })); return; }
      }
      if (msg.building !== undefined) {
        if (msg.building === null) {
          if (R.bld3d.delete(hex)) tell(R, `The building on hex ${hex} is struck — the ground keeps what it holds.`);
        } else if (typeof msg.building === "string" && msg.building in BLD3D_PIECES) {
          R.bld3d.set(hex, msg.building);
          tell(R, `${BLD3D_PIECES[msg.building].name} stands on hex ${hex}.`);
        } else { ws.send(JSON.stringify({ type: "error", message: "That is no piece the building menu holds." })); return; }
      }
      saveCampaign(R);
      sendState(R);
      return;
    }

    // ── THE STORYTENDER'S INSTRUMENTS (campaign rooms,
    // Phase B) — and the campaign's own way home. ──
    if (["stAdd", "stRemove", "stClear", "stDeal", "stNarrate", "stScene", "stSky", "stRest", "stRevive", "stDissipate", "stAdjourn", "stEnd", "stLight", "stRoll"].includes(msg.type) && room.campaign) {
      if (!room || !player) return;
      const R: Room = room;
      const c = R.campaign as CampaignState;
      const isST = !!player.storytender;
      if (msg.type === "stEnd") {
        if (player.watcher) { ws.send(JSON.stringify({ type: "error", message: "Watchers do not end campaigns." })); return; }
        if (!isST && [...room.players.values()].some(p => p.storytender)) {
          ws.send(JSON.stringify({ type: "error", message: "The turning-home is the Storytender's word while she sits." }));
          return;
        }
        endCampaign(R, "ended");
        return;
      }
      if (!isST) { ws.send(JSON.stringify({ type: "error", message: "Only the Storytender holds that instrument." })); return; }
      if (c.over) { ws.send(JSON.stringify({ type: "error", message: "The campaign is over — its tale is told." })); return; }
      switch (msg.type) {
        case "stAdd": {
          const kind = String(msg.kind ?? "");
          if (!(kind in ENEMY_STATS)) { ws.send(JSON.stringify({ type: "error", message: "That is no dark the roster knows." })); return; }
          if (c.reserve.length >= 40) { ws.send(JSON.stringify({ type: "error", message: "Your hand of dark is full — forty pieces is a doom, not a dealing." })); return; }
          c.reserve.push(kind);
          break;
        }
        case "stRemove": {
          const i = Number(msg.index);
          if (Number.isInteger(i) && i >= 0 && i < c.reserve.length) c.reserve.splice(i, 1);
          break;
        }
        case "stClear": c.reserve = []; break;
        case "stDeal": {
          if (!c.reserve.length) { ws.send(JSON.stringify({ type: "error", message: "Your hand of dark is empty — compose the Unraveling first." })); return; }
          seedBankIfNeeded(R);
          for (const p of R.players.values()) {
            p.secondWallUsed = false; p.secondThreadUsed = false; p.groundRemembered = false; p.steadyUsed = false;
            if (p.fallen) { p.fallen = false; p.tenderHp = Math.ceil(p.maxTenderHp / 2); }
          }
          const lvl = 1 + Math.floor(c.deals / 3);
          // The deal is struck whole, at this deal's level —
          // and it lands ONLY on the furthest cursed ring,
          // as at every door (Nigel, 2026-10-25). What the
          // ring cannot hold is not left in her hand and not
          // spilled inward: it is DEALT, and waits in the
          // held deal (room.pendingDark), stepping onto the
          // ring as the first foes move inward or fall.
          const foes: PendingDark[] = c.reserve.map(kind => {
            const base = ENEMY_STATS[kind];
            const face = R.enemies.find(e => e.name === kind);
            return {
              kind, label: face?.label ?? kind, art: face?.art ?? null,
              power: base.power + Math.floor((lvl - 1) / 3), hp: base.hp + (lvl - 1),
              // The AC is read live off the kind's workshop
              // record (base 10 + bonus); the level scaling
              // rides on top.
              armor: enemyACFor(kind) + Math.floor((lvl - 1) / 2), lvl,
            };
          });
          const placed = placeDark(R, foes);
          const held = foes.length - placed;
          if (held > 0) {
            (R.pendingDark ?? (R.pendingDark = [])).push(...foes.slice(placed));
            tell(R, `The field holds no more ground — ${held} of the dealt dark wait for room to stand.`);
          }
          c.reserve = [];
          c.deals++;
          R.battle.active = true;
          R.roundNo = 0;
          const threat = [...room.dark.values()].reduce((s, e) => s + e.power, 0);
          tell(R, `${player.name} deals — ${placed} of the dark take the field (threat ${threat}). The bank stands at ✦${c.bank}.`);
          startBattleTimer(R);
          break;
        }
        case "stNarrate": {
          const text = String(msg.text ?? "").trim().slice(0, 500);
          if (text) tell(R, `📖 ${player.name}: ${text}`);
          break;
        }
        case "stScene": {
          const title = String(msg.title ?? "").trim().slice(0, 80);
          const text = String(msg.text ?? "").trim().slice(0, 1000);
          const rawUrl = String(msg.imageUrl ?? "").trim().slice(0, 600);
          const imageUrl = /^https:\/\/\S+$/.test(rawUrl) ? rawUrl : null;
          c.stage = { title: title || "The scene", text, imageUrl, at: Date.now() };
          tell(R, `The Storytender sets the scene: ${c.stage.title}.`);
          break;
        }
        case "stSky": {
          const text = String(msg.text ?? "").trim().slice(0, 160);
          c.skyNote = text || null;
          if (text) tell(R, `The sky over the campaign turns: ${text}.`);
          break;
        }
        case "stRest": {
          for (const p of R.players.values()) {
            if (p.watcher || p.storytender) continue;
            p.fallen = false;
            p.tenderHp = p.maxTenderHp;
          }
          tell(R, `${player.name} calls a rest — wounds close, the fallen rise, and the party breathes.`);
          break;
        }
        case "stRevive": {
          const target = seatByKey(R, String(msg.playerKey ?? ""));
          if (target && target.fallen) {
            target.fallen = false;
            target.tenderHp = Math.ceil(target.maxTenderHp / 2);
            tell(R, `Mercy: ${target.name} is returned to the fight at half their ward.`);
          }
          break;
        }
        case "stDissipate": {
          const e = (msg.id ? R.dark.get(String(msg.id)) : undefined) ?? darkAt(R, String(msg.hex ?? ""));
          if (e) {
            R.dark.delete(e.id);
            tell(R, `The Storytender's mercy: the ${e.label} comes apart, unharvested.`);
          }
          break;
        }
        case "stAdjourn": {
          saveCampaign(R);
          tell(R, "The campaign is adjourned — its bank, its tale, and its reckonings rest in keeping until this room opens again.");
          break;
        }
        case "stLight": {
          // THE DM's HAND ON THE LIGHT (the Lighting
          // System, 2026-10-26): the campaign's Storytender
          // sets a hex's light — dark, faint or fighting —
          // or lifts her setting from it (level null), and
          // the override joins the room's one light
          // reckoning: raised fighting light bars and burns
          // exactly like a beacon's, and a darkened hex
          // loses its natural light while the override
          // stands. The overrides rest with the campaign at
          // adjournment (saveCampaign), as the seed's
          // growth and the held deal rest. This instrument
          // is campaign-only by the gate above: a guest
          // seat's attempt is refused there, and a casual
          // room never reaches this switch at all.
          const hex = String(msg.hex ?? "");
          if (!R.map.has(hex)) { ws.send(JSON.stringify({ type: "error", message: "That is no hex of this land." })); return; }
          R.lightOverrides ??= new Map();
          if (msg.level == null) {
            R.lightOverrides.delete(hex);
            tell(R, `The Storytender lifts her hand from the light at ${hex} — it reads as the land gives it now.`);
          } else {
            const level = Number(msg.level);
            if (![LIGHT_DARK, LIGHT_FAINT, LIGHT_FIGHTING].includes(level)) { ws.send(JSON.stringify({ type: "error", message: "Light is set dark, faint or fighting — nothing else." })); return; }
            R.lightOverrides.set(hex, level);
            tell(R, `The Storytender sets the light at ${hex}: ${level === LIGHT_FIGHTING ? "fighting bright" : level === LIGHT_FAINT ? "a faint glow" : "dark"}.`);
          }
          break;
        }
        case "stRoll": {
          // THE DICE BOX (Build 2): the Storytender chooses
          // a die and how many, and casts — the faces are
          // rolled here, by the referee, and served back to
          // her alone in her payload; the room hears the
          // cast in the Tale's one line.
          const sides = [4, 6, 8, 10, 12, 20, 100].includes(Number(msg.sides)) ? Number(msg.sides) : 20;
          const count = Math.max(1, Math.min(12, Math.floor(Number(msg.count)) || 1));
          const faces: number[] = [];
          for (let i = 0; i < count; i++) faces.push(dN(sides));
          const total = faces.reduce((s, f) => s + f, 0);
          c.lastDice = { sides, count, faces, total, at: Date.now() };
          tell(R, `🎲 ${player.name} casts ${count}d${sides} — ${faces.join(", ")} — ${total}.`);
          break;
        }
        default: return;
      }
      sendState(R);
      return;
    }

    if (msg.type === "notes" && !player.watcher) {
      player.notes = String(msg.text ?? "").slice(0, 8000);
      await saveProfile(player);
      sendState(room);
      return;
    }

    if (msg.type === "inventory" && !player.watcher) {
      const items = Array.isArray(msg.items) ? msg.items.filter((x: unknown) => typeof x === "string").map((x: string) => x.slice(0, 120)).slice(0, 100) : [];
      player.inventory = items;
      await saveProfile(player);
      sendState(room);
      return;
    }
  });

  ws.on("close", () => {
    if (room && player) {
      // HOSTED LAND (Twelve #2): a leaving seat writes the
      // land through — the record never trails the ground.
      if (room.hosted) saveHostedLand(room);
      // AWAY SEATS (Nigel, 2026-10-19): a dropped connection is
      // a Tender STEPPING AWAY, not leaving. Their seat moves
      // whole into the room's held registry; only when the
      // grace lapses unreturned does the seat truly leave (the
      // reaper in registerTableSocket speaks those words, the
      // Risk of Confluence among them — not here). A socket
      // whose seat was stolen by its own returning identity
      // (players no longer binds THIS socket to the player)
      // closes as a ghost: the seat lives on elsewhere.
      const stillBound = room.players.get(ws) === player;
      room.players.delete(ws);
      if (!player.watcher && stillBound) {
        room.away.set(player.key, { player, leftAt: Date.now() });
        tell(room, `${player.name} steps away from the Table — their seat is held.`);
      }
      if (room.players.size === 0 && room.away.size === 0) {
        if (room.campaign && !room.campaign.over) saveCampaign(room); // an emptied campaign room adjourns itself
        endBattle(room); rooms.delete(room.id);
      } else {
        // No one live, but seats stand held: a living campaign
        // adjourns itself to disk while the room waits.
        if (room.players.size === 0 && room.campaign && !room.campaign.over) saveCampaign(room);
        if (room.players.size > 0) sendState(room);
      }
    }
  });
  ws.on("error", () => { try { ws.close(); } catch {} });
}

/** Which page the Discord door opens: "table" (the room itself, the
 *  default) or "control" (the bare handshake instrument of the
 *  2026-10-16 audit), switched from the UI Workshop via the generic
 *  setUiConfig action, key "table.doorMode". Read fresh on every
 *  door request so the switch needs no restart. */
export function tableDoorMode(): string {
  try {
    const [row] = db.select().from(schema.uiConfig)
      .where(eq(schema.uiConfig.key, "table.doorMode")).limit(1).all();
    if (row && JSON.parse(row.value) === "control") return "control";
  } catch {}
  return "table";
}

/** Mint a seat token for a Discord-proven user (the auth route's
 *  last step, shared so a seat token means the same thing wherever
 *  it is issued). */
export function issueTableToken(user: { id: string; name: string }): string {
  const token = randomUUID();
  authTokens.set(token, user);
  return token;
}

/** Mount the Table's HTTP routes: config + sign-in exchange. These
 *  must be registered BEFORE the static bundle and its SPA fallback in
 *  index.ts, or the fallback answers /api/table/* with index.html.
 *  Secrets stay server-side, always. */
export function registerTableRoutes(app: Express): void {
  app.get("/api/table/config", (_req: Request, res: Response) => {
    res.json({ discordClientId: DISCORD_CLIENT_ID || null, devMode: !TABLE_CONFIGURED });
  });

  // Spend a binding code (minted in the game by getTableBindCode):
  // the seat's proven Discord token names who is binding; the code
  // names the Tender. One Discord name ↔ one Tender: binding moves
  // the Tender's bond wholesale and replaces this name's old bond.
  app.post("/api/table/bind", async (req: Request, res: Response) => {
    const token = String(req.body?.token ?? "");
    const code = String(req.body?.code ?? "").trim().toUpperCase();
    const user = authTokens.get(token);
    if (!user) { res.status(401).json({ error: "That seat is not signed in — reopen the Table from Discord." }); return; }
    if (!code) { res.status(400).json({ error: "Give the binding code from the game." }); return; }
    const rows = await db.select().from(schema.tableBindCodes)
      .where(eq(schema.tableBindCodes.code, code)).limit(1);
    const row = rows[0];
    if (!row || row.usedAt !== null || row.expiresAt < Date.now()) {
      res.status(400).json({ error: "That code has faded or was already spent. Take a fresh one in the game." });
      return;
    }
    await db.update(schema.tableBindCodes).set({ usedAt: Date.now() })
      .where(eq(schema.tableBindCodes.code, code));
    await db.delete(schema.tableBindings)
      .where(eq(schema.tableBindings.tenderId, row.tenderId));
    await db.insert(schema.tableBindings)
      .values({ discordId: user.id, tenderId: row.tenderId })
      .onConflictDoUpdate({ target: schema.tableBindings.discordId, set: { tenderId: row.tenderId } });
    res.json({ ok: true, tenderName: await tenderDisplayName(row.tenderId) });
  });

  // THE DISCORD INTRO DOOR'S BINDING ROAD: the Discord seat
  // token proves the Discord identity, and the Tender session
  // token proves the Tender. Both proofs are required — a name
  // alone binds nothing. Unlike the code road above, this road
  // never moves a binding: a Discord identity that already
  // stands bound, or a Tender who already stands bound to
  // another Discord identity, is refused in plain words.
  app.post("/api/table/bind-intro", async (req: Request, res: Response) => {
    const token = String(req.body?.token ?? "");
    const tenderToken = String(req.body?.tenderToken ?? "");
    const user = authTokens.get(token);
    if (!user) { res.status(401).json({ error: "That seat is not signed in — reopen the Table from Discord." }); return; }
    const tender = await tenderFromToken(tenderToken).catch(() => null);
    if (!tender) { res.status(401).json({ error: "That Tender sign-in has faded — sign in again, and the binding can be made." }); return; }
    const boundTenderId = await bindingFor(user.id);
    if (boundTenderId !== null) {
      res.status(409).json({ error: "This Discord name is already bound to a Tender — the intro door never moves a binding." });
      return;
    }
    const tenderBindings = await db.select().from(schema.tableBindings)
      .where(eq(schema.tableBindings.tenderId, tender.id)).limit(1);
    if (tenderBindings.length) {
      res.status(409).json({ error: "That Tender is already bound to another Discord name — the intro door never moves a binding." });
      return;
    }
    try {
      await db.insert(schema.tableBindings).values({ discordId: user.id, tenderId: tender.id });
    } catch {
      // The checks above and this insert are not one breath: a
      // twin request in the same instant can win the row first,
      // and the UNIQUE index on tender_id (store.ts) then turns
      // this insert away. That is a refusal, not a failure —
      // answer with the standing 409 wordings, naming whichever
      // side the winning row stands on; never a bare 500.
      if ((await bindingFor(user.id)) !== null) {
        res.status(409).json({ error: "This Discord name is already bound to a Tender — the intro door never moves a binding." });
        return;
      }
      const raced = await db.select().from(schema.tableBindings)
        .where(eq(schema.tableBindings.tenderId, tender.id)).limit(1);
      if (raced.length) {
        res.status(409).json({ error: "That Tender is already bound to another Discord name — the intro door never moves a binding." });
        return;
      }
      res.status(500).json({ error: "The binding could not be made — try again." });
      return;
    }
    res.json({ ok: true, bound: true, tenderName: await tenderDisplayName(tender.id) });
  });

  app.post("/api/table/auth", async (req: Request, res: Response) => {
    const code = String(req.body?.code ?? "");
    if (!code) { res.status(400).json({ error: "Missing sign-in code." }); return; }
    if (!TABLE_CONFIGURED) { res.status(503).json({ error: "Discord is not configured on the server yet." }); return; }
    try {
      const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: DISCORD_CLIENT_ID,
          client_secret: DISCORD_CLIENT_SECRET,
          grant_type: "authorization_code",
          code,
        }),
      });
      if (!tokenRes.ok) { res.status(401).json({ error: "Discord refused the sign-in." }); return; }
      const tok = (await tokenRes.json()) as { access_token: string };
      const userRes = await fetch("https://discord.com/api/users/@me", {
        headers: { Authorization: `Bearer ${tok.access_token}` },
      });
      if (!userRes.ok) { res.status(401).json({ error: "Discord would not name you." }); return; }
      const user = (await userRes.json()) as { id: string; username: string; global_name?: string | null };
      const name = user.global_name || user.username;
      const token = issueTableToken({ id: String(user.id), name });
      const boundTenderId = await bindingFor(String(user.id));
      res.json({
        token,
        accessToken: tok.access_token,
        user: { id: String(user.id), name },
        bound: boundTenderId !== null,
        tenderName: boundTenderId !== null ? await tenderDisplayName(boundTenderId) : null,
      });
    } catch {
      res.status(502).json({ error: "Discord could not be reached." });
    }
  });
}

/** Mount the Table's realtime room socket on the HTTP server. */
export function registerTableSocket(server: Server): void {
  void refreshGrimoire();
  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    let pathname = "";
    try { pathname = new URL(req.url ?? "/", "http://localhost").pathname; } catch {}
    if (pathname === "/table/ws") {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
    } else if (pathname === "/api/movement-socket") {
      // The movement stream's order socket (movementStream.ts)
      // owns this road; its own upgrade listener answers.
    } else {
      socket.destroy();
    }
  });
  wss.on("connection", handleConnection);

  // Keep dead sockets from lingering as ghosts at the Table.
  const sweep = setInterval(() => {
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN && client.readyState !== WebSocket.CONNECTING) {
        try { client.terminate(); } catch {}
      }
    }
  }, 30_000);
  sweep.unref?.();

  // AWAY SEATS lapse: a held seat whose Tender has not returned
  // within the grace becomes a TRUE leaving — this reaper, not
  // the socket's close, speaks the leaving words (the Risk of
  // Confluence stake tell among them, exactly as a departure
  // was always told). A room left with no one live and no seat
  // held is put away like an emptied room has always been.
  const reap = setInterval(() => {
    const now = Date.now();
    for (const room of [...rooms.values()]) {
      let lapsed = false;
      for (const [key, held] of [...room.away]) {
        if (now - held.leftAt < AWAY_GRACE_MS) continue;
        room.away.delete(key);
        lapsed = true;
        const p = held.player;
        if (room.players.size > 0) tell(room, `${p.name}'s held seat lapses — they have left the Table.`);
        // THE STORYTELLER'S SEAT (Campaign Build 1): a seat
        // held only stands while its holder's own seat
        // stands. When the holder's held seat lapses, the
        // storyteller's seat returns to unclaimed — and the
        // grants that holder gave fall with it, as does a
        // lapsed participant's own grant.
        if (room.campaign && room.campaign.storytellerKey === key) {
          room.campaign.storytellerKey = null;
          room.campaign.storytenderName = null;
          room.campaign.panelAccess = [];
          if (room.players.size > 0) tell(room, "📖 The Storyteller's seat stands unclaimed — its holder has left the Table.");
          saveCampaign(room);
        } else if (room.campaign && room.campaign.panelAccess.includes(key)) {
          room.campaign.panelAccess = room.campaign.panelAccess.filter(k => k !== key);
          saveCampaign(room);
        }
        // THE RISK OF CONFLUENCE (§4.3): a stake poured into a
        // living campaign stays in the pot when its Tender goes.
        if (room.campaign?.seeded && !room.campaign.over && !p.watcher && !p.storytender) {
          tell(room, `${p.name}'s stake stays in the pot (✦${room.campaign.bank}) — it divides only among those seated when the campaign turns home, unless they return.`);
        }
      }
      if (!lapsed) continue;
      if (room.players.size === 0 && room.away.size === 0) {
        if (room.campaign && !room.campaign.over) saveCampaign(room);
        endBattle(room); rooms.delete(room.id);
      } else if (room.players.size > 0) {
        sendState(room);
      }
    }
  }, 5_000);
  reap.unref?.();
}
