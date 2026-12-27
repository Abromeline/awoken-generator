// THE BUILD SYSTEM panel (Nigel, 2026-12-26) — first push.
// Palette of snap pieces in six skins, ghost quote priced in
// wood/stone with shortfall and claimed count before placing,
// alchemy shrine transmutation, plant/cut forests, quarry,
// resource mail, homes with assignment/doors/rest/upkeep/store.
// Touch-first: big tap targets, no hover-only step.
import { useCallback, useEffect, useState } from "react";
import { api, type SnapBuildState, type SnapQuote } from "./api";
import { SKIN_PALETTES } from "./snapBuild3d";

const PIECES: { kind: string; label: string; level: number }[] = [
  { kind: "foundation-square", label: "Square foundation", level: 0 },
  { kind: "foundation-triangle", label: "Triangle foundation", level: 0 },
  { kind: "wall", label: "Wall", level: 1 },
  { kind: "door", label: "Door wall", level: 1 },
  { kind: "window", label: "Window wall", level: 1 },
  { kind: "corner-post", label: "Corner post", level: 1 },
  { kind: "floor", label: "Floor", level: 1 },
  { kind: "roof-shingle", label: "Shingle roof", level: 1 },
  { kind: "roof-stone", label: "Stone roof", level: 1 },
  { kind: "roof-triangle-shingle", label: "Triangle shingle roof", level: 1 },
  { kind: "roof-triangle-stone", label: "Triangle stone roof", level: 1 },
  { kind: "alchemy-shrine", label: "Alchemy shrine", level: 0 },
  { kind: "nest", label: "Nest", level: 1 },
];
const SKIN_LABELS: Record<string, string> = {
  "dark-gothic": "Dark Gothic", "mossy-rootbound": "Mossy Rootbound",
  "sunbaked-terracotta": "Sun-baked Terracotta", "pagoda-lacquer": "Pagoda Lacquer",
  "frost-pale": "Frost Pale", "ember-obsidian": "Ember Obsidian",
};
const btn: React.CSSProperties = {
  font: "inherit", fontSize: 13, padding: "7px 10px", borderRadius: 8, cursor: "pointer",
  border: "1px solid rgba(217,164,65,0.6)", background: "rgba(20,16,28,0.85)", color: "#f2e7cf",
};
const sel: React.CSSProperties = { ...btn, background: "rgba(217,164,65,0.35)", fontWeight: 700 };

