import { useMemo, useState, type CSSProperties } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, GRIMOIRE_PAGE_SLOTS, GRIMOIRE_SLOT_COST, type GrimoireSpell, type SkillTreeState, type ZodiacNodeView } from "./api";
import { ElementGlyph, type GlyphElement } from "./glyphs";
import { WORKING_FACE } from "./workingFaces";
import { TENDER_CLASSES, type TenderClassId } from "./tenderArt";
import { WEAPONS, WEAPON_ORDER, weaponImg, type WeaponKey } from "./weaponArt";
import glyphSealImg from "./assets/glyphs/seal.png";
import glyphEngineImg from "./assets/glyphs/engine.png";
import glyphStandardImg from "./assets/glyphs/standard.png";
import glyphBeaconImg from "./assets/glyphs/beacon.png";
import glyphLatticeImg from "./assets/glyphs/lattice.png";
import glyphBladeImg from "./assets/glyphs/blade.png";
import glyphBladesImg from "./assets/glyphs/blades.png";
import glyphShardImg from "./assets/glyphs/shard.png";
import glyphCoilImg from "./assets/glyphs/coil.png";
import glyph05Img from "./assets/glyphs/trees.png";
import grimoireFrameImg from "./assets/grimoire-frame.png";

/**
 * THE SKILL ZODIAC (Nigel's directive via Law, 2026-10-17):
 * the catalogue on the wheel, inside the game. Clicking a
 * node selects it; unlocking spends points from the node's
 * pool and is judged by the server's whole unlock law —
 * roads from the Heart, the Heart first, gates, named
 * requirements, no stranding on release. The gods stand on
 * the wheel as CONSTELLATIONS — their canopies drawn as
 * star-clusters joined by light — never as pictures; the
 * Unseated keeps his place beyond the rim, nodeless.
 */
const SECTOR_COLOR: Record<string, string> = {
  heart: "#f0d68c", warden: "#e07856", binder: "#8fce7a", runewright: "#b48ce8",
  witch: "#e8a2c8", sage: "#9ed07e",
  rim: "#cfd6dd", lore: "#f2e3ac", warground: "#e07856", weather: "#7ec8e3",
  music: "#e8a2c8", grove: "#9ed07e", land: "#c9a86a", wake: "#a8d8b9",
  voice: "#f5f0dc", law: "#d8d8e8", party: "#8ce8d4",
};
/** The v2 wheel's sector labels: the five class-tailored
 *  roads and the shared rim (2026-10-22). The gods no longer
 *  stand as their own sectors — each god's stars are an arm
 *  of a road, named in the star's own detail. */
const SECTOR_LABEL: Record<string, string> = {
  warden: "Warden", runewright: "Runewright", binder: "Binder",
  witch: "Witch", sage: "Sage", rim: "The Rim",
};
const EL_EMOJI: Record<string, string> = { tide: "🌊", sky: "🌬️", stone: "🪨", root: "🌿", fire: "🔥" };
const ELEMENTS = ["root", "tide", "sky", "stone", "fire"] as const;
type ElementKey = (typeof ELEMENTS)[number];
/** The canonical element colours (Nigel, approved
 *  2026-10-10 — the same five the theme's --elem-* vars
 *  carry): an attunement orb denotes its element BY this
 *  colour. */
const EL_COLOR: Record<ElementKey, string> = { root: "#6a8a4e", tide: "#4e8a9b", sky: "#8d9fd6", stone: "#9c7c4c", fire: "#b8542e" };
/** Reach law (Phase C): an attuned weapon reaches as its element
 *  reaches; unattuned, it keeps its base reach. */
const ELEMENT_REACH: Record<string, number> = { stone: 1, root: 4, fire: 4, tide: 6, sky: 8 };
const BASE_REACH: Record<string, number> = { swordshield: 1, sword: 1, spear: 2, arrow: 8 };
const SIGNATURES: Record<string, { name: string; desc: string }> = {
  arrow: { name: "Pierce", desc: "+1 target per pass" },
  spear: { name: "Longshaft", desc: "+1 column reach" },
  sword: { name: "Keen", desc: "+2 damage" },
  swordshield: { name: "Aegis", desc: "+1 AC" },
};
const ROMAN = ["0", "I", "II", "III", "IV"];
/** Shadow Matter is a fractional stock (the lighthouse
 *  drinks it in fractions) — whole numbers show whole,
 *  fractions to one decimal. */
const fmtSm = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));
/** THE BOOK'S DRAWN FACES, by working key — the game's own
 *  hand-drawn runes, worn in the book through a gold mask
 *  (the spellbook's ruled face, 2026-10-23). The map follows
 *  the data of record (workingsData / glyphs-of-ward-and-
 *  rune): Seal glyph-08, Engine glyph-06, Standard glyph-01,
 *  Beacon glyph-10, Lattice glyph-07, the Blade glyph-02
 *  (the Springing Blade wears glyph-02 too, by that same
 *  record), Blades glyph-04, Crown Shard glyph-09, Coil
 *  glyph-03 — and glyph-05, imported here from the file the
 *  bundle calls trees.png, is the SPRINGLEAF's true face,
 *  permanently, by Nigel's 2026-10-20 ruling. The Twin Trees
 *  has NO entry: its new face is owed by Nigel's hand, and
 *  glyph-05 is never lent to it. THE SIX BOUND FACES (Bind
 *  Them All, Nigel's tap 2026-10-24 23:40) ride in from the
 *  one binding (workingFaces.ts): Shard Rain, Bats, Hold
 *  Rune, Rune Shatter, Bulwark and Black Gate wear their
 *  own art here, as on every ground — the same association
 *  the book's own data carries by glyph assetKey. Workings
 *  with no entry and no served glyph art (Heal) open on an
 *  owed frame carrying the working's name-mark — never
 *  another working's face. */
const FACE_BY_KEY: Record<string, string> = {
  seal: glyphSealImg, engine: glyphEngineImg, standard: glyphStandardImg,
  beacon: glyphBeaconImg, lattice: glyphLatticeImg, blade: glyphBladeImg,
  springblade: glyphBladeImg, blades: glyphBladesImg, shard: glyphShardImg,
  coil: glyphCoilImg, springleaf: glyph05Img, ...WORKING_FACE,
};
/** One page of the book: a weapon of the arsenal, or a
 *  working of the Grimoire. */
type BookEntry = { type: "weapon"; key: WeaponKey } | { type: "spell"; spell: GrimoireSpell };
/** Points as the Grimoire's pour system shows them: two
 *  decimal places at most, no long tails (Nigel, 2026-10-20). */
const fmtPts = (n: number) => String(Math.round((n ?? 0) * 100) / 100);

function reachedSet(state: SkillTreeState): Set<string> {
  const owned = new Set(state.unlocked);
  const adj = new Map<string, string[]>();
  for (const n of state.nodes) adj.set(n.id, []);
  for (const [a, b] of state.edges) { adj.get(a)?.push(b); adj.get(b)?.push(a); }
  const seen = new Set<string>(["heart"]);
  const queue = ["heart"];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const nb of adj.get(cur) ?? []) if (!seen.has(nb) && owned.has(nb)) { seen.add(nb); queue.push(nb); }
  }
  return seen;
}

/** Why a node cannot be taken right now — the client mirror
 *  of the server's law, for display; the server judges.
 *  THE LAW IS CONNECTION ONLY (Nigel's Reset, 2026-10-25):
 *  no Heart-first gate, no named predecessors — a star
 *  opens when a road of held stars reaches it from the
 *  center, and its cost is paid. Nothing else is asked. */
