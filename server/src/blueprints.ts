// ── BLUEPRINTS (Nigel, 2026-12-20) ─────────────────────
// Unreal-style visual scripting for the workshop: Nigel
// drags nodes, wires them together, and the graph gives a
// thing different behaviour. Behaviour graphs first (the
// cursed species) and spell graphs first (the Grimoire's
// spells), then world-event graphs in the next build —
// his order, 2026-12-20 08:23.
//
// The law of this module: a graph is DATA, never code.
// Nodes are a fixed whitelist of real machinery the game
// already runs (chase/flee/wander/hold in the battle
// settle; cost/reach/roll/heal in the cast roads). No
// eval, no user text executed, bounded nodes/wires/steps,
// workshop auth only at the doors (index.ts). A thing with
// no graph attached behaves exactly as it always has.
//
// ONE GAME, BOTH GROUNDS (Nigel, 2026-12-20 19:46:
// "disord is supposed to be the same game it should also
// be effected by the blueprint system"): the same graph,
// same nodes, same values drive the homeland settle and
// the Discord Table referee. No homeland-only node.
//
// Execution model, plain: one white wire road. Start at
// "When it acts" / "When it is cast", follow the wire;
// a question node takes its Then or Otherwise road. The
// first movement node reached decides how it moves;
// pace/mend nodes multiply/add as the road passes them;
// Attack governs its strike (harm, reach, timing — it
// replaced Bite this hard, Nigel 2026-12-21, and old bite
// graphs migrate onto it); Summon and Launch are actions
// on their own cooldowns. Spell nodes add up their
// changes to the cast.

import { sqlite } from "./store.js";

export type BlueprintKind = "behaviour" | "spell" | "world";

export interface BlueprintField {
  key: string; label: string;
  type: "number" | "choice" | "toggle";
  def: number | string | boolean;
  min?: number; max?: number; step?: number;
  options?: { value: string; label: string }[];
}
export interface BlueprintNodeDef {
  type: string;
  kind: BlueprintKind | "both";
  label: string;
  plain: string;
  outs: string[]; // exec out ports, in drawn order
  hasIn: boolean;
  fields?: BlueprintField[];
}
/** RANGE UNITS (Nigel, 2026-12-22): range values are COLUMNS,
 *  not territories. A territory is 17 columns across, while
 *  homeland positions are territory units — so a value of 8
 *  reaches 8/17 of a territory, never 8 territories. Values
 *  themselves are unchanged; only the unit reading is fixed. */
export const COLUMNS_PER_TERRITORY = 17;
export const columnRangeInTerritories = (columns: number): number => columns / COLUMNS_PER_TERRITORY;
const num = (key: string, label: string, def: number, min: number, max: number, step: number): BlueprintField =>
  ({ key, label, type: "number", def, min, max, step });

