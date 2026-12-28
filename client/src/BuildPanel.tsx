// THE BUILD MENU (Nigel, 2026-12-26 22:18, replacing the
// cluttered panel he photographed): one Build button opens a
// scroll menu of piece MODELS in four category tabs —
// Housing, Nature, Defences, Crafting (22:19). Select a piece
// and a ghost of it becomes the cursor in the 3D world:
// mouse wheel up/down a floor, wheel+Shift rotates, click
// places, right-click/Esc cancels. The ghost wears its
// structural colour — green high coverage, yellow medium,
// red low (placeable, no wall stands on red), grey truly
// unplaceable with one short reason line. Everything else
// lives at its own door: click a shrine to transmute, click
// a home to assign/tend it, click a tree to cut it, mail
// from the ✉ in the menu head (and the home sheet).
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type SnapBuildState } from "./api";
import { SKIN_PALETTES, pieceThumbnail, onTexLoad, STABILITY_HEX, rotCountFor } from "./snapBuild3d";
import { buildGhost, buildHands, pokeBuildGhost } from "./buildGhost";

type Tab = "Housing" | "Nature" | "Defences" | "Crafting";
const TABS: Tab[] = ["Housing", "Nature", "Defences", "Crafting"];
// One home per piece (Nigel to re-sort): walls are housing,
// the corner post is the one real defence piece this push —
// Defences is honestly thin, no placeholder pieces. Quarry
// is crafting/resource work; planting and cutting are nature.
const PIECES: { kind: string; label: string; tab: Tab; level: number }[] = [
  { kind: "foundation-square", label: "Stone foundation", tab: "Housing", level: 0 },
  { kind: "foundation-square-brick", label: "Brick foundation", tab: "Housing", level: 0 },
  { kind: "foundation-square-plank", label: "Plank foundation", tab: "Housing", level: 0 },
  // Both triangle foundation types (Nigel, 2026-12-28): the
  // right-isosceles half-square and the equilateral, each in
  // stone, brick and plank, labelled by what the player sees.
  { kind: "foundation-triangle", label: "Half-square triangle foundation — stone", tab: "Housing", level: 0 },
  { kind: "foundation-triangle-brick", label: "Half-square triangle foundation — brick", tab: "Housing", level: 0 },
  { kind: "foundation-triangle-plank", label: "Half-square triangle foundation — plank", tab: "Housing", level: 0 },
  { kind: "foundation-eq-triangle", label: "Equilateral triangle foundation — stone", tab: "Housing", level: 0 },
  { kind: "foundation-eq-triangle-brick", label: "Equilateral triangle foundation — brick", tab: "Housing", level: 0 },
  { kind: "foundation-eq-triangle-plank", label: "Equilateral triangle foundation — plank", tab: "Housing", level: 0 },
  // Round rooms from 6 triangles (Nigel, 2026-12-27): six of
  // these triangle cells around one hub make a round room.
  { kind: "wall-eq-triangle", label: "Equilateral wall (any edge)", tab: "Housing", level: 1 },
  { kind: "window-eq-triangle", label: "Equilateral window wall", tab: "Housing", level: 1 },
  { kind: "door-eq-triangle", label: "Equilateral door wall", tab: "Housing", level: 1 },
  { kind: "floor-eq-triangle", label: "Equilateral floor triangle", tab: "Housing", level: 1 },
  { kind: "roof-eq-triangle-shingle", label: "Equilateral shingle roof", tab: "Housing", level: 1 },
  { kind: "roof-eq-triangle-stone", label: "Equilateral stone roof", tab: "Housing", level: 1 },
  { kind: "foundation-drum-round", label: "Round drum foundation", tab: "Housing", level: 0 },
  { kind: "wall-triangle-round", label: "Round wall", tab: "Housing", level: 1 },
  { kind: "window-triangle-round", label: "Round window wall", tab: "Housing", level: 1 },
  { kind: "door-triangle-round", label: "Round door wall", tab: "Housing", level: 1 },
  { kind: "floor-triangle-round", label: "Round floor triangle", tab: "Housing", level: 1 },
  { kind: "steps", label: "Stone steps", tab: "Housing", level: 0 },
  { kind: "corbel", label: "Corbel timber", tab: "Housing", level: 1 },
  { kind: "wall", label: "Wall", tab: "Housing", level: 1 },
  { kind: "door", label: "Door wall", tab: "Housing", level: 1 },
  { kind: "window", label: "Window wall", tab: "Housing", level: 1 },
  { kind: "floor", label: "Floor / ceiling", tab: "Housing", level: 1 },
  { kind: "roof-shingle", label: "Shingle roof", tab: "Housing", level: 1 },
  { kind: "roof-stone", label: "Stone roof", tab: "Housing", level: 1 },
  { kind: "roof-triangle-shingle", label: "Triangle shingle roof", tab: "Housing", level: 1 },
  { kind: "roof-triangle-stone", label: "Triangle stone roof", tab: "Housing", level: 1 },
  { kind: "nest", label: "Nest", tab: "Housing", level: 1 },
  // Furniture & crafting tables: function follows contents.
  { kind: "hearth", label: "Hearth", tab: "Housing", level: 1 },
  { kind: "storage-chest", label: "Storage chest", tab: "Housing", level: 1 },
  { kind: "mailbox", label: "Mailbox", tab: "Housing", level: 1 },
  { kind: "roof-spire-shingle", label: "Shingle spire", tab: "Housing", level: 1 },
  // Gap pieces (Nigel, 2026-12-28): stairs, access, trim.
  { kind: "foundation-pillar", label: "Raised pillar foundation", tab: "Housing", level: 0 },
  { kind: "foundation-dock", label: "Dock / pier foundation", tab: "Housing", level: 0 },
  { kind: "stairs", label: "Stairs", tab: "Housing", level: 1 },
  { kind: "spiral-stairs", label: "Spiral stairs", tab: "Housing", level: 1 },
  { kind: "ramp", label: "Ramp", tab: "Housing", level: 1 },
  { kind: "ladder", label: "Ladder", tab: "Housing", level: 1 },
  { kind: "half-wall", label: "Half wall", tab: "Housing", level: 1 },
  { kind: "low-wall", label: "Low wall / railing", tab: "Housing", level: 1 },
  { kind: "beam-horizontal", label: "Beam — horizontal", tab: "Housing", level: 1 },
  { kind: "beam-vertical", label: "Beam — vertical post", tab: "Housing", level: 1 },
  { kind: "beam-diagonal", label: "Beam — diagonal brace", tab: "Housing", level: 1 },
  { kind: "gate", label: "Gate", tab: "Housing", level: 1 },
  { kind: "double-door", label: "Double door", tab: "Housing", level: 1 },
  { kind: "floor-hatch", label: "Floor hatch", tab: "Housing", level: 1 },
  { kind: "glass-floor", label: "Glass floor", tab: "Housing", level: 1 },
  { kind: "chimney", label: "Chimney", tab: "Housing", level: 1 },
  { kind: "balcony", label: "Balcony", tab: "Housing", level: 1 },
  { kind: "awning", label: "Awning", tab: "Housing", level: 1 },
  { kind: "arch-wall", label: "Arch wall (open)", tab: "Housing", level: 1 },
  { kind: "gable-end", label: "Gable end", tab: "Housing", level: 1 },
  { kind: "roof-ridge-cap", label: "Roof ridge cap", tab: "Housing", level: 1 },
  { kind: "roof-valley", label: "Roof valley", tab: "Housing", level: 1 },
  { kind: "roof-corner", label: "Roof corner cap", tab: "Housing", level: 1 },
  { kind: "dormer", label: "Dormer window", tab: "Housing", level: 1 },
  { kind: "flatten-highest", label: "Flatten to highest", tab: "Housing", level: 0 },
  { kind: "flatten-lowest", label: "Flatten to lowest", tab: "Housing", level: 0 },
  { kind: "plant-tree", label: "Plant tree", tab: "Nature", level: 0 },
  { kind: "cut-tree", label: "Cut grown tree", tab: "Nature", level: 0 },
  { kind: "root-tendril", label: "Root tendril", tab: "Nature", level: 0 },
  { kind: "corner-post", label: "Corner post", tab: "Defences", level: 1 },
  { kind: "corner-post-triangle-round", label: "Round corner post", tab: "Defences", level: 1 },
  { kind: "palisade-wall", label: "Palisade wall", tab: "Defences", level: 1 },
  { kind: "spike-wall", label: "Spike wall", tab: "Defences", level: 1 },
  { kind: "barricade", label: "Barricade", tab: "Defences", level: 1 },
  { kind: "crenellated-wall", label: "Crenellated wall", tab: "Defences", level: 1 },
  { kind: "portcullis", label: "Portcullis", tab: "Defences", level: 1 },
  { kind: "watchtower-platform", label: "Watchtower platform", tab: "Defences", level: 1 },
  { kind: "alchemy-shrine", label: "Alchemy shrine", tab: "Crafting", level: 0 },
  // Crafting, not Nature: the attunement shrine is a working
  // table for element work, like the forge; Nature is planting
  // and roots. Distinct from the alchemy shrine.
  { kind: "attunement-shrine", label: "Attunement shrine", tab: "Crafting", level: 1 },
  { kind: "awokin-forge", label: "Awokin forge", tab: "Crafting", level: 1 },
  { kind: "quarry-stone", label: "Quarry stone", tab: "Crafting", level: 0 },
  { kind: "mail-resources", label: "Mail resources", tab: "Crafting", level: 0 },
];
const TOOLS = ["plant-tree", "cut-tree", "quarry-stone", "flatten-highest", "flatten-lowest"];
const SKIN_LABELS: Record<string, string> = {
  "dark-gothic": "Dark Gothic", "mossy-rootbound": "Mossy Rootbound",
  "sunbaked-terracotta": "Sun-baked Terracotta", "pagoda-lacquer": "Pagoda Lacquer",
  "frost-pale": "Frost Pale", "ember-obsidian": "Ember Obsidian",
};
const btn: React.CSSProperties = {
  font: "inherit", fontSize: 13, padding: "7px 10px", borderRadius: 8, cursor: "pointer",
  border: "1px solid rgba(217,164,65,0.6)", background: "rgba(20,16,28,0.88)", color: "#f2e7cf",
};
const sel: React.CSSProperties = { ...btn, background: "rgba(217,164,65,0.35)", fontWeight: 700 };
type Sheet = { type: "shrine" | "home" | "tree" | "mail"; id: number } | null;