function lockReason(state: SkillTreeState, node: ZodiacNodeView, reached: Set<string>): string | null {
  const owned = new Set(state.unlocked);
  if (node.kind === "center") return "The Heart is not bought — it beats already.";
  if (owned.has(node.id)) return null;
  if (state.tree.left < node.cost) return `Costs ${node.cost} points — you hold ${state.tree.left}.`;
  const adj = state.edges.filter(([a, b]) => a === node.id || b === node.id).map(([a, b]) => (a === node.id ? b : a));
  if (!adj.some(nb => reached.has(nb))) return "No held road reaches it yet.";
  return null;
}

export default function Zodiac({ onClose, onChooseClass }: { onClose: () => void; onChooseClass?: () => void }) {
  const expQ = useQuery({ queryKey: ["tenderExp"], queryFn: () => api.getTenderExp() });
  const qc = useQueryClient();
  const treeQ = useQuery({ queryKey: ["skillTree"], queryFn: () => api.getSkillTree(), staleTime: 0 });
  const [selectedId, setSelectedId] = useState<string>("heart");
  const [msg, setMsg] = useState<string>("");
  const apply = (st: SkillTreeState) => qc.setQueryData(["skillTree"], st);
  const unlockM = useMutation({
    mutationFn: (key: string) => api.unlockSkill(key),
    onSuccess: (st) => { apply(st); setMsg(""); },
    onError: (e: any) => setMsg(e?.message ?? "The wheel refused."),
  });
  const releaseM = useMutation({
    mutationFn: (key: string) => api.releaseSkill(key),
    onSuccess: (st) => { apply(st); setMsg(""); },
    onError: (e: any) => setMsg(e?.message ?? "The wheel refused."),
  });
  // RESET SKILL POINTS (Nigel, 2026-10-22): one tap, no
  // confirmation — the act is undone by re-buying, and the
  // standing law keeps unasked gates out of core flows.
  const resetM = useMutation({
    mutationFn: () => api.resetSkillPoints(),
    onSuccess: (st) => { apply(st); setMsg("Every skill point is back in your purse — the wheel stands unwritten before you."); },
    onError: (e: any) => setMsg(e?.message ?? "The wheel refused."),
  });
  // THE INBOX (workshop→tender letters, ruled 2026-10-20):
  // the Message button in the character card opens it; the
  // unread count riding that button is a living readout.
  const inboxQ = useQuery({ queryKey: ["tenderMessages"], queryFn: () => api.getTenderMessages() });
  const markReadM = useMutation({
    mutationFn: (id: number) => api.markTenderMessageRead(id),
    onSuccess: (st) => qc.setQueryData(["tenderMessages"], st),
    onError: (e: any) => setCharErr(e?.message ?? "The letter refused to open."),
  });
  // ── THE CHARACTER MENU (Phase C): the Zodiac screen is the
  // character hub — profile card on the right with Profile |
  // Inventory | Grimoire tabs. Every pour/buy/wield refreshes
  // the tender record so the card never lies.
  const [tab, setTab] = useState<"profile" | "inventory" | "grimoire" | "party" | "messages">("profile");
  const [grimTab, setGrimTab] = useState<"weapons" | "spells" | "runes">("weapons");
  // THE SPELLBOOK (Nigel, 2026-10-24; REBUILT AS A BOOK,
  // 2026-10-25): the Grimoire's three sections stand as the
  // book's chapters; within a chapter, folio 0 is its index
  // spread and folios 1..N are its entries, one working to
  // a page, two pages to a spread — turned by the side
  // arrows and the numbered folio circles at the pages'
  // feet.
  const [grimPage, setGrimPage] = useState(0);
  const [charMsg, setCharMsg] = useState("");
  const [charErr, setCharErr] = useState("");
  const studioQ = useQuery({ queryKey: ["zodiacStudio"], queryFn: () => api.getStudio() });
  const grimoireQ = useQuery({ queryKey: ["grimoire"], queryFn: () => api.getGrimoire(), enabled: tab === "grimoire" });
  const refreshProgress = () => { void qc.invalidateQueries({ queryKey: ["tenderExp"] }); void qc.invalidateQueries({ queryKey: ["skillTree"] }); };
  const charOk = (m: string) => { setCharMsg(m); setCharErr(""); refreshProgress(); };
  const charFail = (e: any) => setCharErr(e?.message ?? "The record refused.");
  const wieldM = useMutation({
    mutationFn: (k: WeaponKey) => api.wieldWeapon({ weaponKey: k }),
    onSuccess: (r) => charOk(`${WEAPONS[r.weaponKey as WeaponKey]?.name ?? r.weaponKey} is in hand.`),
    onError: charFail,
  });
  const attuneM = useMutation({
    mutationFn: (a: { weaponKey: WeaponKey; element: ElementKey }) => api.attuneWeapon(a),
    onSuccess: (r) => charOk(`${WEAPONS[r.weaponKey as WeaponKey]?.name ?? r.weaponKey} attuned to ${r.element} at depth ${ROMAN[r.depth] ?? r.depth} — ${r.cost} pt${r.cost === 1 ? "" : "s"} poured.`),
    onError: charFail,
  });
  const buyNodeM = useMutation({
    mutationFn: (a: { weaponKey: WeaponKey; node: "manifest" | "signature" }) => api.buyWeaponNode(a),
    onSuccess: (r) => charOk(`${r.node === "manifest" ? "Manifest" : "Signature"} node taken for ${WEAPONS[r.weaponKey as WeaponKey]?.name ?? r.weaponKey} — ${r.cost} ${r.element} pts spent.`),
    onError: charFail,
  });
  // ATTUNE A PAGE (Nigel, 2026-10-20; the slots, 2026-10-21;
  // the ORBS, 2026-10-25): powering lives in the Grimoire —
  // a page's eight slots are filled here, one tap on a
  // page's element orb at a time at 4 points the slot, and
  // casts on both grounds carry the filled slots of the
  // cast's element. The book refreshes after every fill so
  // the standing never lies.
  const attunePageM = useMutation({
    mutationFn: (a: { spellKey: string; element: ElementKey }) => api.attuneGrimoirePage(a),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["grimoire"] });
      void qc.invalidateQueries({ queryKey: ["tenderExp"] });
      charOk(`${grimoireQ.data?.spells.find(s => s.key === r.spellKey)?.name ?? r.spellKey} — a ${r.element} slot stands filled (${r.spent} pts paid); the page now holds ${r.filled} of ${GRIMOIRE_PAGE_SLOTS} slots.`);
    },
    onError: charFail,
  });
  // SPELL POINTS + THE CONDENSING VIAL (Nigel, 2026-11-03):
  // the book's gold button counts the points banked and
  // unspent; the glass vial beside it drinks Shadow Matter
  // toward the next point's ladder price, a click at a time
  // (as much as the vial still needs or the stock holds,
  // whichever is less), and at the rung the point banks.
  // A page locked by the ledger shows its lock and its
  // unlock — one point — where its attunement orbs would
  // stand; an unlocked page, and the door's granted page,
  // carry the orbs as always. The design of the book is
  // otherwise untouched, as ruled.
  const spellPointsQ = useQuery({ queryKey: ["spellPoints"], queryFn: () => api.getSpellPoints(), enabled: tab === "grimoire" });
  const feedVialM = useMutation({
    mutationFn: () => api.feedSpellVial(),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["spellPoints"] });
      charOk(r.condensed
        ? `The vial brims, darkens, and breaks into light — spell point ${r.earned} is yours. ${r.available} now stand${r.available === 1 ? "s" : ""} ready.`
        : `The vial drinks ${fmtSm(r.fed)} Shadow Matter — ${fmtSm(r.vialFed)} of ${fmtSm(r.nextPrice)} toward point ${r.nextPoint}.`);
    },
    onError: charFail,
  });
  const unlockPageM = useMutation({
    mutationFn: (spellKey: string) => api.unlockGrimoireSpell({ spellKey }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["spellPoints"] });
      const nm = grimoireQ.data?.spells.find(s => s.key === r.spellKey)?.name ?? r.spellKey;
      charOk(r.already
        ? `${nm} already stands unlocked.`
        : `${nm} wakes — its page is yours to ready and cast. ${r.available} spell point${r.available === 1 ? "" : "s"} remain${r.available === 1 ? "s" : ""}.`);
    },
    onError: charFail,
  });
  /** Whether a page stands open to this Tender: the door's
   *  grant by its own record, or an unlock on the ledger.
   *  While the ledger's first reading is still on its way
   *  the face follows the book as it stood — the cast doors
   *  enforce the law regardless. */
  const pageUnlocked = (s: GrimoireSpell): boolean => {
    if (exp?.startingSpellKey && s.key === exp.startingSpellKey) return true;
    const sp = spellPointsQ.data;
    if (!sp) return true;
    return sp.unlocked.includes(s.key);
  };
  // ── THE PARTY (Nigel, 2026-10-20; built 2026-10-21): the
  // party stands in this tab. The arrangement here is the
  // plain working draft — spots in a row, the deck beneath —
  // standing until Nigel's own frame replaces it. Filling an
  // open spot draws from the full deck list the server
  // serves; returning a member benches it back to the deck.
  // The party is set from TWO surfaces of this hub — its own
  // tab and the Profile tab (Nigel, 2026-10-21) — over this
  // one query and the same doors; no divergent state.
  const partyQ = useQuery({ queryKey: ["party"], queryFn: () => api.getParty(), enabled: tab === "party" || tab === "profile" });
  const [filling, setFilling] = useState(false);
  const addPartyM = useMutation({
    mutationFn: (id: number) => api.addToParty({ awakenedId: id }),
    onSuccess: (v, id) => {
      qc.setQueryData(["party"], v);
      setFilling(false);
      // Mid-battle (build 2): the fill started a
      // reinforcements road instead of landing — say so,
      // in the words the player will watch for, price and
      // all: the road charged the Awokin's summon price,
      // and it comes back whole if the battle ends first.
      if (v.reinforcement) {
        charOk(`${v.reinforcement.name} is on its way to your party — ✦${v.reinforcement.cost} paid for the road. The road takes four minutes, and it lands only while the battle at the Table still stands; if the battle ends first, the ✦ comes back whole. And the price is paid twice over, by the road's balance: ✦${v.reinforcement.cost} to call it, and its summon price again to summon it when it arrives.`);
      } else {
        charOk(`${v.members.find(m => m.awakenedId === id)?.name ?? "The Awokin"} joins your party — it follows you now.`);
      }
    },
    onError: charFail,
  });
  const removePartyM = useMutation({
    mutationFn: (id: number) => api.removeFromParty({ awakenedId: id }),
    onSuccess: (v, id) => {
      qc.setQueryData(["party"], v);
      charOk(`${v.deck.find(d => d.awakenedId === id)?.name ?? "The Awokin"} returns to the deck.`);
    },
    onError: charFail,
  });
  const partyBusy = addPartyM.isPending || removePartyM.isPending;
  const charBusy = wieldM.isPending || attuneM.isPending || buyNodeM.isPending || attunePageM.isPending || feedVialM.isPending || unlockPageM.isPending;
  const exp = expQ.data;
  /** Which pool a node buy would draw on — the client mirror of
   *  the server's law (attuned element, else the richest pool);
   *  the server judges. */
  const payPoolFor = (w: { element: string | null; depth: number }) => {
    if (!exp) return { el: null as string | null, points: 0 };
    if (w.depth >= 1 && w.element) return { el: w.element, points: exp.pools[w.element] ?? 0 };
    let best: string | null = null; let bestPts = 0;
    for (const el of ELEMENTS) { const p = exp.pools[el] ?? 0; if (p > bestPts) { best = el; bestPts = p; } }
    return { el: best, points: bestPts };
  };
  const state = treeQ.data;
  const reached = useMemo(() => (state ? reachedSet(state) : new Set<string>()), [state]);
  const selected = state?.nodes.find(n => n.id === selectedId) ?? null;
  const godLabels = useMemo(() => {
    if (!state) return [];
    return Object.keys(SECTOR_LABEL).map(sector => {
      const fan = state.nodes.filter(n => n.sector === sector);
      if (!fan.length) return null;
      const cx = fan.reduce((s2, n) => s2 + n.x, 0) / fan.length;
      const cy = fan.reduce((s2, n) => s2 + n.y, 0) / fan.length;
      return { god: sector, cx, cy };
    }).filter(Boolean) as { god: string; cx: number; cy: number }[];
  }, [state]);
  const classArt = exp?.classKey ? TENDER_CLASSES[exp.classKey as TenderClassId] ?? null : null;
  const wieldedKey = (exp?.weaponKey as WeaponKey | null) ?? null;
  const tenderName = studioQ.data?.tender?.tenderName ?? "Nameless Tender";
  const arsenalOf = (key: string) => exp?.arsenal.find(w => w.key === key);
  /** THE ORBS (Nigel's annotated markup, 2026-10-25 13:24;
   *  the form corrected 2026-10-25 23:43: "small orbs that
   *  denote ther element by colo and thier power by a
   *  small glowing number... clickable to lvl the
   *  attunement"). Under EVERY working of the book stand
   *  five small orbs — one per element, the element denoted
   *  BY THE ORB'S COLOUR (the canonical palette; the
   *  element's own glyph sits inside in the glyphs' gold),
   *  its power a SMALL GLOWING NUMBER over the orb: the
   *  page's attunement depth in that element, read from the
   *  served ledger (pageAttunements). One tap on an orb
   *  attunes the page one standing step deeper in that
   *  element through the book's door (attuneGrimoirePage —
   *  4 points of that element's pool the slot, the page's
   *  eight slots its room, the gifts bending the laying as
   *  they always have). A tap the door cannot honour comes
   *  back IN THE DOOR'S WORDS — never silent, never
   *  partial — so the orbs are not greyed by pool or room:
   *  the door judges and the book says. (The big "Attune
   *  root — I · 1 pt" bars of the weapon pages are the
   *  WEAPONS' ladder, untouched; the bars he struck were
   *  this block's old fill panel, gone with the slots row.) */
  const pageAttunementBlock = (s: GrimoireSpell) => {
    if (!exp) return null;
    const standing = grimoireQ.data?.pageAttunements?.[s.key] ?? {};
    const total = ELEMENTS.reduce((n, el) => n + (standing[el] ?? 0), 0);
    return (
      <div className="page-attune">
        <div className="attune-orbs" role="group" aria-label={`${s.name} attunement orbs — tap an orb to attune the page in that element`}>
          {ELEMENTS.map(el => {
            const depth = standing[el] ?? 0;
            const c = EL_COLOR[el];
            return (
              <button key={el} type="button" className={`attune-orb${depth > 0 ? " lit" : ""}`} data-element={el}
                disabled={charBusy}
                onClick={() => attunePageM.mutate({ spellKey: s.key, element: el })}
                aria-label={`Attune ${s.name} in ${el} — depth ${depth}; one tap fills a ${el} slot for ${GRIMOIRE_SLOT_COST} points from your ${el} pool`}
                title={`${el} — depth ${depth} · tap to attune (fills a slot · ${GRIMOIRE_SLOT_COST} pts from your ${el} pool)`}
                style={{
                  borderColor: c,
                  background: `radial-gradient(circle at 35% 30%, ${c}73, rgba(14,16,24,0.94) 72%)`,
                  boxShadow: `0 0 ${depth > 0 ? 12 : 7}px ${c}${depth > 0 ? "aa" : "55"}, inset 0 0 8px ${c}55`,
                } as CSSProperties}>
                <ElementGlyph element={el as GlyphElement} width={30} height={12} />
                <span className="attune-orb-num" style={{ textShadow: `0 0 6px ${c}, 0 0 13px ${c}` }}>{depth}</span>
              </button>
            );
          })}
        </div>
        {total === 0 && <p className="book-mark-line">Unattuned — every cast of this page goes bare.</p>}
        {total >= GRIMOIRE_PAGE_SLOTS && <p className="book-mark-line">The page is full — its eight slots all stand filled.</p>}
      </div>
    );
  };
  /** The face a page wears: the working's own drawn rune,
   *  shown through the gold mask. A served glyph's bound art
   *  wins; else the bundled face the data of record assigns.
   *  The Twin Trees opens on the owed frame — its new face
   *  is Nigel's to draw, and glyph-05 (the Springleaf's) is
   *  never lent to it. Undrawn faces return null and the
   *  page carries the owed frame with the name-mark. */
  const pageFace = (s: GrimoireSpell): string | null => {
    if (s.key === "trees") return null;
    const glyph = grimoireQ.data?.glyphs.find(g => g.id === s.glyphId);
    if (glyph?.imageUrl) return glyph.imageUrl;
    return FACE_BY_KEY[s.key] ?? (glyph?.assetKey ? FACE_BY_KEY[glyph.assetKey] : undefined) ?? null;
  };
  /** The element pools as the book's foot-marks: clean
   *  numbers, no tails (Nigel's struck deluge, 2026-10-24). */
  const renderBookPools = () => !exp ? null : (
    <p className="book-pools"><span className="book-pools-label">Pools</span>{ELEMENTS.map(el => (
      <span key={el} className="book-pool">{EL_EMOJI[el]} {fmtPts(exp.pools[el] ?? 0)}</span>
    ))}</p>
  );
  /** A weapon's page: its face, its marks, its attunement
   *  ladder standing as nodes on the page, and Manifest and
   *  Signature as the page's own marks — every action the
   *  old card carried, on the same doors (wieldWeapon,
   *  attuneWeapon, buyWeaponNode), with the cost written on
   *  the action itself and every pool a clean number. */
  const renderWeaponPage = (key: WeaponKey) => {
    if (!exp) return null;
    const w = arsenalOf(key); if (!w) return null;
    const sig = SIGNATURES[key];
    const reach = w.element && w.depth >= 1 ? (ELEMENT_REACH[w.element] ?? BASE_REACH[key]) : BASE_REACH[key];
    const pay = payPoolFor(w);
    const nextCost = w.depth + 1;
    return (
      <section key={key} className="book-page">
        <div className="book-face">
          <img key={key} className="book-burn" src={weaponImg(key)} alt="" />
          {exp.weaponKey === key ? <span className="weapon-held">⚔ In hand</span> : <button type="button" className="zodiac-btn" disabled={charBusy || !exp.classKey} onClick={() => wieldM.mutate(key)}>Wield</button>}
        </div>
        <h5 className="book-name">{WEAPONS[key].name}</h5>
        <p className="book-marks">d{WEAPONS[key].die} · {WEAPONS[key].note} · Reach {reach} columns{w.element && w.depth >= 1 ? ` — ${w.element}` : ""} · Lv {w.level} · {w.xp} xp · damage +{w.level}</p>
        <p className="book-line">{WEAPONS[key].blurb}</p>
        <div className="attune-row book-nodes" aria-label={`${WEAPONS[key].name} attunement`}>
          <span>Attunement{w.element ? ` — ${EL_EMOJI[w.element] ?? ""} ${w.element}` : " — none"}:</span>
          {[1, 2, 3, 4].map(d => (
            <span key={d} className={`attune-node${w.depth >= d ? " lit" : ""}`} title={`Node ${ROMAN[d]}`}
              style={w.depth >= d && w.element ? { background: `var(--elem-${w.element})`, borderColor: `var(--elem-${w.element})`, color: "#14161f" } : undefined}>{ROMAN[d]}</span>
          ))}
        </div>
        {w.depth >= 4 ? <p className="zodiac-held">Attunement at its deepest — IV.</p> : w.element ? (
          <div className="weapon-actions">
            <button type="button" className="zodiac-btn take" disabled={charBusy || (exp.pools[w.element] ?? 0) < nextCost} onClick={() => attuneM.mutate({ weaponKey: key, element: w.element as ElementKey })}>Attune {w.element} — {ROMAN[w.depth + 1]} · {nextCost} pt{nextCost === 1 ? "" : "s"} (pool {fmtPts(exp.pools[w.element] ?? 0)})</button>
            <details className="weapon-switch"><summary>Start a different element over — restarts at I · 1 pt</summary>
              <div className="weapon-actions">{ELEMENTS.filter(el => el !== w.element).map(el => <button key={el} type="button" className="zodiac-btn" disabled={charBusy || (exp.pools[el] ?? 0) < 1} onClick={() => attuneM.mutate({ weaponKey: key, element: el })}>{EL_EMOJI[el]} {el} — 1 pt (pool {fmtPts(exp.pools[el] ?? 0)})</button>)}</div>
            </details>
          </div>
        ) : (
          <div className="weapon-actions">{ELEMENTS.map(el => <button key={el} type="button" className="zodiac-btn" disabled={charBusy || (exp.pools[el] ?? 0) < 1} onClick={() => attuneM.mutate({ weaponKey: key, element: el })}>{EL_EMOJI[el]} Attune {el} — I · 1 pt (pool {fmtPts(exp.pools[el] ?? 0)})</button>)}</div>
        )}
        <div className="weapon-nodes">
          <div className="weapon-node">
            <strong>Manifest</strong><span> — casts +1 copy</span>
            {w.manifest ? <p className="zodiac-held">✓ Held</p> : <><button type="button" className="zodiac-btn take" title="Manifest casts +1 copy" disabled={charBusy || !exp.classKey || pay.points < 3} onClick={() => buyNodeM.mutate({ weaponKey: key, node: "manifest" })}>Buy Manifest — 3 pts</button><p className="book-mark-line">{pay.el ? `Pays from your ${pay.el} pool (${fmtPts(pay.points)}).` : "No aspect pool holds points yet."}{pay.points < 3 ? " Needs 3." : ""}</p></>}
          </div>
          <div className="weapon-node">
            <strong>Signature · {sig.name}</strong><span> — {sig.desc}</span>
            {w.signature ? <p className="zodiac-held">✓ Held</p> : <><button type="button" className="zodiac-btn take" title={`${sig.name}: ${sig.desc}`} disabled={charBusy || !exp.classKey || pay.points < 3} onClick={() => buyNodeM.mutate({ weaponKey: key, node: "signature" })}>Buy {sig.name} — 3 pts</button><p className="book-mark-line">{pay.el ? `Pays from your ${pay.el} pool (${fmtPts(pay.points)}).` : "No aspect pool holds points yet."}{pay.points < 3 ? " Needs 3." : ""}</p></>}
          </div>
        </div>
      </section>
    );
  };
  /** A working's page: its rune burning in in neutral gold
   *  (or the owed frame), its name, its marks, its one line,
   *  and its attunement orbs — every page carries them
   *  (attuneGrimoirePage). */
  const renderSpellPage = (s: GrimoireSpell) => {
    const face = pageFace(s);
    return (
      <section key={s.key} className="book-page">
        <div className="book-frame">
          {face ? (
            <div key={s.key} className="book-rune book-burn" role="img" aria-label={`${s.name} — its drawn face`}
              style={{ WebkitMaskImage: `url(${face})`, maskImage: `url(${face})` }} />
          ) : (
            <div className="book-rune owed" role="img" aria-label={`${s.name} — its face is not yet drawn`}>
              <span>{s.name}</span>
            </div>
          )}
        </div>
        <h5 className="book-name">{s.name}</h5>
        <p className="book-marks">{s.kind} · Lv {s.numbers?.level ?? 1} · cost {s.cost}</p>
        {s.blurb ? <p className="book-line">{s.blurb}</p> : null}
        {exp?.startingSpellKey && s.key === exp.startingSpellKey ? (
          <>
            <p className="book-mark-line">Your door's grant — this page is yours from the start; no point was spent on it.</p>
            {pageAttunementBlock(s)}
          </>
        ) : pageUnlocked(s) ? pageAttunementBlock(s) : (
          <div className="page-unlock">
            <p className="book-mark-line">🔒 Locked — this page wakes for 1 spell point, and casts only once woken.</p>
            <button type="button" className="zodiac-btn take" disabled={charBusy || !spellPointsQ.data || spellPointsQ.data.available < 1}
              onClick={() => unlockPageM.mutate(s.key)}>
              Unlock this page — 1 spell point{spellPointsQ.data ? ` · ${spellPointsQ.data.available} ready` : ""}
            </button>
            {spellPointsQ.data && spellPointsQ.data.available < 1 && <p className="book-mark-line">No point stands ready — condense Shadow Matter in the vial above to earn one.</p>}
          </div>
        )}
      </section>
    );
  };
  /** The open chapter's entries, in the book's own order:
   *  the arsenal for Weapons; the served book filtered by
   *  kind for Spells (spell + binding) and Runes/Wards
   *  (ward + rune) — the same lists the card tabs carried. */
  const grimEntries: BookEntry[] = grimTab === "weapons"
    ? WEAPON_ORDER.filter(k => arsenalOf(k)).map((key): BookEntry => ({ type: "weapon", key }))
    : (grimoireQ.data?.spells ?? [])
        .filter(s => (grimTab === "spells" ? s.kind === "spell" || s.kind === "binding" : s.kind === "ward" || s.kind === "rune"))
        .map((spell): BookEntry => ({ type: "spell", spell }));
  const bookPage = Math.max(0, Math.min(grimPage, grimEntries.length));
  /** THE BOOK AS A BOOK (Nigel, 2026-10-24 23:46–23:50 —
   *  this build): the condemned card is struck; the
   *  Grimoire stands OPEN in its seat — a bound cover with
   *  brass corners and clasps, TWO FACING PAGES, one
   *  working to a page so a spread shows two workings, the
   *  chapter's name at each page's head, the index standing
   *  as its own spread with its entries half to a leaf,
   *  and the numbered folios riding as circles along each
   *  page's foot — the FORM of the example he set
   *  (~/workspace/spellbook-design/: the UO spell-pages
   *  and index references), wearing the ruled skin: dark
   *  pages, cream text, our own runes in neutral gold.
   *  THE FRAME (Nigel, 2026-10-25 23:13 + 23:19): the red
   *  border and the brass corners and clasps are STRUCK;
   *  in their place stands his own golden book frame
   *  (assets/grimoire-frame.png, lifted layer-faithfully
   *  from his Untitled_Artwork.psd) as the book's own
   *  edge, the pages sitting inside its open interior.
   *  grimPage stays the folio: 0 is the chapter's index
   *  spread; folios 1..N pair into spreads (1,2), (3,4)… */
  const grimChapter = grimTab === "weapons" ? "Weapons" : grimTab === "spells" ? "Spells" : "Runes/Wards";
  const spreadCount = Math.ceil(grimEntries.length / 2);
  const grimSpread = bookPage === 0 ? 0 : Math.ceil(bookPage / 2);
  const turnToFolio = (folio: number) => setGrimPage(Math.max(0, Math.min(folio, grimEntries.length)));
  const turnSpread = (dir: 1 | -1) => {
    const next = grimSpread + dir;
    if (next < 0 || next > spreadCount) return;
    turnToFolio(next === 0 ? 0 : next * 2 - 1);
  };
  const entryName = (e: BookEntry) => (e.type === "weapon" ? WEAPONS[e.key].name : e.spell.name);
  const entryKey = (e: BookEntry) => (e.type === "weapon" ? e.key : e.spell.key);
  /** One leaf's foot: its share of the chapter's numbered
   *  folios as circles — the left leaf carries the first
   *  half, the right the rest, and the Index circle stands
   *  at the head of the left leaf's foot, as the numbered
   *  circles stand along the example's page feet. */
  const leafFoot = (side: "left" | "right") => {
    const half = Math.ceil(grimEntries.length / 2);
    const folios = grimEntries.map((_, i) => i + 1).filter(f => (side === "left" ? f <= half : f > half));
    return (
      <div className="book-foot" role="navigation" aria-label={`${grimChapter} pages`}>
        {side === "left" && (
          <button type="button" className={`book-pip index${bookPage === 0 ? " here" : ""}`} onClick={() => turnToFolio(0)} aria-label="The chapter index">Index</button>
        )}
        {folios.map(f => (
          <button key={f} type="button" className={`book-pip${bookPage === f ? " here" : ""}`} onClick={() => turnToFolio(f)} aria-label={`Page ${f} — ${entryName(grimEntries[f - 1])}`}>{f}</button>
        ))}
      </div>
    );
  };
  /** A leaf of the open book: the chapter's name at its
   *  head, one working's page standing whole within, and
   *  the leaf's folios at its foot. A chapter whose count
   *  is odd leaves its last right leaf blank — a blank
   *  page, as a book keeps, never a borrowed face. */
  const renderLeaf = (side: "left" | "right", entry: BookEntry | undefined) => (
    <div className={`book-leaf ${side}`}>
      <p className="book-leaf-head">{grimChapter}</p>
      {entry ? (entry.type === "weapon" ? renderWeaponPage(entry.key) : renderSpellPage(entry.spell)) : <div className="book-blank" aria-hidden="true" />}
      {leafFoot(side)}
    </div>
  );
  /** The index spread: INDEX at the head of both leaves,
   *  the chapter's name beneath it, and the chapter's
   *  entries in the book's own order, half to a leaf —
   *  each name a door to its page, as in the example's
   *  index (~/workspace/spellbook-design/uo-ref-index-
   *  circles.png). */
  const renderIndexLeaf = (side: "left" | "right") => {
    const half = Math.ceil(grimEntries.length / 2);
    const rows = grimEntries.map((e, i) => ({ e, i })).filter(({ i }) => (side === "left" ? i < half : i >= half));
    return (
      <div className={`book-leaf ${side}`}>
        <p className="book-leaf-head">Index</p>
        <p className="book-index-chapter">{grimChapter}</p>
        <div className="book-index">
          {grimEntries.length === 0 && side === "left" && <p className="zodiac-note">No pages are written in this chapter yet.</p>}
          {rows.map(({ e, i }) => (
            <button key={entryKey(e)} type="button" className="book-index-row" onClick={() => turnToFolio(i + 1)}>
              <span className="book-index-num">{i + 1}</span>
              <span className="book-index-name">{entryName(e)}</span>
              <span className="book-index-marks">{e.type === "weapon" ? `d${WEAPONS[e.key].die} · ${WEAPONS[e.key].note}` : `${e.spell.kind} · Lv ${e.spell.numbers?.level ?? 1} · cost ${e.spell.cost}${pageUnlocked(e.spell) ? "" : " · locked"}`}</span>
            </button>
          ))}
        </div>
        {leafFoot(side)}
      </div>
    );
  };

  return (
    <div className="zodiac-overlay" role="dialog" aria-label="The Skill Zodiac">
      <div className="zodiac-head">
        <h2>🌳 The Skill Zodiac</h2>
        {state && (
          <div className="zodiac-pools">
            <span>🌳 Tree <strong>{state.tree.left}</strong>/{state.tree.total}</span>
            <span>Tender Lv {state.level} · +{state.pointsPerLevel} 🌳 per level</span>
            <button type="button" className="zodiac-btn" disabled={state.tree.spent === 0 || resetM.isPending} onClick={() => resetM.mutate()}>Reset Skill Points</button>
          </div>
        )}
        <button type="button" className="zodiac-close" onClick={onClose} aria-label="Close the Zodiac">✕</button>
      </div>
      {expQ.data && !expQ.data.classKey && (
        <p className="zodiac-note class-gate-note">✦ No class chosen yet — the Class Gate stands: your avatar shows nowhere and the Table will not seat you until you choose. {onChooseClass && <button type="button" className="quiet-link" onClick={onChooseClass}>Choose your class</button>}</p>
      )}
      {treeQ.isLoading && <p className="zodiac-note">The wheel is being hung…</p>}
      {treeQ.isError && <p className="zodiac-note">The wheel would not turn — try again in a moment.</p>}
      <div className="character-layout">
      {state && (
        <div className="zodiac-body">
          <svg className="zodiac-wheel" viewBox="0 0 720 720" role="img" aria-label="The skill wheel: roads from the Heart to the callings, clusters, rim, and the gods' constellations">
            {state.edges.map(([a, b], i) => {
              const na = state.nodes.find(n => n.id === a)!;
              const nb = state.nodes.find(n => n.id === b)!;
              const bothHeld = state.unlocked.includes(a) && state.unlocked.includes(b);
              return <line key={i} x1={na.x} y1={na.y} x2={nb.x} y2={nb.y}
                stroke={bothHeld ? "#f0d68c" : "#4a4f63"}
                strokeWidth={bothHeld ? 2 : 1} opacity={bothHeld ? 0.95 : 0.5} />;
            })}
            {godLabels.map(({ god, cx, cy }) => (
              <text key={god} x={cx} y={cy} textAnchor="middle" fontSize={13} fill={SECTOR_COLOR[god] ?? "#d8d8e8"} opacity={0.85} style={{ letterSpacing: "0.14em", textTransform: "uppercase" }}>{SECTOR_LABEL[god]}</text>
            ))}
            {state.nodes.map(n => {
              const owned = state.unlocked.includes(n.id);
              const reason = lockReason(state, n, reached);
              const r = n.kind === "center" ? 13 : n.kind === "keystone" || n.kind === "capstone" || n.kind === "crown" || n.kind === "summon" ? 9 : n.kind === "notable" ? 7 : 5.5;
              const col = SECTOR_COLOR[n.sector] ?? "#d8d8e8";
              return (
                <g key={n.id} onClick={() => setSelectedId(n.id)} style={{ cursor: "pointer" }}>
                  <circle cx={n.x} cy={n.y} r={r + 5} fill="transparent" />
                  <circle cx={n.x} cy={n.y} r={r}
                    fill={owned ? col : "#14161f"} stroke={selectedId === n.id ? "#ffffff" : col}
                    strokeWidth={selectedId === n.id ? 2.6 : owned ? 2 : 1.4}
                    opacity={owned || !reason || n.kind === "center" ? 1 : 0.55} />
                  {n.kind === "center" && <text x={n.x} y={n.y + 5} textAnchor="middle" fontSize={13} fill="#14161f">♥</text>}
                  {n.el && <text x={n.x} y={n.y - r - 3} textAnchor="middle" fontSize={9}>{EL_EMOJI[n.el] ?? ""}</text>}
                </g>
              );
            })}
          </svg>
          <aside className="zodiac-detail">
            {selected ? (
              <>
                <h3>{selected.name}</h3>
                <p className="zodiac-kind">{selected.kind === "center" ? "The Heart" : `${selected.kind} · ${selected.pathway ? `${selected.pathway} road` : selected.sector}${selected.god ? ` · ${selected.god}` : ""}${selected.el ? ` · ${selected.el}` : ""} · ${selected.cost} pt${selected.cost > 1 ? "s" : ""}`}</p>
                <p className="zodiac-effect">{selected.effect}</p>
                {selected.grant && selected.grant !== selected.effect && !selected.grant.startsWith("—") && <p className="zodiac-effect">{selected.grant}</p>}
                {selected.syn && <p className="zodiac-syn">{selected.syn}</p>}
                {state.unlocked.includes(selected.id) ? (
                  <>
                    <p className="zodiac-held">Held. Its light is yours.</p>
                    <button type="button" className="zodiac-btn" disabled={releaseM.isPending} onClick={() => releaseM.mutate(selected.id)}>Release the point</button>
                  </>
                ) : selected.kind === "center" ? (
                  <p className="zodiac-held">Every road begins here.</p>
                ) : (
                  <>
                    {lockReason(state, selected, reached)
                      ? <p className="zodiac-lock">{lockReason(state, selected, reached)}</p>
                      : <button type="button" className="zodiac-btn take" disabled={unlockM.isPending} onClick={() => unlockM.mutate(selected.id)}>Unlock — {selected.cost} pt{selected.cost > 1 ? "s" : ""}</button>}
                  </>
                )}
                {msg && <p className="zodiac-lock">{msg}</p>}
                <p className="zodiac-note small">Held skills are written in your ledger at once. Their workings wake system by system as each is seated — the wheel first, the world after.</p>
              </>
            ) : <p className="zodiac-note">Tap a star on the wheel.</p>}
          </aside>
        </div>
      )}
      <aside className="character-card" aria-label="Character menu">
        {!exp ? <p className="zodiac-note">Your record is gathering…</p> : (
          <>
            <div className="character-head">
              {classArt ? <img className="character-avatar" src={classArt.idle} alt="" /> : <div className="character-avatar character-avatar-none" role="img" aria-label="No class chosen yet" title="No class chosen yet — the choosing waits at Lv 3, through the ✦ door on your sheet">✦</div>}
              <div className="character-id">
                <h3>{tenderName}</h3>
                <p className="zodiac-kind">{classArt ? `${classArt.icon} The ${classArt.label}` : "No class chosen"} · Tender Lv {exp.level}</p>
                <p className="character-exp">{exp.totalExp} EXP · {exp.lifetimeWakes} lifetime wakes</p>
                {wieldedKey ? (
                  <p className="character-wield"><img src={weaponImg(wieldedKey)} alt="" /> Wielding <strong>{WEAPONS[wieldedKey].name}</strong> (d{WEAPONS[wieldedKey].die} · {WEAPONS[wieldedKey].note})</p>
                ) : <p className="character-wield">No weapon in hand yet.</p>}
              </div>
              <button type="button" className="zodiac-btn character-messages-btn" aria-pressed={tab === "messages"} onClick={() => setTab("messages")}>
                ✉ Messages{inboxQ.data && inboxQ.data.unread > 0 ? <> — <strong>{inboxQ.data.unread} unread</strong> ●</> : ""}
              </button>
            </div>
            <div className="character-tabs" role="tablist" aria-label="Character menu tabs">
              {(["profile", "inventory", "grimoire", "party"] as const).map(t => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} className={`character-tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>{t === "profile" ? "Profile" : t === "inventory" ? "Inventory" : t === "grimoire" ? "Grimoire" : "Party"}</button>
              ))}
            </div>
            {charMsg && <p className="character-msg" role="status">{charMsg}</p>}
            {charErr && <p className="zodiac-lock" role="alert">{charErr}</p>}

            {tab === "messages" && (
              <div className="character-pane">
                <h4>✉ Letters from the workshop</h4>
                {inboxQ.isLoading ? <p className="zodiac-note">The ledger is opening…</p> : !inboxQ.data || inboxQ.data.messages.length === 0 ? (
                  <p className="zodiac-note">No letters yet. When the workshop writes to you, its words will wait here.</p>
                ) : (
                  <ol className="tender-inbox">
                    {inboxQ.data.messages.map(m => (
                      <li key={m.id} className={m.readAt == null ? "unread" : undefined}>
                        <p className="tender-inbox-when">{new Date(m.sentAt).toLocaleString()}{m.readAt == null ? " · ● new" : ""}</p>
                        <p className="tender-inbox-body">{m.body}</p>
                        {m.readAt == null && (
                          <button type="button" className="zodiac-btn" disabled={markReadM.isPending} onClick={() => markReadM.mutate(m.id)}>Mark as read</button>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}

            {tab === "profile" && (
              <div className="character-pane">
                <h4>The choosing record</h4>
                <ul className="character-list">
                  <li>Class: <strong>{classArt ? `The ${classArt.label}` : "not chosen yet"}</strong></li>
                  <li>Free second-thoughts rite: <strong>{!exp.classKey ? "waits for the choosing" : exp.classRiteAvailable ? "still available" : "spent"}</strong></li>
                  <li>Reclass tokens held: <strong>{exp.reclassTokens}</strong></li>
                  <li>Lifetime wakes: <strong>{exp.lifetimeWakes}</strong></li>
                  <li>Heal: tier {exp.healTier} ({exp.healAmount} HP) · Max Tender HP {exp.maxTenderHp}</li>
                </ul>
                <h4>Arsenal at a glance</h4>
                <p className="zodiac-note small">Read-only here — powering and wielding live in the Grimoire tab.</p>
                <ul className="character-list">
                  {WEAPON_ORDER.map(key => { const w = arsenalOf(key); if (!w) return null; return (
                    <li key={key} className={exp.weaponKey === key ? "in-hand" : ""}>
                      <strong>{WEAPONS[key].name}</strong> — Lv {w.level} · {w.xp} xp · {w.element ? `${EL_EMOJI[w.element] ?? ""} ${w.element} depth ${ROMAN[w.depth] ?? w.depth}` : "unattuned"}
                      {" "}· Manifest {w.manifest ? "✓" : "·"} · Signature {w.signature ? "✓" : "·"}{exp.weaponKey === key ? " · ⚔ in hand" : ""}
                    </li>); })}
                </ul>
                {/* THE PARTY, SET FROM THE PROFILE TOO (Nigel,
                    2026-10-21): a second surface over the same
                    membership — the same query, the same doors
                    (getParty / addToParty / removeFromParty),
                    the same spots and deck as the Party tab.
                    No new mechanics, no second state. */}
                <h4>Your party</h4>
                <p className="zodiac-note small">The same party the Party tab keeps — set it from either surface; the membership is one ledger. The spots are reckoned: 3 to start, plus a spot for every party star you hold on the wheel — a star on a road's second arm counts two.</p>
                {partyQ.isLoading && <p className="zodiac-note small">Your party is gathering…</p>}
                {partyQ.data && (
                  <>
                    <p>{partyQ.data.size} of {partyQ.data.cap} spots filled · {partyQ.data.partyLevel ?? 0} party stars held</p>
                    {(partyQ.data.incoming ?? []).length > 0 && (
                      <p className="zodiac-note small">
                        {(partyQ.data.incoming ?? []).map(i => (
                          <span key={i.awakenedId}>🚶 {i.name} is on its way to your party — it joins when its road completes, while the battle at the Table still stands. The ✦{i.cost} paid for its road comes back whole if the battle ends first. Calling it cost its summon price; summoning it when it arrives costs its summon price again. </span>
                        ))}
                      </p>
                    )}
                    <div className="party-spots">
                      {Array.from({ length: partyQ.data.cap }, (_, i) => {
                        const m = partyQ.data!.members[i];
                        return m ? (
                          <div key={m.awakenedId} className="party-spot filled">
                            <img src={m.imageUrl} alt="" />
                            <strong>{m.name}</strong>
                            <span>Lv {m.level ?? "?"} · ⚔ {m.power} · 🛡 {m.toughness}</span>
                            <button type="button" className="zodiac-btn" disabled={partyBusy} onClick={() => removePartyM.mutate(m.awakenedId)}>Return to the deck</button>
                          </div>
                        ) : (
                          <button key={`open-${i}`} type="button" className="party-spot open" disabled={partyBusy} onClick={() => setFilling(true)}>
                            Open spot — tap to fill it from your deck
                          </button>
                        );
                      })}
                    </div>
                    {filling && (
                      <div className="party-deck">
                        <h4>Your deck — the whole roster</h4>
                        {partyQ.data.deck.length === 0 ? (
                          <p className="zodiac-note small">Every Awokin you hold already stands in the party.</p>
                        ) : (
                          <ul className="character-list">
                            {partyQ.data.deck.map(d => (
                              <li key={d.awakenedId} className="party-deck-row">
                                <img className="party-thumb" src={d.imageUrl} alt="" />
                                <span><strong>{d.name}</strong> — Lv {d.level ?? "?"} · ⚔ {d.power} · 🛡 {d.toughness}</span>
                                <button type="button" className="zodiac-btn" disabled={partyBusy || partyQ.data!.size >= partyQ.data!.cap} onClick={() => addPartyM.mutate(d.awakenedId)}>Add to the party</button>
                              </li>
                            ))}
                          </ul>
                        )}
                        <button type="button" className="quiet-link" onClick={() => setFilling(false)}>Not now</button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {tab === "inventory" && (
              <div className="character-pane">
                <h4>Aspect pools</h4>
                <ul className="character-list">
                  {ELEMENTS.map(el => <li key={el}>{EL_EMOJI[el]} {el}: <strong>{exp.pools[el] ?? 0}</strong> pts · attunement Lv {state?.attunementLevels[el] ?? 0}</li>)}
                </ul>
                <h4>Attunement standing</h4>
                <p>{ELEMENTS.map(el => `${el} ${state?.attunement[el] ?? exp.pools[el] ?? 0}`).join(" · ")}</p>
                <h4>Wake credits</h4>
                <p>{studioQ.data ? <><strong>{studioQ.data.credits.balance}</strong> wake{studioQ.data.credits.balance === 1 ? "" : "s"} remaining</> : "Gathering…"}</p>
                <h4>Arsenal summary</h4>
                <ul className="character-list">
                  {WEAPON_ORDER.map(key => { const w = arsenalOf(key); if (!w) return null; return (
                    <li key={key}>{WEAPONS[key].name}: Lv {w.level} · {w.element ? `${w.element} ${ROMAN[w.depth] ?? w.depth}` : "unattuned"} · M{w.manifest ? "✓" : "—"} S{w.signature ? "✓" : "—"}{exp.weaponKey === key ? " · in hand" : ""}</li>); })}
                </ul>
              </div>
            )}

            {tab === "party" && (
              <div className="character-pane">
                <h4>Your party</h4>
                <p className="zodiac-note small">The party stands here, in your Zodiac. Its members follow you — at the Table and on your land. An Awokin you give orders to, a march or a patrol, leaves the party; one standing on a field can be added back from that field. Any Awokin in your deck can be summoned, on your land or at the Table — the summon casts, it lands at your side following you, and following enrols it in the party. The party's width is the count of Awoken who may follow you at once, never a gate on who may be called. And while a battle stands at the Table, filling an open spot here does not land at once: the Awokin travels the reinforcements road — four minutes, at its summon price in ✦ (its ⚔ power, at least 1) — and joins only if the battle still stands when it arrives; if the battle ends first, the ✦ comes back whole. The price is paid twice over, and that is the road's balance, kept by ruling: the summon price to call the Awokin, and the summon price again to summon it onto the field when it arrives.</p>
                {partyQ.isLoading && <p className="zodiac-note">Your party is gathering…</p>}
                {partyQ.isError && <p className="zodiac-lock">The party would not gather — try again in a moment.</p>}
                {partyQ.data && (
                  <>
                    <p>{partyQ.data.size} of {partyQ.data.cap} spots filled.</p>
                    <p className="zodiac-note small">The spots are reckoned: 3 to start, plus a spot for every party star you hold — the Wide Heart in the Heart's ring grants one, and each party star on a road's second arm grants two, by the Deepening Rule. You hold {partyQ.data.partyLevel ?? 0} party stars → +{partyQ.data.musterBonus ?? 0} spots from them. Party stars are bought on the wheel like any others — they stand on the Heart's ring and on every road, one skill point apiece.</p>
                    {(partyQ.data.incoming ?? []).length > 0 && (
                      <p className="zodiac-note small">
                        {(partyQ.data.incoming ?? []).map(i => (
                          <span key={i.awakenedId}>🚶 {i.name} is on its way to your party — it joins when its road completes, while the battle at the Table still stands. The ✦{i.cost} paid for its road comes back whole if the battle ends first. Calling it cost its summon price; summoning it when it arrives costs its summon price again. </span>
                        ))}
                      </p>
                    )}
                    <div className="party-spots">
                      {Array.from({ length: partyQ.data.cap }, (_, i) => {
                        const m = partyQ.data!.members[i];
                        return m ? (
                          <div key={m.awakenedId} className="party-spot filled">
                            <img src={m.imageUrl} alt="" />
                            <strong>{m.name}</strong>
                            <span>Lv {m.level ?? "?"} · ⚔ {m.power} · 🛡 {m.toughness}</span>
                            <button type="button" className="zodiac-btn" disabled={partyBusy} onClick={() => removePartyM.mutate(m.awakenedId)}>Return to the deck</button>
                          </div>
                        ) : (
                          <button key={`open-${i}`} type="button" className="party-spot open" disabled={partyBusy} onClick={() => setFilling(true)}>
                            Open spot — tap to fill it from your deck
                          </button>
                        );
                      })}
                    </div>
                    {filling && (
                      <div className="party-deck">
                        <h4>Your deck — the whole roster</h4>
                        {partyQ.data.deck.length === 0 ? (
                          <p className="zodiac-note small">Every Awokin you hold already stands in the party.</p>
                        ) : (
                          <ul className="character-list">
                            {partyQ.data.deck.map(d => (
                              <li key={d.awakenedId} className="party-deck-row">
                                <img className="party-thumb" src={d.imageUrl} alt="" />
                                <span><strong>{d.name}</strong> — Lv {d.level ?? "?"} · ⚔ {d.power} · 🛡 {d.toughness}</span>
                                <button type="button" className="zodiac-btn" disabled={partyBusy || partyQ.data!.size >= partyQ.data!.cap} onClick={() => addPartyM.mutate(d.awakenedId)}>Add to the party</button>
                              </li>
                            ))}
                          </ul>
                        )}
                        <button type="button" className="quiet-link" onClick={() => setFilling(false)}>Not now</button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {tab === "grimoire" && (
              <div className="character-pane">
                <div className="character-tabs sub" role="tablist" aria-label="Grimoire chapters">
                  {(["weapons", "spells", "runes"] as const).map(t => (
                    <button key={t} type="button" role="tab" aria-selected={grimTab === t} className={`character-tab${grimTab === t ? " active" : ""}`} onClick={() => { setGrimTab(t); setGrimPage(0); }}>{t === "weapons" ? "Weapons" : t === "spells" ? "Spells" : "Runes/Wards"}</button>
                  ))}
                </div>

                {grimTab === "weapons" ? (
                  <p className="book-chapter-marks">Damage +1 per level · attunement I–IV — the next node costs depth + 1 pts · a new element restarts at I · Manifest &amp; Signature — 3 pts</p>
                ) : grimTab === "spells" ? (
                  <p className="book-chapter-marks">Casting — your school +2 · closed schools −3 · the Sage −3 on all · d20 + gift vs Lv + 10 · a failed cast still spends its energy</p>
                ) : (
                  <p className="book-chapter-marks">Ward &amp; Rune arts — {exp.wardRuneUnlocked ? `awake at Lv 3 · each page wakes for 1 spell point${spellPointsQ.data ? ` · you hold ${spellPointsQ.data.available}` : ""}` : `locked · opens at Tender Lv 3 · you are Lv ${exp.level}`}</p>
                )}
                {grimTab !== "weapons" && spellPointsQ.data && (
                  <div className="spell-point-bar">
                    <button type="button" className="spell-point-count" disabled={charBusy}
                      onClick={() => feedVialM.mutate()}
                      title="Your spell points — each one wakes a page of this book, for good. Tap to feed the vial beside it."
                      aria-label={`${spellPointsQ.data.available} spell points ready. Tap to feed the condensing vial.`}>
                      ✦ {spellPointsQ.data.available} spell point{spellPointsQ.data.available === 1 ? "" : "s"}
                    </button>
                    <button type="button" className="spell-vial" disabled={charBusy}
                      onClick={() => feedVialM.mutate()}
                      title={`The condensing vial — tap to feed it Shadow Matter from your stock (as much as it still needs, or as much as you hold). At ${fmtSm(spellPointsQ.data.nextPrice)} it condenses into spell point ${spellPointsQ.data.nextPoint}.`}
                      aria-label={`The condensing vial: ${fmtSm(spellPointsQ.data.vialFed)} of ${fmtSm(spellPointsQ.data.nextPrice)} Shadow Matter toward spell point ${spellPointsQ.data.nextPoint}. You hold ${fmtSm(spellPointsQ.data.shadowMatter)} Shadow Matter. Tap to feed it.`}>
                      <span className="spell-vial-glass" aria-hidden="true">
                        <span className="spell-vial-fill" style={{ height: `${spellPointsQ.data.nextPrice > 0 ? Math.min(100, (spellPointsQ.data.vialFed / spellPointsQ.data.nextPrice) * 100) : 0}%` }} />
                      </span>
                      <span className="spell-vial-words">
                        {fmtSm(spellPointsQ.data.vialFed)} / {fmtSm(spellPointsQ.data.nextPrice)} Shadow Matter → point {spellPointsQ.data.nextPoint}
                        <small>you hold {fmtSm(spellPointsQ.data.shadowMatter)} · tap the vial to feed it</small>
                      </span>
                    </button>
                  </div>
                )}
                {grimTab !== "weapons" && grimoireQ.isLoading && <p className="zodiac-note">The book is opening…</p>}
                {grimTab !== "weapons" && grimoireQ.isError && <p className="zodiac-lock">The book would not open — try again in a moment.</p>}
                <div className="book" role="group" aria-label={`The Grimoire — the ${grimChapter} chapter, standing open as a book`}>
                  <button type="button" className="book-arrow" disabled={grimSpread <= 0} onClick={() => turnSpread(-1)} aria-label="Turn back a page">‹</button>
                  <div className="book-cover">
                    <div className="book-spread">
                      {grimSpread === 0 ? (
                        <>{renderIndexLeaf("left")}{renderIndexLeaf("right")}</>
                      ) : (
                        <>{renderLeaf("left", grimEntries[grimSpread * 2 - 2])}{renderLeaf("right", grimEntries[grimSpread * 2 - 1])}</>
                      )}
                    </div>
                    <img className="book-golden-frame" src={grimoireFrameImg} alt="" aria-hidden="true" />
                  </div>
                  <button type="button" className="book-arrow" disabled={grimSpread >= spreadCount} onClick={() => turnSpread(1)} aria-label="Turn a page forward">›</button>
                </div>
                <p className="book-caption">{grimSpread === 0 ? `The ${grimChapter} index — ${grimEntries.length} page${grimEntries.length === 1 ? "" : "s"}` : `Pages ${grimSpread * 2 - 1}${grimEntries[grimSpread * 2 - 1] ? `–${grimSpread * 2}` : ""} of ${grimEntries.length} — the ${grimChapter}`}</p>
                {grimTab !== "weapons" && renderBookPools()}
                {grimTab === "weapons" && !exp.classKey && <p className="zodiac-lock">The arsenal opens with your class — choose a class first.</p>}
              </div>
            )}
          </>
        )}
      </aside>
      </div>
    </div>
  );
}