export const BLUEPRINT_NODES: BlueprintNodeDef[] = [
  // Behaviour road
  { type: "start", kind: "behaviour", label: "When it acts", plain: "The road runs each time the creature takes its turn to move and bite, on both grounds — homeland and Discord Table. A graph may also begin from When it is hurt or When it dies.", outs: ["then"], hasIn: false },
  { type: "when_hurt", kind: "behaviour", label: "When it is hurt", plain: "The road runs the moment a blow lands on it, on both grounds — wire it to Summon, Launch, Attack, a movement, or Mend itself for a reaction. Action cooldowns still bind, and a hurt road cannot retrigger itself.", outs: ["then"], hasIn: false },
  { type: "when_dies", kind: "behaviour", label: "When it dies", plain: "The road runs once as it dies, on both grounds, beside the standing death law (matter falls, XP pays, worms split). Wire it to Summon for a death-spawn or Launch for a dying volley. Movement, pace and mending cannot ride a death road.", outs: ["then"], hasIn: false },
  { type: "if_near", kind: "behaviour", label: "If an Awokin is near", plain: "Asks whether the nearest standing Awokin is within this many columns. Then road if yes, Otherwise road if no.", outs: ["then", "otherwise"], hasIn: true, fields: [num("range", "within columns", 4, 1, 12, 0.5)] },
  { type: "if_hurt", kind: "behaviour", label: "If it is hurt below", plain: "Asks whether its health has fallen below this share of whole. Then road if yes, Otherwise road if no.", outs: ["then", "otherwise"], hasIn: true, fields: [num("pct", "percent of whole health", 40, 5, 95, 5)] },
  { type: "if_bold", kind: "behaviour", label: "If its kind stands bold", plain: "Boldness is Nigel's law: enough of its kind gathered near to dare an attack. Then road if bold, Otherwise if not.", outs: ["then", "otherwise"], hasIn: true },
  { type: "chase", kind: "behaviour", label: "Chase the nearest Awokin", plain: "It walks straight at the nearest standing Awokin and bites when it arrives, whatever its kind usually does.", outs: ["then"], hasIn: true },
  { type: "flee", kind: "behaviour", label: "Run from the nearest Awokin", plain: "It walks straight away from the nearest standing Awokin.", outs: ["then"], hasIn: true },
  { type: "wander", kind: "behaviour", label: "Wander the cursed land", plain: "It drifts over cursed ground near its home, as unbold dark does, on both grounds.", outs: ["then"], hasIn: true },
  { type: "hold", kind: "behaviour", label: "Hold still and guard", plain: "It does not walk. It still bites anything that comes within reach.", outs: ["then"], hasIn: true },
  { type: "go_home", kind: "behaviour", label: "Return to its home ground", plain: "It walks back to the ground it rose from, on both grounds.", outs: ["then"], hasIn: true },
  { type: "pace", kind: "behaviour", label: "Move at this pace", plain: "Multiplies its walking pace from here on. 1 is its usual pace, 2 is twice as fast, 0.5 is half.", outs: ["then"], hasIn: true, fields: [num("mult", "times its usual pace", 1.5, 0.25, 3, 0.25)] },
  { type: "attack", kind: "both", label: "Attack", plain: "It strikes the nearest Awokin within this reach, this hard, this often — on both grounds. Cooldown 0 keeps its usual strike timing. This replaced Bite this hard.", outs: ["then"], hasIn: true, fields: [num("mult", "times its usual harm", 1.5, 0.25, 3, 0.25), num("reach", "reach in columns", 1.5, 0.5, 4, 0.5), num("cooldown", "seconds between strikes (0 = usual)", 0, 0, 30, 0.5), num("fxBurst", "effect burst shards on impact", 14, 0, 60, 1)] },
  { type: "summon", kind: "both", label: "Summon", plain: "It calls more of the dark beside it, on both grounds: pick which enemy, ghost or solid, its size, how many at once, how many of its summons may stand at once, and how often. Ghosts are translucent, frailer, and thin out after a while.", outs: ["then"], hasIn: true, fields: [
    { key: "kind", label: "which enemy", type: "choice", def: "walker", options: ["walker", "mauler", "worm", "moth", "fray", "creeper", "hollow", "unraveler", "tangle"].map(k => ({ value: k, label: k[0].toUpperCase() + k.slice(1) })) },
    { key: "ghost", label: "ghost (off = solid)", type: "toggle", def: true },
    { key: "size", label: "size", type: "choice", def: "small", options: [{ value: "small", label: "Small" }, { value: "medium", label: "Medium" }, { value: "large", label: "Large" }] },
    num("count", "how many at once", 2, 1, 6, 1), num("cap", "most of its summons standing", 4, 1, 12, 1), num("cooldown", "seconds between summons", 6, 1, 60, 1)] },
    { type: "launch", kind: "both", label: "Launch", plain: "It hurls projectiles at the nearest Awokin within range, on both grounds. Pick the effect style — shard cluster, matter meteor, or plain — its trail shards and impact burst. Pick the type — dark shard (plain harm), web (half harm, holds them), stone (harm and a shove), fire (harm, then burns) — how many per volley, how often, and the damage each carries. Shots travel; harm lands on arrival, shield first.", outs: ["then"], hasIn: true, fields: [
    { key: "projectile", label: "projectile type", type: "choice", def: "shard", options: [{ value: "shard", label: "Dark shard" }, { value: "web", label: "Web" }, { value: "stone", label: "Stone" }, { value: "fire", label: "Fire" }] },
    num("count", "projectiles per volley", 1, 1, 8, 1), num("range", "range in columns", 5, 1, 10, 0.5), num("harm", "damage each", 3, 1, 20, 1), num("cooldown", "seconds between volleys", 5, 1, 60, 1),
    { key: "fxStyle", label: "effect style", type: "choice", def: "cluster", options: [{ value: "cluster", label: "Shard cluster" }, { value: "meteor", label: "Matter meteor" }, { value: "plain", label: "Plain" }] },
    num("fxTrail", "trail shards around it", 3, 0, 12, 1), num("fxBurst", "effect burst shards on impact", 14, 0, 60, 1)] },
  { type: "mend", kind: "behaviour", label: "Mend itself", plain: "It regains this much health each second, up to whole. It never mends past whole.", outs: ["then"], hasIn: true, fields: [num("perSec", "health each second", 0.5, 0, 5, 0.25)] },
  // World road (Nigel, 2026-12-22): beginnings are happenings
  // in the world; the road runs at the place it happened,
  // and Summon/Launch/Attack aim from that place.
  { type: "when_star_falls", kind: "world", label: "When a star falls", plain: "The road runs where a star seed lands, on both grounds — Nigel's meteor falls there, and on cursed ground the glowing hex begins purifying the territory column by column. Wire it to Summon, Launch, Attack or Ember burst at the fall spot.", outs: ["then"], hasIn: false },
  { type: "when_tile_purified", kind: "world", label: "When a tile stands fully purified", plain: "The road runs at the tile the moment its last column purifies and the territory is claimed — a gold ember burst already marks the completion; wire this to answer it, Summon if the dark should reply.", outs: ["then"], hasIn: false },
  { type: "when_beacon_unlit", kind: "world", label: "When the beacon goes unlit", plain: "The road runs at the beacon the moment its light goes out and the curse can gain ground again. Wire it to Summon for ghost Walkers gathering at the rim.", outs: ["then"], hasIn: false },
  { type: "when_basin_forms", kind: "world", label: "When a basin forms", plain: "The road runs at the water the moment a contained body of source hexes first stands as a lake that will not empty when it spills. Wire it to answer the new water.", outs: ["then"], hasIn: false },
  { type: "when_dam_breaks", kind: "world", label: "When a dam breaks", plain: "The road runs at the breach the moment ground that held a lake drops and the water pours through. Wire it to Summon or Launch at the breach.", outs: ["then"], hasIn: false },
  { type: "when_water_overflows", kind: "world", label: "When water overflows", plain: "The road runs where a full lake spills past its rim or pours off the edge of the world. The lake itself does not empty.", outs: ["then"], hasIn: false },
  { type: "when_water_meets_fire", kind: "world", label: "When water meets fire", plain: "The road runs where water touches fire or fire-imbued ground and bursts into steam, pushing and obscuring. Wire it to answer the steam.", outs: ["then"], hasIn: false },
  { type: "when_island_docks", kind: "world", label: "When an island docks", plain: "The road runs at the island the moment a marching floating island arrives beside other land and stands docked against it. Wire it to Summon, Launch, Attack or Ember burst at the dock.", outs: ["then"], hasIn: false },
  { type: "when_island_breaks_away", kind: "world", label: "When an island breaks away", plain: "The road runs at the island the moment a floating island is ordered away from the land it stood beside — its bricks, water, plants and riders travel with it. Wire it to answer the parting.", outs: ["then"], hasIn: false },
  { type: "ember_burst", kind: "world", label: "Ember burst", plain: "Small glowing embers burst at the place the event happened. Pick how many and their colour — gold marks a territory completed.", outs: ["then"], hasIn: true, fields: [num("count", "embers in the burst", 40, 1, 120, 1), { key: "colour", label: "ember colour", type: "choice", def: "gold", options: [{ value: "gold", label: "Gold" }, { value: "ember", label: "Ember orange" }, { value: "violet", label: "Violet" }, { value: "white", label: "White" }] }] },
  // Spell road
  { type: "cast_start", kind: "spell", label: "When it is cast", plain: "Every spell graph begins here. The road runs once, as the spell is cast, and its changes ride that cast.", outs: ["then"], hasIn: false },
  { type: "cost", kind: "spell", label: "Change its energy cost", plain: "Adds to the spell's energy price on both grounds, homeland and Table. Negative makes it cheaper; it never falls below free.", outs: ["then"], hasIn: true, fields: [num("delta", "energy added (negative = cheaper)", 1, -10, 20, 1)] },
  { type: "reach", kind: "spell", label: "Cast it farther", plain: "Adds columns to how far from the Tender the spell may land, on both grounds — homeland and Discord Table alike.", outs: ["then"], hasIn: true, fields: [num("bonus", "extra columns of reach", 2, 0, 6, 1)] },
  { type: "roll", kind: "spell", label: "Steady the casting roll", plain: "Adds to the casting roll on both grounds, homeland and Discord Table, so the spell fizzles less. Negative makes it wilder.", outs: ["then"], hasIn: true, fields: [num("bonus", "added to the roll", 2, -5, 10, 1)] },
  { type: "heal_more", kind: "spell", label: "Mend more health", plain: "Heal and the Springleaf's burst mend this much extra health, on both grounds. Other spells mend nothing, so there it changes nothing.", outs: ["then"], hasIn: true, fields: [num("bonus", "extra health mended", 3, 0, 20, 1)] },
];

