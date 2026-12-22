// ── BLUEPRINTS (Nigel, 2026-12-20) ─────────────────────
// The workshop's Unreal-style node editor: drag nodes from
// the palette, drag them about the canvas, drag wires
// between their roads, give the graph to a creature kind
// or a spell, and the game runs it (server/src/
// blueprints.ts — the graph is data, never code).
// Behaviour graphs and spell graphs first; world-event
// graphs are the next build, by Nigel's order.
import { useEffect, useRef, useState } from "react";
import { api } from "./api";

type Kind = "behaviour" | "spell" | "world";
interface FieldDef { key: string; label: string; type: "number" | "choice" | "toggle";
  def: number | string | boolean; min?: number; max?: number; step?: number;
  options?: { value: string; label: string }[] }
interface NodeDef { type: string; kind: Kind | "both"; label: string; plain: string; outs: string[]; hasIn: boolean;
  fields?: FieldDef[] }
interface GNode { id: string; type: string; x: number; y: number; values: Record<string, number | string | boolean> }
interface GWire { id: string; fromNode: string; fromPort: string; toNode: string }
interface Graph { id: number; name: string; kind: Kind; doc: { nodes: GNode[]; wires: GWire[] }; version: number;
  versions: { version: number; savedAt: number }[] }
interface Shelf { graphs: Graph[]; attachments: { target: string; graphId: number }[]; nodes: NodeDef[];
  targets: { behaviour: { target: string; label: string }[]; spell: { target: string; label: string }[]; world: { target: string; label: string }[] } }

const NODE_W = 200;
const portY = (i: number) => 44 + i * 24;
const uid = () => Math.random().toString(36).slice(2, 9);
const startType = (kind: Kind) => kind === "behaviour" ? "start" : kind === "world" ? "when_star_falls" : "cast_start";
const freshDoc = (kind: Kind) => ({ nodes: [{ id: uid(), type: startType(kind), x: 60, y: 80, values: {} }], wires: [] as GWire[] });