export default function BuildPanel({ tenderItems, onClose }: {
  tenderItems: { id: number; name: string }[]; onClose: () => void;
}) {
  const [state, setState] = useState<SnapBuildState | null>(null);
  const [tab, setTab] = useState<Tab>("Housing");
  const [skin, setSkin] = useState("dark-gothic");
  const [inHand, setInHand] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [awokinId, setAwokinId] = useState<number | null>(null);
  const [darkAmt, setDarkAmt] = useState(10);
  const [mailTo, setMailTo] = useState(""); const [mailWood, setMailWood] = useState(0); const [mailStone, setMailStone] = useState(0);
  const [, setHudTick] = useState(0);
  const stateRef = useRef<SnapBuildState | null>(null);
  stateRef.current = state;
  const quoteTimer = useRef<number>(0);

  const refresh = useCallback(async () => {
    try { setState(await api.getBuildState()); } catch { /* seat keeps standing */ }
  }, []);
  useEffect(() => { void refresh(); const t = setInterval(refresh, 4000); return () => clearInterval(t); }, [refresh]);
  // Thumbnails re-render textured when lazy map sets land.
  useEffect(() => onTexLoad(() => setHudTick((n) => n + 1)), []);
  useEffect(() => {
    buildGhost.menuOpen = true; pokeBuildGhost();
    return () => {
      buildGhost.menuOpen = false; buildGhost.active = false;
      buildHands.place = buildHands.cancel = buildHands.worldClick = buildHands.changed = null;
      pokeBuildGhost();
    };
  }, []);

  const act = async (fn: () => Promise<unknown>, done: string) => {
    try { const r = await fn() as { message?: string }; setNote(r?.message ?? done); await refresh(); }
    catch (e) { setNote((e as { message?: string })?.message ?? "That was refused."); }
  };

  /* ── the ghost: quote the cell under the cursor ── */
  const requote = useCallback(() => {
    window.clearTimeout(quoteTimer.current);
    quoteTimer.current = window.setTimeout(async () => {
      const g = buildGhost;
      if (!g.active) return;
      setHudTick((n) => n + 1);
      if (g.kind.startsWith("flatten-")) {
        const b = g.brush ?? { gx0: g.gx, gy0: g.gy, gx1: g.gx, gy1: g.gy };
        try {
          const q = await api.quoteFlatten({ ...b, mode: g.kind === "flatten-highest" ? "highest" : "lowest" });
          if (!buildGhost.active) return;
          g.datumEighths = q.datumEighths;
          g.costLine = q.ok ? `${q.columns} columns · ${q.workEighths} eighths${q.stoneNeeded ? ` · ${q.stoneNeeded}🪨 in` : ""}${q.stoneYield ? ` · ${q.stoneYield}🪨 out` : ""}` : "";
          if (!q.ok) { g.colour = "blocked"; g.reason = q.reason ?? "That ground cannot be flattened."; }
          else if (q.stoneNeeded > (stateRef.current?.purse.stone ?? 0)) {
            g.colour = "blocked";
            g.reason = `Wants ${q.stoneNeeded}🪨 carried in — you hold ${stateRef.current?.purse.stone ?? 0}.`;
          } else {
            g.colour = "green";
            g.reason = g.brush ? "Release to order the flattening." : "Drag over the ground to brush an area.";
          }
        } catch { /* keep last verdict */ }
        pokeBuildGhost(); setHudTick((n) => n + 1);
        return;
      }
      if (TOOLS.includes(g.kind)) {
        g.colour = "green"; g.reason = ""; g.costLine = "";
        if (g.kind === "cut-tree") {
          const tree = nearestTree(stateRef.current, g.gx, g.gy);
          if (!tree) { g.colour = "blocked"; g.reason = "No tree stands there."; }
          else if (!tree.mature) { g.colour = "blocked"; g.reason = "That tree still grows — only fully grown trees are cut."; }
        }
        setHudTick((n) => n + 1);
        return;
      }
      const buildingId = null; // server resolves the supporting building
      try {
        const q = await api.quoteSnapPiece({ kind: g.kind, gx: g.gx, gy: g.gy, level: g.level, rot: g.rot, buildingId });
        if (!buildGhost.active) return;
        g.datumEighths = q.datumEighths || g.datumEighths;
        g.costLine = `${q.wood ? `${q.wood}🪵 ` : ""}${q.stone ? `${q.stone}🪨` : ""}`.trim();
        if (!q.ok) { g.colour = "blocked"; g.reason = q.reason ?? "That cannot stand there."; }
        else if (q.shortfall.wood || q.shortfall.stone) {
          g.colour = "blocked";
          g.reason = `Short ${q.shortfall.wood}🪵 ${q.shortfall.stone}🪨.`;
        } else {
          g.colour = q.support?.colour ?? "green";
          g.reason = g.colour === "red" ? "Red — placeable, but no wall will stand on it."
            : g.colour === "yellow" ? "Yellow — bears walls, near its limit." : "";
        }
      } catch { /* keep last verdict */ }
      setHudTick((n) => n + 1);
    }, 90);
  }, []);

  const takeInHand = (kind: string, level: number) => {
    if (kind === "mail-resources") { setSheet({ type: "mail", id: 0 }); return; }
    buildGhost.active = true; buildGhost.kind = kind; buildGhost.skin = skin;
    buildGhost.level = level; buildGhost.rot = 0; buildGhost.manualRot = false;
    buildGhost.colour = "blocked"; buildGhost.reason = ""; buildGhost.costLine = "";
    buildGhost.brush = null; buildGhost.brushing = false;
    setInHand(kind); setSheet(null); setNote("");
    pokeBuildGhost(); requote();
  };
  const putDown = useCallback(() => {
    buildGhost.active = false; buildGhost.brush = null; buildGhost.brushing = false;
    setInHand(null); pokeBuildGhost();
  }, []);

  const place = useCallback(async () => {
    const g = buildGhost;
    if (!g.active) return;
    if (g.colour === "blocked") { setNote(g.reason || "That cannot stand there."); return; }
    try {
      if (g.kind.startsWith("flatten-")) {
        const b = g.brush ?? { gx0: g.gx, gy0: g.gy, gx1: g.gx, gy1: g.gy };
        await api.orderFlatten({ ...b, mode: g.kind === "flatten-highest" ? "highest" : "lowest" });
        setNote("Flattening ordered — your Awokin will work it level.");
        g.brush = null; await refresh(); requote(); return;
      }
      if (g.kind === "plant-tree") await api.plantForest({ i: g.gx * 3 + 1, j: g.gy * 3 + 1 });
      else if (g.kind === "quarry-stone") await api.quarryStone({ i: g.gx * 3 + 1, j: g.gy * 3 + 1 });
      else if (g.kind === "cut-tree") {
        const tree = nearestTree(stateRef.current, g.gx, g.gy);
        if (!tree) { setNote("No tree stands there."); return; }
        await api.cutForest({ treeId: tree.id });
      } else {
        const buildingId = null; // server resolves the supporting building
        await api.placeSnapPiece({ kind: g.kind, skin: g.skin, gx: g.gx, gy: g.gy, level: g.level, rot: g.rot, buildingId });
      }
      setNote("Ordered — your Awokin carry it in. Click again to place another, right-click to put it down.");
      await refresh(); requote();
    } catch (e) {
      setNote((e as { message?: string })?.message ?? "That was refused.");
      requote();
    }
  }, [refresh, requote]);

  useEffect(() => {
    buildHands.place = () => void place();
    buildHands.cancel = putDown;
    buildHands.changed = requote;
    buildHands.worldClick = (gx, gy) => {
      const st = stateRef.current; if (!st) return;
      const shrine = st.loosePieces.find((p) => p.kind === "alchemy-shrine" && p.state === "standing" && p.gx === gx && p.gy === gy);
      if (shrine) { setSheet({ type: "shrine", id: shrine.id }); return; }
      const tree = nearestTree(st, gx, gy);
      const bid = nearestBuildingId(st, gx, gy, 0);
      if (bid != null) { setSheet({ type: "home", id: bid }); return; }
      if (tree) setSheet({ type: "tree", id: tree.id });
    };
  }, [place, putDown, requote]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { if (buildGhost.active) putDown(); else onClose(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [putDown, onClose]);

  const unclaimedMail = state?.mail.filter((m) => !m.claimed_at) ?? [];
  const handPiece = PIECES.find((p) => p.kind === inHand);
  const sheetBuilding = sheet?.type === "home" ? state?.buildings.find((b) => b.id === sheet.id) : undefined;
  const sheetTree = sheet?.type === "tree" ? state?.trees.find((t) => t.id === sheet.id) : undefined;

  return (
    <>
      {!inHand && (
        <div className="build-menu" role="dialog" aria-label="Build menu" style={{
          position: "fixed", left: 10, top: 54, bottom: 10, width: "min(216px, 62vw)", zIndex: 300,
          display: "flex", flexDirection: "column", gap: 8,
          background: "rgba(14,11,22,0.96)", border: "1px solid rgba(217,164,65,0.7)",
          borderRadius: 14, padding: 10, color: "#f2e7cf", fontSize: 13,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 16 }}>Build</strong>
            <span style={{ display: "inline-flex", gap: 6 }}>
              <button style={btn} aria-label="Mail resources" title="Mail resources"
                onClick={() => setSheet({ type: "mail", id: 0 })}>
                ✉{unclaimedMail.length ? ` ${unclaimedMail.length}` : ""}
              </button>
              <button style={btn} onClick={onClose} aria-label="Close build menu">✕</button>
            </span>
          </div>
          {state && <div>🪵 {state.purse.wood} · 🪨 {state.purse.stone} · 🌑 {state.purse.darkMatter}</div>}
          <div role="tablist" aria-label="Build categories" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
            {TABS.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} style={tab === t ? sel : btn}
                onClick={() => setTab(t)}>{t}</button>
            ))}
          </div>
          <div className="build-menu-scroll" style={{
            overflowY: "auto", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7,
            paddingRight: 2, minHeight: 0,
          }}>
            {PIECES.filter((p) => p.tab === tab).map((p) => {
              const cost = state?.costs[p.kind];
              const thumb = pieceThumbnail(p.kind, skin);
              return (
                <button key={p.kind} className="build-piece-card" aria-label={p.label}
                  onClick={() => takeInHand(p.kind, p.level)}
                  style={{ ...btn, padding: 5, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                  {thumb
                    ? <img src={thumb} alt="" width={84} height={65} style={{ objectFit: "contain", pointerEvents: "none" }} />
                    : <span style={{ height: 65, display: "grid", placeItems: "center", fontSize: 26 }}>🏠</span>}
                  <span style={{ fontSize: 11, lineHeight: 1.15 }}>{p.label}</span>
                  {cost && (cost.wood || cost.stone)
                    ? <span style={{ fontSize: 11, opacity: 0.85 }}>{cost.wood ? `${cost.wood}🪵 ` : ""}{cost.stone ? `${cost.stone}🪨` : ""}</span>
                    : null}
                </button>
              );
            })}
          </div>
          <div>
            <div style={{ fontSize: 11, opacity: 0.85, marginBottom: 4 }}>Skin — {SKIN_LABELS[skin]}</div>
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
              {Object.keys(SKIN_LABELS).map((s) => (
                <button key={s} aria-label={SKIN_LABELS[s]} title={SKIN_LABELS[s]}
                  style={{ width: 26, height: 26, borderRadius: 7, cursor: "pointer", padding: 0,
                    border: skin === s ? "2px solid #ffd98a" : "1px solid rgba(217,164,65,0.5)",
                    background: `linear-gradient(135deg, ${SKIN_PALETTES[s].wall} 50%, ${SKIN_PALETTES[s].roof} 50%)` }}
                  onClick={() => { setSkin(s); buildGhost.skin = s; }} />
              ))}
            </div>
          </div>
          <div style={{ fontSize: 11, opacity: 0.8 }}>
            Pick a piece — ghost follows your cursor. Wheel: floor · wheel+Shift: turn · click: place.
            Click a shrine, home or tree for its own door.
          </div>
          {note && <div role="status" style={{ color: "#ffd98a", fontSize: 12 }}>{note}</div>}
        </div>
      )}

      {inHand && (
        <div className="build-ghost-hud" role="status" style={{
          position: "fixed", left: "50%", bottom: 14, transform: "translateX(-50%)", zIndex: 300,
          display: "flex", alignItems: "center", gap: 8, maxWidth: "94vw", flexWrap: "wrap", justifyContent: "center",
          background: "rgba(14,11,22,0.94)", border: `1px solid ${STABILITY_HEX[buildGhost.colour]}`,
          borderRadius: 999, padding: "7px 12px", color: "#f2e7cf", fontSize: 13,
        }}>
          {/* Colour-blind backup (AAA UI discipline): shape +
              word carry the verdict, not colour alone — green
              circle, yellow triangle, red square, blocked ring. */}
          <span aria-label={buildGhost.colour} style={{
            width: 13, height: 13, flex: "none", background: STABILITY_HEX[buildGhost.colour],
            borderRadius: buildGhost.colour === "green" || buildGhost.colour === "blocked" ? "50%" : 2,
            clipPath: buildGhost.colour === "yellow" ? "polygon(50% 0, 100% 100%, 0 100%)" : undefined,
            ...(buildGhost.colour === "blocked" ? { background: "transparent", border: `3px solid ${STABILITY_HEX.blocked}`, boxSizing: "border-box" as const } : {}),
          }} />
          <span style={{ fontWeight: 700, letterSpacing: 0.4 }}>
            {buildGhost.colour === "blocked" ? "BLOCKED" : buildGhost.colour.toUpperCase()}
          </span>
          <strong>{handPiece?.label}</strong>
          {buildGhost.costLine && <span>{buildGhost.costLine}</span>}
          <span style={{ opacity: 0.85 }}>floor {buildGhost.level}</span>
          {buildGhost.reason && <span style={{ color: "#ffd98a" }}>{buildGhost.reason}</span>}
          <button style={btn} aria-label="Floor down" onClick={() => { buildGhost.level = Math.max(1, buildGhost.level - 1); requote(); }}>▼</button>
          <button style={btn} aria-label="Floor up" onClick={() => { buildGhost.level = Math.min(6, buildGhost.level + 1); requote(); }}>▲</button>
          <button style={btn} aria-label="Rotate" onClick={() => { buildGhost.rot = (buildGhost.rot + 1) % rotCountFor(buildGhost.kind); buildGhost.manualRot = true; requote(); }}>⟳</button>
          <button style={sel} onClick={() => void place()}>Place</button>
          <button style={btn} onClick={putDown}>Menu</button>
        </div>
      )}
      {inHand && note && (
        <div role="status" style={{
          position: "fixed", left: "50%", bottom: 64, transform: "translateX(-50%)", zIndex: 300,
          background: "rgba(14,11,22,0.9)", borderRadius: 10, padding: "5px 12px",
          color: "#ffd98a", fontSize: 12, maxWidth: "92vw", textAlign: "center",
        }}>{note}</div>
      )}

      {sheet && !inHand && (
        <div className="build-sheet" role="dialog" style={{
          position: "fixed", left: 236, bottom: 10, width: "min(320px, 88vw)", maxHeight: "72vh", overflowY: "auto",
          zIndex: 301, background: "rgba(14,11,22,0.97)", border: "1px solid rgba(217,164,65,0.7)",
          borderRadius: 14, padding: 12, color: "#f2e7cf", fontSize: 13,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong>
              {sheet.type === "shrine" ? "Alchemy shrine"
                : sheet.type === "mail" ? "Mail resources"
                : sheet.type === "tree" ? "Tree"
                : sheetBuilding ? (sheetBuilding.name || `${sheetBuilding.kind} ${sheetBuilding.id}`) : "Building"}
            </strong>
            <button style={btn} onClick={() => setSheet(null)} aria-label="Close">✕</button>
          </div>
          {note && <p role="status" style={{ color: "#ffd98a" }}>{note}</p>}

          {sheet.type === "shrine" && (
            <>
              <p>Dark matter becomes wood or stone. You hold 🌑 {state?.purse.darkMatter ?? 0}.</p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <input style={{ ...btn, width: 76 }} type="number" value={darkAmt} min={10}
                  onChange={(e) => setDarkAmt(Number(e.target.value))} aria-label="Dark matter" />
                <button style={btn} onClick={() => act(() => api.transmuteDarkMatter({ shrineId: sheet.id, dark: darkAmt, output: "wood" }), "The shrine works dark matter into wood.")}>→ Wood</button>
                <button style={btn} onClick={() => act(() => api.transmuteDarkMatter({ shrineId: sheet.id, dark: darkAmt, output: "stone" }), "The shrine works dark matter into stone.")}>→ Stone</button>
              </div>
            </>
          )}

          {sheet.type === "tree" && sheetTree && (
            <>
              <p>{sheetTree.mature ? "Fully grown." : `Growing — ${Math.round(sheetTree.growth * 100)}%. Only fully grown trees are cut.`}</p>
              {sheetTree.mature && sheetTree.state !== "cutting" && (
                <button style={sel} onClick={() => act(() => api.cutForest({ treeId: sheetTree.id }), "Cutting ordered — wood comes in.")}>Cut for wood</button>
              )}
            </>
          )}

          {sheet.type === "mail" && (
            <>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <input style={{ ...btn, width: 126 }} placeholder="Tender name" value={mailTo} onChange={(e) => setMailTo(e.target.value)} />
                <input style={{ ...btn, width: 58 }} type="number" value={mailWood} min={0} onChange={(e) => setMailWood(Number(e.target.value))} aria-label="Wood to mail" />🪵
                <input style={{ ...btn, width: 58 }} type="number" value={mailStone} min={0} onChange={(e) => setMailStone(Number(e.target.value))} aria-label="Stone to mail" />🪨
                <button style={sel} onClick={() => act(() => api.sendResourceMail({ toName: mailTo, wood: mailWood, stone: mailStone }), "Mail sent.")}>Send</button>
              </div>
              {unclaimedMail.map((m) => (
                <p key={m.id}>✉️ {m.senderName ?? "A Tender"} sent {m.wood}🪵 {m.stone}🪨
                  <button style={{ ...btn, marginLeft: 8 }} onClick={() => act(() => api.claimResourceMail({ mailId: m.id }), "Claimed into your purse.")}>Claim</button>
                </p>
              ))}
              {!unclaimedMail.length && <p style={{ opacity: 0.8 }}>No mail waiting.</p>}
            </>
          )}

          {sheet.type === "home" && sheetBuilding && (
            <>
              <p style={{ margin: "6px 0" }}>
                {sheetBuilding.rooms} room{sheetBuilding.rooms === 1 ? "" : "s"} · level {sheetBuilding.level}
                {sheetBuilding.isHome ? ` · home for ${sheetBuilding.capacity}` : " · not a home yet (enclose, door, roof)"}
                {sheetBuilding.isChief ? " · ★ Hall of Champions" : ""}
                <br />Residents: {sheetBuilding.residents.map((r) => r.name).join(", ") || "none"}
                <br />Store: {sheetBuilding.storeWood}🪵 {sheetBuilding.storeStone}🪨
              </p>
              {/* Function follows furniture: what stands inside
                  is what this house does. Shape + word, never
                  colour alone. */}
              <div aria-label="House functions" style={{ display: "flex", flexDirection: "column", gap: 2, margin: "6px 0" }}>
                {sheetBuilding.functions.map((f) => (
                  <span key={f.key} style={{ opacity: f.present ? 1 : 0.55 }}>
                    {f.present ? "✓" : "○"} {f.label}{f.count > 1 ? ` ×${f.count}` : ""} — {f.present ? f.grants : "not inside"}
                  </span>
                ))}
              </div>
              {sheetBuilding.isChief && !sheetBuilding.hallBenefitsActive && (
                <p role="status" style={{ color: "#ffd98a", margin: "6px 0" }}>
                  ★ Hall benefits pause — this house still needs {sheetBuilding.hallMissing.join(", ")}.
                  Nothing decays; restore it and the benefits resume.
                </p>
              )}
              {!sheetBuilding.isChief && (
                <div aria-label="Hall of Champions checklist" style={{ display: "flex", flexDirection: "column", gap: 2, margin: "6px 0" }}>
                  <strong>Hall of Champions</strong>
                  {sheetBuilding.hallChecklist.map((c) => (
                    <span key={c.key} style={{ opacity: c.ok ? 1 : 0.75 }}>
                      {c.ok ? "✓" : "✗"} {c.label} — {c.detail}
                    </span>
                  ))}
                </div>
              )}
              <div style={{ margin: "8px 0" }}>
                {sheetBuilding.isChief
                  ? <button style={btn} onClick={() => act(() => api.unmarkHallOfChampions({ buildingId: sheetBuilding.id }), "The mark is lifted.")}>Unmark Hall of Champions</button>
                  : <button style={{ ...sel, width: "100%", padding: "9px 10px", fontWeight: 700 }}
                      onClick={() => act(() => api.markHallOfChampions({ buildingId: sheetBuilding.id }), "Marked Hall of Champions.")}>
                      ★ Mark as Hall of Champions</button>}
              </div>
              <select style={{ ...btn, width: "100%" }} value={awokinId ?? ""}
                onChange={(e) => setAwokinId(e.target.value ? Number(e.target.value) : null)} aria-label="Awokin">
                <option value="">Choose an Awokin…</option>
                {tenderItems.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                <button style={btn} disabled={!awokinId} onClick={() => act(() => api.assignHomeResident({ buildingId: sheetBuilding.id, awakenedId: awokinId! }), "Assigned home.")}>Assign home</button>
                <button style={btn} onClick={() => act(() => api.assignPartyToHome({ buildingId: sheetBuilding.id }), "Party assigned home.")}>Assign party</button>
                <button style={btn} disabled={!awokinId} onClick={() => act(() => api.setHomePermission({ buildingId: sheetBuilding.id, awakenedId: awokinId!, allow: true }), "Door permission granted.")}>Permit doors</button>
                <button style={btn} onClick={() => act(() => api.payHomeUpkeep({ buildingId: sheetBuilding.id }), "Upkeep tended.")}>
                  Upkeep {sheetBuilding.upkeepCost.wood}🪵 {sheetBuilding.upkeepCost.stone}🪨</button>
                <button style={btn} onClick={() => act(() => api.homeStoreMove({ buildingId: sheetBuilding.id, wood: 5, stone: 5, deposit: true }), "Stored at home.")}>Store 5🪵 5🪨</button>
                <button style={btn} onClick={() => act(() => api.homeStoreMove({ buildingId: sheetBuilding.id, wood: 5, stone: 5, deposit: false }), "Taken from the store.")}>Take 5🪵 5🪨</button>
                <button style={btn} disabled={!awokinId} onClick={() => act(() => api.restAtHome({ awakenedId: awokinId! }), "Rested at home.")}>Rest</button>
                <button style={btn} disabled={!awokinId} onClick={() => act(() => api.spendRestedCharge({ awakenedId: awokinId! }), "Rested charge spent.")}>Spend rested</button>
                <button style={btn} onClick={() => setSheet({ type: "mail", id: 0 })}>✉ Mail</button>
                {sheetBuilding.functions.find((f) => f.key === "forge")?.present && (
                  <button style={btn} onClick={() => act(() => api.forgeMatter({ buildingId: sheetBuilding.id }), "The forge works wood and stone back into dark matter.")}>Forge 8🪵 8🪨 → 🌑</button>
                )}
                {sheetBuilding.functions.find((f) => f.key === "attune")?.present && (
                  <button style={btn} onClick={() => act(() => api.attuneAtShrine({ buildingId: sheetBuilding.id, element: "root" }), "The shrine attunes dark matter to root.")}>Attune 🌑 → root</button>
                )}
              </div>
              {sheetBuilding.functions.find((f) => f.key === "smoke")?.present
                && !sheetBuilding.functions.find((f) => f.key === "rest")?.present && (
                <p role="status" style={{ color: "#ffd98a", margin: "6px 0" }}>
                  The chimney stands cold — no hearth inside to draw smoke from.
                </p>
              )}
              {sheetBuilding.pieces.filter((p) => ["door", "gate", "double-door", "portcullis", "floor-hatch"].includes(p.kind) && p.state === "standing").map((d) => {
                const label = d.kind === "floor-hatch" ? "hatch" : d.kind === "portcullis" ? "portcullis"
                  : d.kind === "gate" ? "gate" : d.kind === "double-door" ? "double door" : "door";
                return (
                <div key={d.id} style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                  {["door", "gate", "double-door"].includes(d.kind) && <>
                    <button style={btn} disabled={!awokinId} onClick={() => act(() => api.useHomeDoor({ pieceId: d.id, awakenedId: awokinId, act: "enter" }), "They go in, shutting it behind them.")}>Enter</button>
                    <button style={btn} disabled={!awokinId} onClick={() => act(() => api.useHomeDoor({ pieceId: d.id, awakenedId: awokinId, act: "exit" }), "They come out.")}>Exit</button>
                  </>}
                  <button style={btn} onClick={() => act(() => api.useHomeDoor({ pieceId: d.id, act: d.doorOpen ? "shut" : "open" }), d.doorOpen ? `The ${label} shuts.` : `The ${label} opens.`)}>{d.doorOpen ? `Shut ${label}` : `Open ${label}`}</button>
                </div>
                );
              })}
            </>
          )}
        </div>
      )}
    </>
  );
}

/** The building a piece at this cell belongs to: nearest
 *  foundation base (distance in tiles, diagonal = 1). With
 *  maxDist set, only a building actually standing there. */
function nearestBuildingId(state: SnapBuildState | null, gx: number, gy: number, maxDist = Infinity): number | null {
  if (!state) return null;
  let best: number | null = null, bestD = Infinity;
  for (const b of state.buildings) {
    for (const p of b.pieces) {
      if (!p.kind.startsWith("foundation")) continue;
      const d = Math.max(Math.abs(p.gx - gx), Math.abs(p.gy - gy));
      if (d < bestD) { bestD = d; best = b.id; }
    }
    if (maxDist === 0 && b.pieces.some((p) => p.gx === gx && p.gy === gy)) return b.id;
  }
  return bestD <= maxDist ? best : null;
}
function nearestTree(state: SnapBuildState | null, gx: number, gy: number) {
  if (!state) return null;
  let best: SnapBuildState["trees"][number] | null = null, bestD = Infinity;
  for (const t of state.trees) {
    const tx = Math.floor((t.i + t.j / 2) / 3), ty = Math.floor((Math.sqrt(3) / 2 * t.j) / 3);
    const d = Math.max(Math.abs(tx - gx), Math.abs(ty - gy));
    if (d < bestD) { bestD = d; best = t; }
  }
  return bestD <= 1 ? best : null;
}