const NODE_BY_TYPE = new Map(BLUEPRINT_NODES.map(n => [n.type, n]));
export const BLUEPRINT_LIMITS = { nodes: 64, wires: 128, steps: 64, name: 80 };
// The six cursed species, plus the Table's own dealt kinds
// (hollow/unraveler/tangle still stand at the Table though
// the homeland converted its rows to species) — every kind
// that stands on either ground can wear a graph, so no
// ground's dark stands outside the system.
export const BEHAVIOUR_TARGETS = ["walker", "mauler", "worm", "moth", "fray", "creeper", "hollow", "unraveler", "tangle"] as const;

export interface BlueprintDoc {
  nodes: { id: string; type: string; x: number; y: number; values: Record<string, number | string | boolean> }[];
  wires: { id: string; fromNode: string; fromPort: string; toNode: string }[];
}

function ensureTables() {
  sqlite.exec(`CREATE TABLE IF NOT EXISTS blueprint_graphs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, kind TEXT NOT NULL,
    doc TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL)`);
  sqlite.exec(`CREATE TABLE IF NOT EXISTS blueprint_versions (
    graph_id INTEGER NOT NULL, version INTEGER NOT NULL, doc TEXT NOT NULL, saved_at INTEGER NOT NULL,
    PRIMARY KEY (graph_id, version))`);
  sqlite.exec(`CREATE TABLE IF NOT EXISTS blueprint_attachments (
    target TEXT PRIMARY KEY, graph_id INTEGER NOT NULL, attached_at INTEGER NOT NULL)`);
}
ensureTables();