export default function BuildPanel({ tenderItems, onClose }: {
  tenderItems: { id: number; name: string }[]; onClose: () => void;
}) {
  const [state, setState] = useState<SnapBuildState | null>(null);
  const [note, setNote] = useState("");
  const [kind, setKind] = useState("foundation-square");
  const [skin, setSkin] = useState("dark-gothic");
  const [gx, setGx] = useState(0); const [gy, setGy] = useState(0);
  const [rot, setRot] = useState(0); const [level, setLevel] = useState(0);
  const [buildingId, setBuildingId] = useState<number | null>(null);
  const [quote, setQuote] = useState<SnapQuote | null>(null);
  const [awokinId, setAwokinId] = useState<number | null>(null);
  const [mailTo, setMailTo] = useState(""); const [mailWood, setMailWood] = useState(0); const [mailStone, setMailStone] = useState(0);
  const [darkAmt, setDarkAmt] = useState(10);

  const refresh = useCallback(async () => {
    try { setState(await api.getBuildState()); } catch { /* seat keeps standing */ }
  }, []);
  useEffect(() => { void refresh(); const t = setInterval(refresh, 4000); return () => clearInterval(t); }, [refresh]);
  useEffect(() => {
    let live = true;
    api.quoteSnapPiece({ kind, gx, gy, level, rot, buildingId })
      .then((q) => { if (live) setQuote(q); }).catch(() => { if (live) setQuote(null); });
    return () => { live = false; };
  }, [kind, gx, gy, level, rot, buildingId, state?.purse.wood, state?.purse.stone]);

  const act = async (fn: () => Promise<unknown>, done: string) => {
    try { await fn(); setNote(done); await refresh(); }
    catch (e) { setNote((e as { message?: string })?.message ?? "That was refused."); }
  };
  const piece = PIECES.find((p) => p.kind === kind)!;
  const shrines = state?.loosePieces.filter((p) => p.kind === "alchemy-shrine" && p.state === "standing") ?? [];

  return (
    <div className="build-panel" role="dialog" aria-label="Build" style={{
      position: "fixed", right: 10, top: 54, bottom: 10, width: "min(400px, 94vw)", zIndex: 300,
      overflowY: "auto", background: "rgba(14,11,22,0.96)", border: "1px solid rgba(217,164,65,0.7)",
      borderRadius: 14, padding: 14, color: "#f2e7cf", fontSize: 14,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ fontSize: 17 }}>Build</strong>
        <button style={btn} onClick={onClose} aria-label="Close build panel">✕</button>
      </div>
      {state && <p style={{ margin: "8px 0" }}>🪵 {state.purse.wood} wood · 🪨 {state.purse.stone} stone · 🌑 {state.purse.darkMatter} dark matter</p>}
      {note && <p role="status" style={{ color: "#ffd98a" }}>{note}</p>}

      <h4>Skin</h4>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {Object.keys(SKIN_LABELS).map((s) => (
          <button key={s} style={skin === s ? sel : btn} onClick={() => setSkin(s)}>
            <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: 3, marginRight: 5,
              background: `linear-gradient(135deg, ${SKIN_PALETTES[s].wall} 50%, ${SKIN_PALETTES[s].roof} 50%)` }} />
            {SKIN_LABELS[s]}
          </button>
        ))}
      </div>

      <h4>Piece</h4>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {PIECES.map((p) => (
          <button key={p.kind} style={kind === p.kind ? sel : btn}
            onClick={() => { setKind(p.kind); setLevel(p.level); }}>
            {p.label}{state ? ` · ${state.costs[p.kind]?.wood ?? 0}🪵 ${state.costs[p.kind]?.stone ?? 0}🪨` : ""}
          </button>
        ))}
      </div>

      <h4>Where — cell {gx},{gy} · facing {["north", "east", "south", "west"][rot]} · level {level}</h4>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 3, maxWidth: 280 }}>
        {[3, 2, 1, 0, -1, -2, -3].map((dy) => [-3, -2, -1, 0, 1, 2, 3].map((dx) => {
          const cx = (buildingId && state ? (state.buildings.find((b) => b.id === buildingId)?.pieces[0]?.gx ?? 0) : 0) + dx;
          const cy = (buildingId && state ? (state.buildings.find((b) => b.id === buildingId)?.pieces[0]?.gy ?? 0) : 0) + dy;
          const occupied = state?.buildings.some((b) => b.pieces.some((p) => p.gx === cx && p.gy === cy));
          return (
            <button key={`${dx},${dy}`} aria-label={`cell ${cx},${cy}`}
              style={{ ...btn, padding: "8px 0", ...(gx === cx && gy === cy ? sel : {}), opacity: occupied ? 0.95 : 0.65 }}
              onClick={() => { setGx(cx); setGy(cy); }}>{occupied ? "▦" : "·"}</button>
          );
        }))}
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
        <button style={btn} onClick={() => setRot((rot + 1) % 4)}>Turn</button>
        <button style={btn} onClick={() => setLevel(Math.max(0, level - 1))}>Level −</button>
        <button style={btn} onClick={() => setLevel(Math.min(6, level + 1))}>Level +</button>
        <select style={btn} value={buildingId ?? ""} onChange={(e) => setBuildingId(e.target.value ? Number(e.target.value) : null)} aria-label="Building">
          <option value="">New building / shrine</option>
          {state?.buildings.map((b) => <option key={b.id} value={b.id}>{b.name || `${b.kind} ${b.id}`} ({b.cells} cells)</option>)}
        </select>
      </div>
      {quote && (
        <p role="status">
          {quote.ok
            ? <>Ghost: {quote.wood}🪵 {quote.stone}🪨{quote.fillEighths ? ` (levelling fill ${quote.fillEighths}/8)` : ""}
              {quote.support?.ok ? ` · supported${quote.support.distanceTiles ? `, ${quote.support.distanceTiles} tile${quote.support.distanceTiles === 1 ? "" : "s"} out from the foundation` : ""}${quote.support.via ? ` (${quote.support.via})` : ""}` : ""}
              {quote.territories.map((t) => ` · territory ${t.q},${t.r} ${t.claimed}/289`).join("")}
              {(quote.shortfall.wood || quote.shortfall.stone) ? ` · short ${quote.shortfall.wood}🪵 ${quote.shortfall.stone}🪨` : ""}</>
            : quote.reason}
        </p>
      )}
      <button style={{ ...sel, width: "100%", padding: 12 }} disabled={!quote?.ok}
        onClick={() => act(async () => {
          const r = await api.placeSnapPiece({ kind, skin, gx, gy, level, rot, buildingId });
          if (r.buildingId) setBuildingId(r.buildingId);
        }, `${piece.label} ordered — your Awokin carry the wood and stone in.`)}>
        Place {piece.label}
      </button>

      <h4>Alchemy shrine</h4>
      {shrines.length === 0 ? <p>No shrine stands yet — place an alchemy shrine on claimed ground.</p> : (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <input style={{ ...btn, width: 80 }} type="number" value={darkAmt} min={10}
            onChange={(e) => setDarkAmt(Number(e.target.value))} aria-label="Dark matter" />
          <button style={btn} onClick={() => act(() => api.transmuteDarkMatter({ shrineId: shrines[0].id, dark: darkAmt, output: "wood" }), "The shrine works dark matter into wood.")}>→ Wood</button>
          <button style={btn} onClick={() => act(() => api.transmuteDarkMatter({ shrineId: shrines[0].id, dark: darkAmt, output: "stone" }), "The shrine works dark matter into stone.")}>→ Stone</button>
        </div>
      )}

      <h4>Forest &amp; stone</h4>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button style={btn} onClick={() => act(() => api.plantForest({ i: gx * 6 + 3, j: gy * 6 }), "A tree is planted — it grows over time.")}>Plant tree at cell</button>
        <button style={btn} onClick={() => act(() => api.quarryStone({ i: gx * 6 + 3, j: gy * 6 }), "Quarrying ordered.")}>Quarry stone at cell</button>
      </div>
      {state?.trees.map((t) => (
        <p key={t.id}>🌲 Tree {t.id} — {t.mature ? "fully grown" : `growing ${Math.round(t.growth * 100)}%`}
          {t.mature && t.state !== "cutting" && <button style={{ ...btn, marginLeft: 8 }}
            onClick={() => act(() => api.cutForest({ treeId: t.id }), "Cutting ordered — wood comes in.")}>Cut for wood</button>}
        </p>
      ))}

      <h4>Mail resources</h4>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <input style={{ ...btn, width: 130 }} placeholder="Tender name" value={mailTo} onChange={(e) => setMailTo(e.target.value)} />
        <input style={{ ...btn, width: 64 }} type="number" value={mailWood} min={0} onChange={(e) => setMailWood(Number(e.target.value))} aria-label="Wood to mail" />🪵
        <input style={{ ...btn, width: 64 }} type="number" value={mailStone} min={0} onChange={(e) => setMailStone(Number(e.target.value))} aria-label="Stone to mail" />🪨
        <button style={btn} onClick={() => act(() => api.sendResourceMail({ toName: mailTo, wood: mailWood, stone: mailStone }), "Mail sent.")}>Send</button>
      </div>
      {state?.mail.filter((m) => !m.claimed_at).map((m) => (
        <p key={m.id}>✉️ {m.senderName ?? "A Tender"} sent {m.wood}🪵 {m.stone}🪨
          <button style={{ ...btn, marginLeft: 8 }} onClick={() => act(() => api.claimResourceMail({ mailId: m.id }), "Claimed into your purse.")}>Claim</button>
        </p>
      ))}

      <h4>Homes</h4>
      <select style={btn} value={awokinId ?? ""} onChange={(e) => setAwokinId(e.target.value ? Number(e.target.value) : null)} aria-label="Awokin">
        <option value="">Choose an Awokin…</option>
        {tenderItems.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      {state?.buildings.map((b) => (
        <div key={b.id} style={{ borderTop: "1px solid rgba(217,164,65,0.35)", padding: "8px 0" }}>
          <strong>{b.name || `${b.kind} ${b.id}`}</strong> — {b.cells} cells, level {b.level}
          {b.isHome ? ` · home for ${b.capacity}` : " · not a home yet (enclose, door, roof)"}
          <br />Residents: {b.residents.map((r) => r.name).join(", ") || "none"}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
            <button style={btn} disabled={!awokinId} onClick={() => act(() => api.assignHomeResident({ buildingId: b.id, awakenedId: awokinId! }), "Assigned home.")}>Assign Awokin</button>
            <button style={btn} onClick={() => act(() => api.assignPartyToHome({ buildingId: b.id }), "Party assigned home.")}>Assign party</button>
            <button style={btn} disabled={!awokinId} onClick={() => act(() => api.setHomePermission({ buildingId: b.id, awakenedId: awokinId!, allow: true }), "Door permission granted.")}>Permit doors</button>
            <button style={btn} onClick={() => act(() => api.payHomeUpkeep({ buildingId: b.id }), "Upkeep tended.")}>
              Upkeep {b.upkeepCost.wood}🪵 {b.upkeepCost.stone}🪨</button>
            {b.pieces.filter((p) => p.kind === "door" && p.state === "standing").map((d) => (
              <span key={d.id} style={{ display: "inline-flex", gap: 4 }}>
                <button style={btn} disabled={!awokinId} onClick={() => act(() => api.useHomeDoor({ pieceId: d.id, awakenedId: awokinId, act: "enter" }), "They go in, shutting the door behind them.")}>Enter</button>
                <button style={btn} disabled={!awokinId} onClick={() => act(() => api.useHomeDoor({ pieceId: d.id, awakenedId: awokinId, act: "exit" }), "They come out.")}>Exit</button>
                <button style={btn} onClick={() => act(() => api.useHomeDoor({ pieceId: d.id, act: d.doorOpen ? "shut" : "open" }), d.doorOpen ? "Door shut." : "Door open.")}>{d.doorOpen ? "Shut door" : "Open door"}</button>
              </span>
            ))}
            <button style={btn} disabled={!awokinId} onClick={() => act(() => api.restAtHome({ awakenedId: awokinId! }), "Rested at home.")}>Rest</button>
            <button style={btn} disabled={!awokinId} onClick={() => act(() => api.spendRestedCharge({ awakenedId: awokinId! }), "Rested charge spent.")}>Spend rested</button>
          </div>
        </div>
      ))}
    </div>
  );
}