export default function BlueprintEditor() {
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [kind, setKind] = useState<Kind>("behaviour");
  const [graphId, setGraphId] = useState<number | null>(null);
  const [name, setName] = useState("Untitled behaviour");
  const [doc, setDoc] = useState<{ nodes: GNode[]; wires: GWire[] }>(() => freshDoc("behaviour"));
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState("");
  const [selWire, setSelWire] = useState<string | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [wireDrag, setWireDrag] = useState<{ fromNode: string; fromPort: string; x: number; y: number } | null>(null);
  const history = useRef<string[]>([]);
  const canvasRef = useRef<HTMLDivElement>(null);
  const drag = useRef<any>(null);

  const defOf = (type: string) => shelf?.nodes.find(n => n.type === type);
  const load = async () => { try { setShelf(await api.call("getBlueprintShelf", {})); } catch (e: any) { setNote(e?.message ?? "The blueprint shelf did not answer."); } };
  useEffect(() => { void load(); }, []);

  const change = (next: { nodes: GNode[]; wires: GWire[] }) => {
    history.current.push(JSON.stringify(doc));
    if (history.current.length > 60) history.current.shift();
    setDoc(next); setDirty(true);
  };
  const undo = () => {
    const prev = history.current.pop();
    if (!prev) { setNote("Nothing to undo."); return; }
    setDoc(JSON.parse(prev)); setDirty(true); setNote("Undone — save to keep it.");
  };

  const openGraph = (g: Graph) => {
    setKind(g.kind); setGraphId(g.id); setName(g.name);
    setDoc(JSON.parse(JSON.stringify(g.doc))); setDirty(false); history.current = [];
    setNote(`Opened “${g.name}” (saved version ${g.version}).`);
  };
  const newGraph = (k: Kind) => {
    setKind(k); setGraphId(null); setName(k === "behaviour" ? "Untitled behaviour" : k === "world" ? "Untitled world" : "Untitled spell");
    setDoc(freshDoc(k)); setDirty(false); history.current = [];
    setNote(k === "behaviour"
      ? "Drag nodes in from the left, wire them from “When it acts”, then give the graph to a kind of dark."
      : k === "world"
        ? "Drag nodes in from the left, wire them from When a star falls, When a tile stands fully purified, or When the beacon goes unlit — each road runs at the place it happened. Then give the graph to the world."
        : "Drag nodes in from the left, wire them from “When it is cast”, then give the graph to a spell.");
  };

  const save = async (): Promise<number | null> => {
    try {
      const out = await api.call("saveBlueprintGraph", { id: graphId ?? undefined, name, kind, doc });
      setGraphId(out.id); setDirty(false);
      setNote(`Saved “${name}” as version ${out.version}. Every save keeps its version — bring any of them back below.`);
      await load();
      return out.id;
    } catch (e: any) { setNote(e?.message ?? "The graph did not save."); return null; }
  };

  const attach = async (target: string, gid: number | null) => {
    try {
      await api.call("attachBlueprintGraph", { target, graphId: gid });
      setNote(gid ? "Given — the game runs this graph from its next step." : "Taken away — its standing behaviour returns.");
      await load();
    } catch (e: any) { setNote(e?.message ?? "That did not take."); }
  };

  const toCanvas = (clientX: number, clientY: number) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: (clientX - r.left - pan.x) / zoom, y: (clientY - r.top - pan.y) / zoom };
  };

  const addNode = (type: string, at?: { x: number; y: number }) => {
    const def = defOf(type); if (!def) return;
    if (!def.hasIn && doc.nodes.some(n => n.type === type)) { setNote(`A graph begins from one “${def.label}” — it already stands on the canvas.`); return; }
    const pos = at ?? { x: 320 + (doc.nodes.length % 4) * 40, y: 90 + (doc.nodes.length % 5) * 46 };
    change({ ...doc, nodes: [...doc.nodes, { id: uid(), type, x: pos.x, y: pos.y,
      values: Object.fromEntries((def.fields ?? []).map(f => [f.key, f.def])) }] });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!(e.target as HTMLElement).closest("input,select,button")) e.preventDefault();
    const el = (e.target as HTMLElement).closest("[data-bp]") as HTMLElement | null;
    const pt = toCanvas(e.clientX, e.clientY);
    if (el?.dataset.bp === "out") {
      drag.current = { mode: "wire", fromNode: el.dataset.node!, fromPort: el.dataset.port! };
      setWireDrag({ fromNode: el.dataset.node!, fromPort: el.dataset.port!, x: pt.x, y: pt.y });
    } else if (el?.dataset.bp === "node") {
      const n = doc.nodes.find(x => x.id === el.dataset.node)!;
      drag.current = { mode: "node", id: n.id, dx: pt.x - n.x, dy: pt.y - n.y, moved: false, before: JSON.stringify(doc) };
    } else if (el?.dataset.bp === "palette") {
      drag.current = { mode: "palette", type: el.dataset.type!, sx: e.clientX, sy: e.clientY };
    } else {
      drag.current = { mode: "pan", sx: e.clientX, sy: e.clientY, pan0: { ...pan } };
      setSelWire(null);
    }
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const pt = toCanvas(e.clientX, e.clientY);
    if (d.mode === "node") {
      d.moved = true;
      setDoc(cur => ({ ...cur, nodes: cur.nodes.map(n => n.id === d.id ? { ...n, x: pt.x - d.dx, y: pt.y - d.dy } : n) }));
    } else if (d.mode === "wire") setWireDrag(w => w && { ...w, x: pt.x, y: pt.y });
    else if (d.mode === "pan") setPan({ x: d.pan0.x + e.clientX - d.sx, y: d.pan0.y + e.clientY - d.sy });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    const pt = toCanvas(e.clientX, e.clientY);
    if (d.mode === "node" && d.moved) { history.current.push(d.before); setDirty(true); }
    if (d.mode === "palette") {
      const r = canvasRef.current!.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      addNode(d.type, inside ? { x: pt.x - NODE_W / 2, y: pt.y - 20 } : undefined);
    }
    if (d.mode === "wire") {
      setWireDrag(null);
      // The node whose in-road the wire was dropped on (nearest within reach).
      let best: GNode | null = null; let bestD = 46;
      for (const n of doc.nodes) {
        const def = defOf(n.type); if (!def?.hasIn || n.id === d.fromNode) continue;
        const dd = Math.hypot(pt.x - n.x, pt.y - (n.y + portY(0)));
        if (dd < bestD) { bestD = dd; best = n; }
      }
      if (!best) { setNote("The wire found no node to land on — drop it on a node's left-hand road point."); return; }
      if (doc.wires.some(w => w.fromNode === d.fromNode && w.fromPort === d.fromPort)) {
        setNote("That road already carries a wire — take the old wire away first (tap it, then “Take this wire away”)."); return;
      }
      // Refuse a loop in plain words before it is drawn.
      const reaches = (from: string, goal: string, seen = new Set<string>()): boolean =>
        from === goal || doc.wires.filter(w => w.fromNode === from).some(w => !seen.has(w.toNode) && (seen.add(w.toNode), reaches(w.toNode, goal, seen)));
      if (reaches(best.id, d.fromNode)) { setNote("That wire would loop back on itself — the road would circle forever and never decide."); return; }
      change({ ...doc, wires: [...doc.wires, { id: uid(), fromNode: d.fromNode, fromPort: d.fromPort, toNode: best.id }] });
      setNote("Wired.");
    }
  };

  const wirePath = (x1: number, y1: number, x2: number, y2: number) =>
    `M ${x1} ${y1} C ${x1 + 60} ${y1}, ${x2 - 60} ${y2}, ${x2} ${y2}`;
  const outPoint = (n: GNode, port: string) => {
    const def = defOf(n.type); const i = Math.max(0, def?.outs.indexOf(port) ?? 0);
    return { x: n.x + NODE_W, y: n.y + portY(i) };
  };

  const myGraphs = (shelf?.graphs ?? []).filter(g => g.kind === kind);
  const targets = shelf?.targets[kind] ?? [];
  const attachedTo = (target: string) => shelf?.attachments.find(a => a.target === target)?.graphId ?? null;
  const graphName = (id: number | null) => shelf?.graphs.find(g => g.id === id)?.name ?? "";

  return (
    <div style={{ padding: 12 }}>
      <p className="quiet" style={{ maxWidth: 900 }}>
        Drag nodes from the left onto the canvas. Drag a wire from a node's right-hand road point to the next
        node's left-hand point. A behaviour graph can begin from When it acts, When it is hurt, and When it dies — each road runs at its moment; a question node takes its Then or Otherwise road. Give the saved graph to a kind of dark or a spell and the game runs it — the same graph on both grounds, homeland and Discord Table alike.
        A world graph begins when something happens — a star falls, a tile stands fully purified, the beacon goes unlit — and its road runs at that place.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
        <button className={`abtn small ${kind === "behaviour" ? "active" : ""}`} onClick={() => newGraph("behaviour")}>Behaviour graphs</button>
        <button className={`abtn small ${kind === "spell" ? "active" : ""}`} onClick={() => newGraph("spell")}>Spell graphs</button>
        <button className={`abtn small ${kind === "world" ? "active" : ""}`} onClick={() => newGraph("world")}>World graphs</button>
        <input aria-label="Graph name" value={name} onChange={e => { setName(e.target.value); setDirty(true); }}
          style={{ minWidth: 220, padding: "6px 8px", background: "rgba(24,19,40,.9)", color: "#eee7ff" }} />
        <button className="abtn small" data-bp-save onClick={() => void save()}>Save graph{dirty ? " ●" : ""}</button>
        <button className="abtn small" onClick={undo}>Undo</button>
        <button className="abtn small" onClick={() => newGraph(kind)}>New graph</button>
        <span className="quiet">{dirty ? "Unsaved changes" : graphId ? "Saved" : "Not saved yet"}</span>
        <span style={{ marginLeft: "auto" }}>
          <button className="abtn small" onClick={() => setZoom(z => Math.max(0.4, z - 0.15))}>−</button>{" "}
          <button className="abtn small" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>Fit</button>{" "}
          <button className="abtn small" onClick={() => setZoom(z => Math.min(2, z + 0.15))}>+</button>
        </span>
      </div>
      {note && <p role="status" style={{ margin: "4px 0 8px" }}>{note}</p>}
      <div style={{ display: "flex", gap: 10, alignItems: "stretch" }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}>
        <div style={{ width: 230, flex: "0 0 230px", display: "flex", flexDirection: "column", gap: 6, maxHeight: 560, overflowY: "auto" }}>
          {(shelf?.nodes ?? []).filter(n => n.kind === kind || n.kind === "both").map(n => (
            <div key={n.type} data-bp="palette" data-type={n.type} title={n.plain}
              style={{ userSelect: "none", border: "1px solid #6b5a8a", borderRadius: 8, padding: "7px 9px", cursor: "grab", touchAction: "none", background: "rgba(40,32,64,.72)", color: "#eee7ff" }}>
              <strong style={{ fontSize: 13 }}>{n.label}</strong>
              <div className="quiet" style={{ fontSize: 11 }}>{n.plain}</div>
            </div>
          ))}
        </div>
        <div ref={canvasRef} data-bp-canvas
          onWheel={e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(z => Math.min(2, Math.max(0.4, z - Math.sign(e.deltaY) * 0.1))); } }}
          style={{ position: "relative", flex: 1, height: 560, overflow: "hidden", border: "1px solid #4a3f66", borderRadius: 10,
            background: "radial-gradient(circle at 1px 1px, rgba(150,130,200,.25) 1px, transparent 0)", backgroundSize: "26px 26px", touchAction: "none" }}>
          <div style={{ position: "absolute", left: 0, top: 0, transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "0 0", width: 2000, height: 1400 }}>
            <svg width={2000} height={1400} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
              {doc.wires.map(w => {
                const from = doc.nodes.find(n => n.id === w.fromNode); const to = doc.nodes.find(n => n.id === w.toNode);
                if (!from || !to) return null;
                const a = outPoint(from, w.fromPort);
                return <path key={w.id} data-bp-wire={w.id} d={wirePath(a.x, a.y, to.x, to.y + portY(0))}
                  stroke={selWire === w.id ? "#ffd700" : "#cbb8ff"} strokeWidth={selWire === w.id ? 4 : 3} fill="none"
                  style={{ cursor: "pointer", pointerEvents: "stroke" }}
                  onPointerDown={e => { e.stopPropagation(); setSelWire(w.id); }} />;
              })}
              {wireDrag && (() => {
                const from = doc.nodes.find(n => n.id === wireDrag.fromNode); if (!from) return null;
                const a = outPoint(from, wireDrag.fromPort);
                return <path d={wirePath(a.x, a.y, wireDrag.x, wireDrag.y)} stroke="#ffd700" strokeWidth={3} fill="none" strokeDasharray="6 4" />;
              })()}
            </svg>
            {doc.nodes.map(n => {
              const def = defOf(n.type); if (!def) return null;
              return (
                <div key={n.id} data-bp-node={n.id}
                  style={{ position: "absolute", left: n.x, top: n.y, width: NODE_W, borderRadius: 9,
                    border: `1px solid ${def.hasIn ? "#7a68a8" : "#c9a227"}`, background: "rgba(24,19,40,.94)", color: "#eee7ff",
                    boxShadow: "0 4px 14px rgba(0,0,0,.45)", userSelect: "none" }}>
                  <div data-bp="node" data-node={n.id}
                    style={{ padding: "7px 10px", cursor: "grab", touchAction: "none", fontWeight: 600, fontSize: 13,
                      borderBottom: "1px solid rgba(150,130,200,.35)", display: "flex", justifyContent: "space-between", gap: 6 }}>
                    <span>{def.label}</span>
                    {def.hasIn && <button aria-label={`Take away ${def.label}`} style={{ background: "none", border: "none", color: "#cbb8ff", cursor: "pointer" }}
                      onPointerDown={e => e.stopPropagation()}
                      onClick={() => change({ nodes: doc.nodes.filter(x => x.id !== n.id),
                        wires: doc.wires.filter(w => w.fromNode !== n.id && w.toNode !== n.id) })}>✕</button>}
                  </div>
                  {(def.fields ?? []).map(f => (
                    <label key={f.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, padding: "3px 10px", fontSize: 12 }}>
                      <span>{f.label}</span>
                      {f.type === "number" && (
                        <input type="number" aria-label={`${def.label} ${f.label}`}
                          min={f.min} max={f.max} step={f.step}
                          value={Number(n.values[f.key] ?? f.def)}
                          onPointerDown={e => e.stopPropagation()}
                          onChange={e => change({ ...doc, nodes: doc.nodes.map(x => x.id === n.id
                            ? { ...x, values: { ...x.values, [f.key]: Number(e.target.value) } } : x) })}
                          style={{ width: 64, padding: "3px 5px" }} />)}
                      {f.type === "choice" && (
                        <select aria-label={`${def.label} ${f.label}`}
                          value={String(n.values[f.key] ?? f.def)}
                          onPointerDown={e => e.stopPropagation()}
                          onChange={e => change({ ...doc, nodes: doc.nodes.map(x => x.id === n.id
                            ? { ...x, values: { ...x.values, [f.key]: e.target.value } } : x) })}
                          style={{ maxWidth: 104, padding: "3px 4px" }}>
                          {(f.options ?? []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>)}
                      {f.type === "toggle" && (
                        <input type="checkbox" aria-label={`${def.label} ${f.label}`}
                          checked={n.values[f.key] !== false && n.values[f.key] !== undefined ? !!n.values[f.key] : !!f.def}
                          onPointerDown={e => e.stopPropagation()}
                          onChange={e => change({ ...doc, nodes: doc.nodes.map(x => x.id === n.id
                            ? { ...x, values: { ...x.values, [f.key]: e.target.checked } } : x) })} />)}
                    </label>
                  ))}
                  {def.hasIn && <span data-bp-in={n.id} title="Road in — drop a wire here"
                    style={{ position: "absolute", left: -8, top: portY(0) - 8, width: 16, height: 16, borderRadius: "50%",
                      background: "#241b3d", border: "2px solid #cbb8ff" }} />}
                  {def.outs.map((port, i) => (
                    <span key={port}>
                      <span style={{ position: "absolute", right: 22, top: portY(i) - 8, fontSize: 11, color: "#cbb8ff" }}>
                        {port === "then" ? "Then" : "Otherwise"}
                      </span>
                      <span data-bp="out" data-node={n.id} data-port={port} title="Drag a wire from here"
                        style={{ position: "absolute", right: -8, top: portY(i) - 8, width: 16, height: 16, borderRadius: "50%",
                          background: "#ffd700", border: "2px solid #8a6d00", cursor: "crosshair", touchAction: "none" }} />
                    </span>
                  ))}
                  <div style={{ height: Math.max(8, def.outs.length * 24 - 6) }} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {selWire && <button className="abtn small" style={{ marginTop: 8 }}
        onClick={() => { change({ ...doc, wires: doc.wires.filter(w => w.id !== selWire) }); setSelWire(null); setNote("Wire taken away."); }}>
        Take this wire away</button>}
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginTop: 14 }}>
        <div>
          <h4 style={{ margin: "0 0 6px" }}>Saved {kind} graphs</h4>
          {myGraphs.length === 0 && <p className="quiet">None yet — wire one above and save it.</p>}
          {myGraphs.map(g => (
            <div key={g.id} style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4 }}>
              <button className="abtn small" onClick={() => openGraph(g)}>Open “{g.name}”</button>
              <span className="quiet">v{g.version}</span>
              <select aria-label={`Bring back a saved version of ${g.name}`} defaultValue=""
                onChange={async e => { const v = Number(e.target.value); if (!v) return;
                  try { await api.call("restoreBlueprintGraph", { id: g.id, version: v }); setNote(`“${g.name}” brought back to version ${v} (kept as a new saved version).`); await load(); }
                  catch (err: any) { setNote(err?.message ?? "That version did not come back."); } }}>
                <option value="">Bring back version…</option>
                {g.versions.map(v => <option key={v.version} value={v.version}>version {v.version}</option>)}
              </select>
              <button className="abtn small" onClick={async () => {
                await api.call("deleteBlueprintGraph", { id: g.id });
                if (graphId === g.id) newGraph(kind);
                setNote(`“${g.name}” taken off the shelf; anything wearing it returns to its standing behaviour.`);
                await load();
              }}>Delete</button>
            </div>
          ))}
        </div>
        <div>
          <h4 style={{ margin: "0 0 6px" }}>{kind === "behaviour" ? "Give a graph to a kind of dark" : kind === "world" ? "Give a graph to the world" : "Give a graph to a spell"}</h4>
          {targets.map(t => {
            const wearing = attachedTo(t.target);
            return (
              <div key={t.target} style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4 }}>
                <span style={{ minWidth: 150 }}>{t.label}</span>
                <span className="quiet">{wearing ? `wears “${graphName(wearing)}”` : "standing behaviour"}</span>
                <button className="abtn small" disabled={!graphId && !dirty}
                  onClick={async () => { const id = dirty || !graphId ? await save() : graphId; if (id) await attach(t.target, id); }}>
                  Give this graph</button>
                {wearing && <button className="abtn small" onClick={() => void attach(t.target, null)}>Take away</button>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