/** Plain-words validation. Returns the first refusal, or
 *  null when the graph may run. The same law the editor
 *  shows Nigel before saving — the server never trusts
 *  the editor's word alone. */
/** Old bite graphs migrate onto Attack (Nigel, 2026-12-21:
 *  Bite this hard is replaced) — harm carries over, reach
 *  and timing take the standing measures. */
export function migrateBlueprintDoc(doc: any): any {
  if (!doc || !Array.isArray(doc.nodes)) return doc;
  return { ...doc, nodes: doc.nodes.map((n: any) => n?.type === "bite"
    ? { ...n, type: "attack", values: { mult: Number(n.values?.mult ?? 1.5), reach: 1.5, cooldown: 0 } } : n) };
}

export function validateBlueprint(kind: string, rawDoc: any): string | null {
  const doc = migrateBlueprintDoc(rawDoc);
  if (kind !== "behaviour" && kind !== "spell" && kind !== "world") return "A blueprint is a behaviour, spell or world graph — nothing else yet.";
  if (!doc || !Array.isArray(doc.nodes) || !Array.isArray(doc.wires)) return "The graph is missing its nodes or its wires.";
  if (doc.nodes.length > BLUEPRINT_LIMITS.nodes) return `Too many nodes — a graph holds at most ${BLUEPRINT_LIMITS.nodes}.`;
  if (doc.wires.length > BLUEPRINT_LIMITS.wires) return `Too many wires — a graph holds at most ${BLUEPRINT_LIMITS.wires}.`;
  const ids = new Set<string>();
  const startTypes = new Set<string>();
  for (const n of doc.nodes) {
    if (!n || typeof n.id !== "string" || !n.id || ids.has(n.id)) return "Two nodes share one name inside the graph, or a node has none.";
    ids.add(n.id);
    const def = NODE_BY_TYPE.get(String(n.type));
    if (!def) return `“${String(n.type)}” is not a node the workshop knows.`;
    if (def.kind !== kind && def.kind !== "both") return `“${def.label}” belongs in a ${def.kind} graph, not a ${kind} graph.`;
    if (!def.hasIn) {
      if (startTypes.has(n.type)) return `A graph begins from one “${def.label}” — it cannot hold two.`;
      startTypes.add(n.type);
    }
    for (const f of def.fields ?? []) {
      const v = n.values?.[f.key] ?? f.def;
      if (f.type === "number") {
        const numV = Number(v);
        if (!Number.isFinite(numV) || numV < (f.min ?? -Infinity) || numV > (f.max ?? Infinity))
          return `“${def.label}” — ${f.label} needs a number between ${f.min} and ${f.max}.`;
      } else if (f.type === "choice") {
        if (!f.options?.some(o => o.value === v))
          return `“${def.label}” — ${f.label} must be one of: ${f.options?.map(o => o.label).join(", ")}.`;
      } else if (typeof v !== "boolean") {
        return `“${def.label}” — ${f.label} is a switch, on or off.`;
      }
    }
  }
  if (kind === "behaviour" && startTypes.size === 0)
    return "A behaviour graph needs a beginning — “When it acts”, “When it is hurt”, or “When it dies”.";
  if (kind === "world" && startTypes.size === 0)
    return "A world graph needs a beginning — a star falls, a tile purified, the beacon unlit, a basin forms, a dam breaks, water overflows, or water meets fire.";
  if (kind === "spell" && !startTypes.has("cast_start"))
    return "A spell graph needs exactly one “When it is cast” node to begin from.";
  const outTaken = new Set<string>();
  for (const w of doc.wires) {
    const from = doc.nodes.find((n: any) => n.id === w?.fromNode);
    const to = doc.nodes.find((n: any) => n.id === w?.toNode);
    if (!from || !to) return "A wire runs to a node that is not in the graph.";
    const def = NODE_BY_TYPE.get(from.type)!;
    if (!def.outs.includes(String(w.fromPort))) return `“${def.label}” has no road called “${String(w.fromPort)}” to wire from.`;
    if (!NODE_BY_TYPE.get(to.type)!.hasIn) return "The beginning node takes no wire into it — the road starts there.";
    const key = `${w.fromNode}:${w.fromPort}`;
    if (outTaken.has(key)) return `One road out of “${def.label}” can carry only one wire.`;
    outTaken.add(key);
  }
  // No road may loop back on itself: walk every road with a
  // visited set; a graph that circles would never finish
  // deciding, so it is refused in plain words.
  const nextOf = new Map<string, string[]>();
  for (const w of doc.wires) {
    const list = nextOf.get(w.fromNode) ?? [];
    list.push(w.toNode); nextOf.set(w.fromNode, list);
  }
  const state = new Map<string, number>(); // 1 = on this road, 2 = done
  const walk = (id: string): boolean => {
    if (state.get(id) === 1) return false;
    if (state.get(id) === 2) return true;
    state.set(id, 1);
    for (const nx of nextOf.get(id) ?? []) if (!walk(nx)) return false;
    state.set(id, 2);
    return true;
  };
  for (const n of doc.nodes) if (!walk(n.id)) return "A wire loops back on itself — the road would circle forever and never decide. Break the loop.";
  // A death road carries actions, not a living body:
  // movement, pace and mending wired from When it dies
  // are refused in plain words rather than silently dead.
  const dies = doc.nodes.find((n: any) => n.type === "when_dies");
  if (dies) {
    const seen = new Set<string>(); const queue = [dies.id];
    while (queue.length) {
      const id = queue.pop()!;
      if (seen.has(id)) continue; seen.add(id);
      const node = doc.nodes.find((n: any) => n.id === id);
      if (node && ["chase", "flee", "wander", "hold", "go_home", "pace", "mend"].includes(node.type))
        return `“${NODE_BY_TYPE.get(node.type)!.label}” cannot ride a death road — the body is gone. Wire When it dies to Summon, Launch or Attack.`;
      for (const nx of nextOf.get(id) ?? []) queue.push(nx);
    }
  }
  return null;
}

function cleanDoc(rawDoc: any): BlueprintDoc {
  const doc = migrateBlueprintDoc(rawDoc);
  return {
    nodes: doc.nodes.map((n: any) => {
      const def = NODE_BY_TYPE.get(n.type)!;
      const values: Record<string, number | string | boolean> = {};
      for (const f of def.fields ?? []) {
        const v = n.values?.[f.key] ?? f.def;
        values[f.key] = f.type === "number" ? Number(v) : f.type === "toggle" ? !!v : String(v);
      }
      return { id: String(n.id), type: n.type, x: Number(n.x) || 0, y: Number(n.y) || 0, values };
    }),
    wires: doc.wires.map((w: any, i: number) => ({
      id: String(w.id ?? `w${i}`), fromNode: String(w.fromNode), fromPort: String(w.fromPort), toNode: String(w.toNode),
    })),
  };
}

// Compiled road cache: target -> parsed doc (or null).
// Cleared whole on any save/attach/detach — small, honest.
let roadCache = new Map<string, { kind: BlueprintKind; doc: BlueprintDoc } | null>();
function clearRoadCache() { roadCache = new Map(); }

function attachedDoc(target: string): { kind: BlueprintKind; doc: BlueprintDoc } | null {
  if (roadCache.has(target)) return roadCache.get(target)!;
  let found: { kind: BlueprintKind; doc: BlueprintDoc } | null = null;
  try {
    const row = sqlite.prepare(
      `SELECT g.kind AS kind, g.doc AS doc FROM blueprint_attachments a
       JOIN blueprint_graphs g ON g.id = a.graph_id WHERE a.target = ?`).get(target) as any;
    if (row) {
      const doc = JSON.parse(row.doc);
      if (!validateBlueprint(row.kind, doc)) found = { kind: row.kind, doc: cleanDoc(doc) };
    }
  } catch { found = null; }
  roadCache.set(target, found);
  return found;
}

export interface BehaviourIntent {
  action: "chase" | "flee" | "wander" | "hold" | "go_home" | null;
  paceMult: number; powerMult: number; mendPerSec: number;
  attack: { nodeId: string; mult: number; reach: number; cooldownSec: number; fxBurst: number } | null;
  summons: { nodeId: string; kind: string; ghost: boolean; size: string; count: number; cap: number; cooldownSec: number }[];
  launches: { nodeId: string; projectile: string; count: number; range: number; harm: number; cooldownSec: number;
    fx: { style: string; trail: number; burst: number } }[];
}

/** Per-body action cooldowns (summon/launch), in memory:
 *  a restart frees every cooldown, as other referee clocks
 *  restart empty. Key names ground, body and node. */
const actionNextAt = new Map<string, number>();
export function blueprintActionReady(key: string, now: number, cooldownSec: number): boolean {
  if (now < (actionNextAt.get(key) ?? 0)) return false;
  actionNextAt.set(key, now + Math.max(0, cooldownSec) * 1000);
  if (actionNextAt.size > 4000) for (const [k, v] of actionNextAt) if (v < now) actionNextAt.delete(k);
  return true;
}

/** Run a species' behaviour graph for one body, this step.
 *  Null when the species has no graph — its standing law
 *  runs untouched. Bounded steps; a broken graph is no
 *  graph, never a crash in the settle. */
/** Event-road re-entry guard: a hurt road's own harm
 *  (or a chain of reactions) cannot retrigger the same
 *  body's event unbounded; total event depth is capped. */
const eventDepth = new Map<string, number>();
let eventTotal = 0;
export function blueprintEventEnter(key: string): boolean {
  if ((eventDepth.get(key) ?? 0) > 0 || eventTotal >= 8) return false;
  eventDepth.set(key, 1); eventTotal++;
  return true;
}
export function blueprintEventLeave(key: string): void {
  if (eventDepth.delete(key)) eventTotal = Math.max(0, eventTotal - 1);
}

export type BlueprintEvent = "acts" | "hurt" | "dies";
export function behaviourIntentFor(species: string | null, ctx: { nearDist: number; hpFrac: number; bold: boolean }, event: BlueprintEvent = "acts"): BehaviourIntent | null {
  if (!species) return null;
  const found = attachedDoc(`enemy:${species}`);
  if (!found || found.kind !== "behaviour") return null;
  const { doc } = found;
  const byId = new Map(doc.nodes.map(n => [n.id, n]));
  const wireFrom = new Map(doc.wires.map(w => [`${w.fromNode}:${w.fromPort}`, w.toNode]));
  const startType = event === "hurt" ? "when_hurt" : event === "dies" ? "when_dies" : "start";
  let cur = doc.nodes.find(n => n.type === startType);
  if (!cur) return null; // no such beginning: standing law, untouched
  const intent: BehaviourIntent = { action: null, paceMult: 1, powerMult: 1, mendPerSec: 0, attack: null, summons: [], launches: [] };
  for (let step = 0; cur && step < BLUEPRINT_LIMITS.steps; step++) {
    let port = "then";
    switch (cur.type) {
      case "if_near": port = ctx.nearDist <= columnRangeInTerritories(Number(cur.values.range ?? 4)) ? "then" : "otherwise"; break;
      case "if_hurt": port = ctx.hpFrac * 100 < Number(cur.values.pct ?? 40) ? "then" : "otherwise"; break;
      case "if_bold": port = ctx.bold ? "then" : "otherwise"; break;
      case "chase": case "flee": case "wander": case "hold": case "go_home":
        if (!intent.action) intent.action = cur.type as BehaviourIntent["action"];
        break;
      case "pace": intent.paceMult *= Number(cur.values.mult ?? 1); break;
      case "attack":
        if (!intent.attack) intent.attack = { nodeId: cur.id, mult: Number(cur.values.mult ?? 1.5),
          reach: Number(cur.values.reach ?? 1.5), cooldownSec: Number(cur.values.cooldown ?? 0),
          fxBurst: Math.min(60, Math.max(0, Number(cur.values.fxBurst ?? 14))) };
        break;
      case "summon":
        intent.summons.push({ nodeId: cur.id, kind: String(cur.values.kind ?? "walker"),
          ghost: cur.values.ghost !== false, size: String(cur.values.size ?? "small"),
          count: Number(cur.values.count ?? 2), cap: Number(cur.values.cap ?? 4),
          cooldownSec: Number(cur.values.cooldown ?? 6) });
        break;
      case "launch":
        intent.launches.push({ nodeId: cur.id, projectile: String(cur.values.projectile ?? "shard"),
          count: Number(cur.values.count ?? 1), range: Number(cur.values.range ?? 5),
          harm: Number(cur.values.harm ?? 3), cooldownSec: Number(cur.values.cooldown ?? 5),
          fx: { style: ["cluster", "meteor", "plain"].includes(String(cur.values.fxStyle)) ? String(cur.values.fxStyle) : "cluster",
            trail: Math.min(12, Math.max(0, Number(cur.values.fxTrail ?? 3))),
            burst: Math.min(60, Math.max(0, Number(cur.values.fxBurst ?? 14))) } });
        break;
      case "mend": intent.mendPerSec += Number(cur.values.perSec ?? 0); break;
    }
    const nextId = wireFrom.get(`${cur.id}:${port}`);
    cur = nextId ? byId.get(nextId) : undefined;
  }
  intent.paceMult = Math.min(6, Math.max(0.1, intent.paceMult));
  intent.powerMult = Math.min(6, Math.max(0.1, intent.attack?.mult ?? 1));
  intent.mendPerSec = Math.min(10, Math.max(0, intent.mendPerSec));
  return intent;
}

export interface SpellGraphChanges { costDelta: number; reachBonus: number; rollBonus: number; healBonus: number }

/** Run a spell's graph for one cast. Null when the spell
 *  has no graph — its standing numbers ride untouched. */
export function spellGraphChangesFor(spellKey: string): SpellGraphChanges | null {
  const found = attachedDoc(`spell:${spellKey}`);
  if (!found || found.kind !== "spell") return null;
  const { doc } = found;
  const byId = new Map(doc.nodes.map(n => [n.id, n]));
  const wireFrom = new Map(doc.wires.map(w => [`${w.fromNode}:${w.fromPort}`, w.toNode]));
  let cur = doc.nodes.find(n => n.type === "cast_start");
  const ch: SpellGraphChanges = { costDelta: 0, reachBonus: 0, rollBonus: 0, healBonus: 0 };
  for (let step = 0; cur && step < BLUEPRINT_LIMITS.steps; step++) {
    if (cur.type === "cost") ch.costDelta += Number(cur.values.delta ?? 0);
    else if (cur.type === "reach") ch.reachBonus += Number(cur.values.bonus ?? 0);
    else if (cur.type === "roll") ch.rollBonus += Number(cur.values.bonus ?? 0);
    else if (cur.type === "heal_more") ch.healBonus += Number(cur.values.bonus ?? 0);
    const nextId = wireFrom.get(`${cur.id}:then`);
    cur = nextId ? byId.get(nextId) : undefined;
  }
  ch.costDelta = Math.min(40, Math.max(-20, ch.costDelta));
  ch.reachBonus = Math.min(12, Math.max(0, ch.reachBonus));
  ch.rollBonus = Math.min(20, Math.max(-10, ch.rollBonus));
  ch.healBonus = Math.min(40, Math.max(0, ch.healBonus));
  return ch;
}

export type WorldEventKind = "star_falls" | "tile_purified" | "beacon_unlit" | "basin_forms" | "dam_breaks" | "water_overflows" | "water_meets_fire" | "island_docks" | "island_breaks_away";
export interface WorldIntent {
  attack: BehaviourIntent["attack"];
  summons: BehaviourIntent["summons"];
  launches: BehaviourIntent["launches"];
  bursts: { nodeId: string; count: number; colour: string }[];
}
/** Run the world graph's road for one happening. Null when
 *  no world graph stands or it has no such beginning —
 *  standing law runs untouched. Actions aim at the event
 *  place; the grounds' executors carry them out. */
export function worldIntentFor(event: WorldEventKind): WorldIntent | null {
  const found = attachedDoc("world");
  if (!found || found.kind !== "world") return null;
  const { doc } = found;
  const byId = new Map(doc.nodes.map(n => [n.id, n]));
  const wireFrom = new Map(doc.wires.map(w => [`${w.fromNode}:${w.fromPort}`, w.toNode]));
  const startType = `when_${event}`;
  let cur = doc.nodes.find(n => n.type === startType);
  if (!cur) return null;
  const intent: WorldIntent = { attack: null, summons: [], launches: [], bursts: [] };
  for (let step = 0; cur && step < BLUEPRINT_LIMITS.steps; step++) {
    switch (cur.type) {
      case "attack":
        if (!intent.attack) intent.attack = { nodeId: cur.id, mult: Number(cur.values.mult ?? 1.5),
          reach: Number(cur.values.reach ?? 1.5), cooldownSec: Number(cur.values.cooldown ?? 0),
          fxBurst: Math.min(60, Math.max(0, Number(cur.values.fxBurst ?? 14))) };
        break;
      case "summon":
        intent.summons.push({ nodeId: cur.id, kind: String(cur.values.kind ?? "walker"),
          ghost: cur.values.ghost !== false, size: String(cur.values.size ?? "small"),
          count: Number(cur.values.count ?? 2), cap: Number(cur.values.cap ?? 4),
          cooldownSec: Number(cur.values.cooldown ?? 6) });
        break;
      case "launch":
        intent.launches.push({ nodeId: cur.id, projectile: String(cur.values.projectile ?? "shard"),
          count: Number(cur.values.count ?? 1), range: Number(cur.values.range ?? 5),
          harm: Number(cur.values.harm ?? 3), cooldownSec: Number(cur.values.cooldown ?? 5),
          fx: { style: ["cluster", "meteor", "plain"].includes(String(cur.values.fxStyle)) ? String(cur.values.fxStyle) : "cluster",
            trail: Math.min(12, Math.max(0, Number(cur.values.fxTrail ?? 3))),
            burst: Math.min(60, Math.max(0, Number(cur.values.fxBurst ?? 14))) } });
        break;
      case "ember_burst":
        intent.bursts.push({ nodeId: cur.id, count: Math.min(120, Math.max(1, Number(cur.values.count ?? 40))),
          colour: ["gold", "ember", "violet", "white"].includes(String(cur.values.colour)) ? String(cur.values.colour) : "gold" });
        break;
    }
    const nextId = wireFrom.get(`${cur.id}:then`);
    cur = nextId ? byId.get(nextId) : undefined;
  }
  return intent;
}

// ── The workshop doors' work ────────────────────────────
export function blueprintShelf(spells: { key: string; name: string }[]) {
  const graphs = (sqlite.prepare("SELECT id, name, kind, doc, version, updated_at AS updatedAt FROM blueprint_graphs ORDER BY updated_at DESC").all() as any[])
    .map(g => ({ id: g.id, name: g.name, kind: g.kind, doc: migrateBlueprintDoc(JSON.parse(g.doc)), version: g.version, updatedAt: g.updatedAt,
      versions: (sqlite.prepare("SELECT version, saved_at AS savedAt FROM blueprint_versions WHERE graph_id = ? ORDER BY version DESC").all(g.id) as any[]) }));
  const attachments = sqlite.prepare("SELECT target, graph_id AS graphId FROM blueprint_attachments").all() as any[];
  return { graphs, attachments, nodes: BLUEPRINT_NODES, limits: BLUEPRINT_LIMITS,
    targets: { behaviour: BEHAVIOUR_TARGETS.map(s => ({ target: `enemy:${s}`, label: s[0].toUpperCase() + s.slice(1) })),
      spell: spells.map(s => ({ target: `spell:${s.key}`, label: s.name })),
      world: [{ target: "world", label: "The world" }] } };
}

export function saveBlueprint(args: { id?: number; name: string; kind: string; doc: any }): { id: number; version: number } | { error: string } {
  const name = String(args.name ?? "").trim().slice(0, BLUEPRINT_LIMITS.name);
  if (!name) return { error: "Give the graph a name first — a name you will know it by." };
  const refusal = validateBlueprint(args.kind, args.doc);
  if (refusal) return { error: refusal };
  const doc = JSON.stringify(cleanDoc(args.doc));
  const now = Date.now();
  if (args.id) {
    const row = sqlite.prepare("SELECT kind, version FROM blueprint_graphs WHERE id = ?").get(args.id) as any;
    if (!row) return { error: "That graph is no longer on the shelf." };
    if (row.kind !== args.kind) return { error: "A graph keeps its kind — make a new graph for the other kind." };
    const version = Number(row.version) + 1;
    sqlite.prepare("UPDATE blueprint_graphs SET name = ?, doc = ?, version = ?, updated_at = ? WHERE id = ?").run(name, doc, version, now, args.id);
    sqlite.prepare("INSERT INTO blueprint_versions (graph_id, version, doc, saved_at) VALUES (?, ?, ?, ?)").run(args.id, version, doc, now);
    clearRoadCache();
    return { id: args.id, version };
  }
  const info = sqlite.prepare("INSERT INTO blueprint_graphs (name, kind, doc, version, updated_at) VALUES (?, ?, ?, 1, ?)").run(name, args.kind, doc, now);
  const id = Number(info.lastInsertRowid);
  sqlite.prepare("INSERT INTO blueprint_versions (graph_id, version, doc, saved_at) VALUES (?, 1, ?, ?)").run(id, doc, now);
  clearRoadCache();
  return { id, version: 1 };
}

export function restoreBlueprintVersion(id: number, version: number): { version: number } | { error: string } {
  const graph = sqlite.prepare("SELECT version FROM blueprint_graphs WHERE id = ?").get(id) as any;
  if (!graph) return { error: "That graph is no longer on the shelf." };
  const old = sqlite.prepare("SELECT doc FROM blueprint_versions WHERE graph_id = ? AND version = ?").get(id, version) as any;
  if (!old) return { error: "That saved version is not on the shelf." };
  const next = Number(graph.version) + 1;
  const now = Date.now();
  sqlite.prepare("UPDATE blueprint_graphs SET doc = ?, version = ?, updated_at = ? WHERE id = ?").run(old.doc, next, now, id);
  sqlite.prepare("INSERT INTO blueprint_versions (graph_id, version, doc, saved_at) VALUES (?, ?, ?, ?)").run(id, next, old.doc, now);
  clearRoadCache();
  return { version: next };
}

export function deleteBlueprint(id: number): { error: string } | { ok: true } {
  sqlite.prepare("DELETE FROM blueprint_attachments WHERE graph_id = ?").run(id);
  sqlite.prepare("DELETE FROM blueprint_versions WHERE graph_id = ?").run(id);
  sqlite.prepare("DELETE FROM blueprint_graphs WHERE id = ?").run(id);
  clearRoadCache();
  return { ok: true };
}

export function attachBlueprint(target: string, graphId: number | null): { error: string } | { ok: true } {
  if (graphId == null) {
    sqlite.prepare("DELETE FROM blueprint_attachments WHERE target = ?").run(target);
    clearRoadCache();
    return { ok: true };
  }
  const graph = sqlite.prepare("SELECT kind FROM blueprint_graphs WHERE id = ?").get(graphId) as any;
  if (!graph) return { error: "That graph is no longer on the shelf." };
  const wantKind = target.startsWith("enemy:") ? "behaviour" : target.startsWith("spell:") ? "spell" : target === "world" ? "world" : null;
  if (!wantKind) return { error: "That is not a thing a graph can be given to yet." };
  if (graph.kind !== wantKind) return { error: `A ${graph.kind} graph cannot be given to that — it needs a ${wantKind} graph.` };
  if (wantKind === "behaviour" && !(BEHAVIOUR_TARGETS as readonly string[]).includes(target.slice(6)))
    return { error: "That kind of dark is not on the list a behaviour graph can be given to." };
  sqlite.prepare("INSERT INTO blueprint_attachments (target, graph_id, attached_at) VALUES (?, ?, ?) ON CONFLICT(target) DO UPDATE SET graph_id = excluded.graph_id, attached_at = excluded.attached_at")
    .run(target, graphId, Date.now());
  clearRoadCache();
  return { ok: true };
}
