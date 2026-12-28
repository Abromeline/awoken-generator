import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type CompanyFace, type CompanyView, type PartyView } from "./api";

/**
 * SAVED COMPANIES + THE PARTY PANEL (Nigel, 2026-12-26).
 * The form is his approved pictures whole: the Ink & Gold
 * Ledger inside the Star Chart — dark starfield ground,
 * gold serif ledger headings, cyan star-chart accents,
 * hex member cards edged in their element's colour, tabs
 * carrying only the company name (never "folder"), the
 * leader's face circled as the mascot. The party panel
 * stands on the right of the world screen above the
 * Companies button: move Awokin in and out, summon the
 * whole party at once; the button opens the ledger.
 *
 * Selecting a company (its tab, its mascot, or Select
 * company) chooses its fielded members for orders —
 * Territory owns the selection and every order road;
 * this panel only names the company. A member card's tap
 * opens that Awokin's full stats, the same card the deck
 * hand opens. Awokin faces are Nigel's own card art,
 * served as ever — no stand-ins.
 */

const ELEMENT_COLOUR: Record<string, string> = {
  root: "#7de08f", tide: "#54dcec", fire: "#ff9a55",
  sky: "#bcd6ff", stone: "#d8c9a3", neutral: "#9aa3b2",
};
const elColour = (el: string) => ELEMENT_COLOUR[el] ?? ELEMENT_COLOUR.neutral;
const pct = (f: number) => `+${Math.round(f * 100)}%`;

/** The combined-element reckoning, mirrored for the
 *  decision-point preview (form/merge): what this company
 *  will earn, shown where the choosing happens. The
 *  server's own reckoning is the one spent in the world. */
function previewBonuses(elements: string[]) {
  const distinct = new Set(elements.filter(e => e && e !== "neutral")).size;
  const n = elements.length;
  const de = Math.max(0, distinct - 1), dm = Math.max(0, n - 1);
  return {
    pace: n < 2 ? 0 : Math.min(0.20, 0.04 * de + 0.01 * dm),
    work: n < 2 ? 0 : Math.min(0.30, 0.05 * de + 0.02 * dm),
    fight: n < 2 ? 0 : Math.min(4, de + (n >= 4 ? 1 : 0)),
    shield: n < 2 ? 0 : 2 * de + (n >= 3 ? 2 : 0),
  };
}
const bonusLine = (elements: string[]) => {
  const b = previewBonuses(elements);
  if (!elements.length) return "Pick Awokin — their combined elements earn the bonuses.";
  if (elements.length < 2) return "One Awokin alone earns no company bonus — add another element.";
  return `Movement ${pct(b.pace)} pace · Work ${pct(b.work)} · Fighting +${b.fight}${b.shield ? ` · Shield +${b.shield}` : ""}`;
};

export interface CompaniesPanelProps {
  partyMenuOpen: boolean;
  party: PartyView | undefined;
  fieldedIds: number[];
  selectedCompanyId: number | null;
  onSelectCompany: (company: CompanyView | null) => void;
  /** SUMMON COMPANY (Nigel, 2026-12-27): the button arms a
   *  target in the world; Territory owns the waiting, the
   *  ghost ring and the call. */
  onSummonCompany: (company: CompanyView) => void;
  onStats: (awakenedId: number) => void;
  onNotice: (msg: string) => void;
  onPartyChange: () => Promise<void>;
  onWorldChange: () => Promise<void>;
}

type View = "company" | "form" | "merge" | "add";

export default function CompaniesPanel(props: CompaniesPanelProps) {
  const queryClient = useQueryClient();
  const companiesQ = useQuery({ queryKey: ["companies"], queryFn: () => api.getCompanies() });
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("company");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [appointing, setAppointing] = useState(false);
  const [formPicks, setFormPicks] = useState<number[]>([]);
  const [formName, setFormName] = useState("");
  const [mergePicks, setMergePicks] = useState<number[]>([]);
  const [mergeName, setMergeName] = useState("");
  const [mergeLeader, setMergeLeader] = useState<number | null>(null);
  const [partyAdding, setPartyAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  const companies = companiesQ.data?.companies ?? [];
  const deck = companiesQ.data?.deck ?? [];
  const deckById = useMemo(() => new Map(deck.map(d => [d.awakenedId, d])), [deck]);
  const active = companies.find(c => c.id === activeId) ?? companies[0] ?? null;
  const party = props.party;
  const partyIds = new Set((party?.members ?? []).map(m => m.awakenedId));

  const refresh = async (data?: unknown) => {
    if (data) queryClient.setQueryData(["companies"], data);
    else await companiesQ.refetch();
    await props.onPartyChange();
  };
  const run = async (fn: () => Promise<void>, refusal: string) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); }
    catch (e) { props.onNotice(e instanceof Error ? e.message : refusal); }
    finally { setBusy(false); }
  };

  const memberCard = (
    face: CompanyFace,
    opts: {
      leader?: boolean;
      foot?: string;
      footAction?: () => void;
      picked?: boolean;
      onTap?: () => void;
    } = {},
  ) => (
    <div
      key={face.awakenedId}
      className={`company-card${opts.picked ? " picked" : ""}`}
      style={{ borderColor: elColour(face.element) }}
      data-company-card={face.awakenedId}
      role="button"
      tabIndex={0}
      title={`${face.name} — tap for its full stats, as from the deck hand`}
      onClick={() => (opts.onTap ? opts.onTap() : props.onStats(face.awakenedId))}
    >
      <img src={face.imageUrl} alt={face.name} />
      <div className="company-card-words">
        <div className="company-card-name">{face.name}</div>
        <div className="company-card-el" style={{ color: elColour(face.element) }}>
          {face.element.toUpperCase()}{face.fielded ? " · on the field" : ""}
        </div>
        {opts.leader && <div className="company-card-leader">★ leader</div>}
        {opts.foot && (
          <button
            type="button"
            className="company-card-foot"
            onClick={(e) => { e.stopPropagation(); opts.footAction?.(); }}
          >{opts.foot}</button>
        )}
      </div>
    </div>
  );

  const bonusRows = (c: CompanyView) => (
    <div className="company-bonuses">
      <div className="company-bonuses-head">COMPANY BONUSES — combined elements</div>
      <div className="company-bonus-row"><span>Movement</span><span>{c.bonuses.pace > 0 ? `${pct(c.bonuses.pace)} pace` : "—"}</span></div>
      <div className="company-bonus-row"><span>Work</span><span>{c.bonuses.work > 0 ? `${pct(c.bonuses.work)} work pace` : "—"}</span></div>
      <div className="company-bonus-row"><span>Fighting</span><span>{c.bonuses.fight > 0 ? `+${c.bonuses.fight} attack & harm` : "—"}{c.bonuses.shield > 0 ? ` · Shield +${c.bonuses.shield}` : ""}</span></div>
    </div>
  );

  return (
    <>
      {/* THE PARTY PANEL above the Companies button, right
          side of the world screen (Nigel's picture). */}
      {props.partyMenuOpen && (
      <div className="companies-rail" data-party-panel="1">
        <section className="party-panel">
          <div className="companies-title">PARTY</div>
          <div className="companies-sub">Move Awokin in and out · summon together{party ? ` · ${party.size}/${party.cap} spots` : ""}</div>
          <div className="party-members">
            {(party?.members ?? []).map(m => {
              const face = deckById.get(m.awakenedId);
              const el = face?.element ?? "neutral";
              return (
                <div key={m.awakenedId} className="party-row" style={{ borderColor: elColour(el) }} data-party-member={m.awakenedId}>
                  <img src={m.imageUrl} alt={m.name} onClick={() => props.onStats(m.awakenedId)} title={`${m.name} — tap for its full stats`} />
                  <div className="party-row-words">
                    <div className="party-row-name">{m.name}</div>
                    <div className="party-row-el" style={{ color: elColour(el) }}>
                      {el.toUpperCase()} · {props.fieldedIds.includes(m.awakenedId) ? "on the field" : "in party"}
                    </div>
                  </div>
                  <button type="button" className="companies-btn small danger" disabled={busy}
                    onClick={() => void run(async () => {
                      await api.removeFromParty({ awakenedId: m.awakenedId });
                      await props.onPartyChange();
                      props.onNotice(`${m.name} returns to the deck.`);
                    }, "The party would not let them go.")}>− Out</button>
                </div>
              );
            })}
            {(party?.members ?? []).length === 0 && (
              <div className="companies-quiet">The party stands empty.</div>
            )}
          </div>
          {partyAdding && (
            <div className="party-add-list" data-party-add-list="1">
              {deck.filter(d => !partyIds.has(d.awakenedId)).map(d => (
                <div key={d.awakenedId} className="party-row" style={{ borderColor: elColour(d.element) }}>
                  <img src={d.imageUrl} alt={d.name} />
                  <div className="party-row-words">
                    <div className="party-row-name">{d.name}</div>
                    <div className="party-row-el" style={{ color: elColour(d.element) }}>{d.element.toUpperCase()}</div>
                  </div>
                  <button type="button" className="companies-btn small gold" disabled={busy}
                    onClick={() => void run(async () => {
                      await api.addToParty({ awakenedId: d.awakenedId });
                      await props.onPartyChange();
                      await companiesQ.refetch();
                      props.onNotice(d.fielded
                        ? `${d.name} comes off the field into your party.`
                        : `${d.name} joins your party.`);
                    }, "The party would not take them.")}>+ Add</button>
                </div>
              ))}
              {deck.filter(d => !partyIds.has(d.awakenedId)).length === 0 && (
                <div className="companies-quiet">Every Awokin already stands in the party.</div>
              )}
            </div>
          )}
          <button type="button" className="companies-btn summon" disabled={busy || !(party?.members.length)}
            data-summon-party="1"
            onClick={() => void run(async () => {
              const r = await api.summonParty();
              await props.onPartyChange();
              await props.onWorldChange();
              await companiesQ.refetch();
              const landed = r.results.filter(x => x.summoned).map(x => x.name);
              const faltered = r.results.filter(x => x.faltered).map(x => x.name);
              const already = r.results.filter(x => x.already).map(x => x.name);
              const words: string[] = [];
              if (landed.length) words.push(`The party answers — ${landed.join(", ")} stand at your side.`);
              if (already.length) words.push(`${already.join(", ")} already stand on the field.`);
              if (faltered.length) words.push(`The call falters for ${faltered.join(", ")} — the price is spent, and nothing stands.`);
              if (r.stopped) words.push(r.stopped);
              props.onNotice(words.join(" ") || "The party is called.");
            }, "The party would not answer.")}>✦ Summon whole party</button>
          <div className="companies-btn-row">
            <button type="button" className="companies-btn gold" aria-pressed={partyAdding}
              onClick={() => setPartyAdding(v => !v)}>+ Add to party</button>
            <button type="button" className="companies-btn" disabled={busy || !(party?.members.length)}
              onClick={() => void run(async () => {
                const r = await api.clearParty();
                await props.onPartyChange();
                props.onNotice(`The party clears — ${r.cleared} return to the deck, ready to summon a fresh party.`);
              }, "The party would not clear.")}>Clear party</button>
          </div>
        </section>
        <button type="button" className="companies-open-btn" data-companies-button="1"
          aria-pressed={open}
          onClick={() => { setOpen(v => !v); setView("company"); }}>
          ★ COMPANIES{companies.length ? ` · ${companies.length}` : ""}
        </button>
      </div>
      )}

      {open && props.partyMenuOpen && (
        <section className="companies-panel" data-company-panel="1" aria-label="Companies">
          <button type="button" className="companies-close" aria-label="Close companies"
            onClick={() => setOpen(false)}>✕</button>
          {view === "company" && (
            <>
              <div className="companies-title big">COMPANIES</div>
              <div className="companies-sub">Ink &amp; gold ledger · star-chart companies</div>
              <div className="companies-btn-row wrap">
                <button type="button" className="companies-btn gold" data-form-company="1"
                  onClick={() => { setView("form"); setFormPicks([]); setFormName(""); }}>+ Form company</button>
                <button type="button" className="companies-btn danger" disabled={!active || busy}
                  onClick={() => active && void run(async () => {
                    const r = await api.disbandCompany({ companyId: active.id });
                    if (props.selectedCompanyId === active.id) props.onSelectCompany(null);
                    setActiveId(null);
                    await refresh(r);
                    props.onNotice(`${r.disbanded} disbands — its Awokin return to the deck hand, none lost.`);
                  }, "The company would not disband.")}>Disband</button>
                <button type="button" className="companies-btn summon" disabled={!active}
                  data-select-company="1"
                  onClick={() => active && props.onSelectCompany(active)}>Select company</button>
                <button type="button" className="companies-btn" disabled={companies.length < 2}
                  data-merge-companies="1"
                  onClick={() => { setView("merge"); setMergePicks(active ? [active.id] : []); setMergeName(""); setMergeLeader(null); }}>Merge companies</button>
              </div>
              {companies.length > 0 && (
                <div className="company-tabs" role="tablist">
                  {companies.map(c => (
                    <button key={c.id} type="button" role="tab"
                      aria-selected={active?.id === c.id}
                      className={`company-tab${active?.id === c.id ? " active" : ""}${props.selectedCompanyId === c.id ? " selected" : ""}`}
                      data-company-tab={c.id}
                      onClick={() => { setActiveId(c.id); setAppointing(false); }}>
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
              {!active && (
                <div className="companies-quiet pad">
                  No company stands in the ledger yet. Form one — choose Awokin from your
                  deck hand, or turn your current party into a company.
                </div>
              )}
              {active && (() => {
                const leader = active.members.find(m => m.awakenedId === active.leaderAwakenedId) ?? active.members[0];
                return (
                  <div className="company-open" data-company-open={active.id}>
                    <div className="company-head">
                      {leader && (
                        <button type="button" className="company-mascot" data-company-mascot={leader.awakenedId}
                          title={`${active.name} — tap the mascot to select the company for orders`}
                          onClick={() => props.onSelectCompany(active)}>
                          <img src={leader.imageUrl} alt={leader.name} />
                          <span>★ MASCOT</span>
                        </button>
                      )}
                      <div className="company-head-words">
                        <div className="company-name">{active.name}</div>
                        <div className="company-leader-line">
                          {leader ? `Leader: ${leader.name}` : "No leader"} · {active.members.length} Awokin
                        </div>
                        <div className="companies-quiet">
                          {active.bonuses.elements.length
                            ? `${active.bonuses.elements.map(e => e[0].toUpperCase() + e.slice(1)).join(" · ")} constellation`
                            : "One element, standing alone"}
                        </div>
                        <div className="companies-btn-row">
                          <button type="button" className="companies-btn summon" disabled={busy || !active.members.length}
                            data-summon-company={active.id}
                            title={`Summon ${active.name} to a target in the world`}
                            onClick={() => { setOpen(false); props.onSummonCompany(active); }}>✦ Summon company</button>
                          <button type="button" className="companies-btn gold" aria-pressed={appointing}
                            onClick={() => setAppointing(v => !v)}>Appoint leader</button>
                          <button type="button" className="companies-btn summon"
                            onClick={() => setView("add")}>+ Add Awokin</button>
                        </div>
                      </div>
                    </div>
                    {appointing && (
                      <div className="companies-quiet pad">Tap a member to appoint them leader — their face becomes the mascot.</div>
                    )}
                    {bonusRows(active)}
                    <div className="company-cards">
                      {active.members.map(m => memberCard(m, {
                        leader: m.awakenedId === active.leaderAwakenedId,
                        foot: appointing ? undefined : "− remove",
                        footAction: () => void run(async () => {
                          const r = await api.removeCompanyMember({ companyId: active.id, awakenedId: m.awakenedId });
                          await refresh(r);
                          props.onNotice(r.emptied
                            ? `${m.name} leaves, and ${active.name} stands empty — the company is disbanded.`
                            : `${m.name} leaves ${active.name}.`);
                        }, "They would not leave the company."),
                        onTap: appointing ? () => void run(async () => {
                          const r = await api.setCompanyLeader({ companyId: active.id, awakenedId: m.awakenedId });
                          setAppointing(false);
                          await refresh(r);
                          props.onNotice(`${m.name} leads ${active.name} — their face is the mascot.`);
                        }, "The leader would not take the standard.") : undefined,
                      }))}
                    </div>
                    <div className="companies-quiet pad">
                      Click any card for its full stats — same as from the deck hand.
                      Select the company, then right-click (or right-drag a line) to order it;
                      left-click chooses, left-click on the map deselects.
                    </div>
                  </div>
                );
              })()}
            </>
          )}

          {view === "add" && active && (
            <>
              <div className="companies-title big">ADD AWOKIN</div>
              <div className="companies-sub">Into {active.name} — from your whole deck hand</div>
              <div className="company-cards">
                {deck.filter(d => !active.members.some(m => m.awakenedId === d.awakenedId)).map(d =>
                  memberCard(d, {
                    foot: "+ add",
                    footAction: () => void run(async () => {
                      const r = await api.addCompanyMember({ companyId: active.id, awakenedId: d.awakenedId });
                      await refresh(r);
                      props.onNotice(r.movedFrom.length
                        ? `${d.name} moves from ${r.movedFrom.join(", ")} into ${active.name}.`
                        : `${d.name} joins ${active.name}.`);
                    }, "They would not join the company."),
                  }))}
              </div>
              {deck.every(d => active.members.some(m => m.awakenedId === d.awakenedId)) && (
                <div className="companies-quiet pad">Every Awokin already stands in {active.name}.</div>
              )}
              <button type="button" className="companies-btn" onClick={() => setView("company")}>← Back to {active.name}</button>
            </>
          )}

          {view === "form" && (
            <div data-form-company-view="1">
              <div className="companies-title big">FORM COMPANY</div>
              <div className="companies-sub">Choose how the new company is formed</div>
              <div className="form-company-cols">
                <div className="form-company-col gold-edge">
                  <div className="companies-title">CHOOSE AWOKIN</div>
                  <div className="companies-quiet">
                    Opens every Awokin from your deck hand. Tap cards to add them to the new company.
                  </div>
                  <div className="company-cards small">
                    {deck.map(d => memberCard(d, {
                      picked: formPicks.includes(d.awakenedId),
                      foot: formPicks.includes(d.awakenedId) ? "✓ chosen" : "+ add",
                      onTap: () => setFormPicks(prev =>
                        prev.includes(d.awakenedId) ? prev.filter(x => x !== d.awakenedId) : [...prev, d.awakenedId]),
                    }))}
                  </div>
                  <div className="company-bonuses-head" data-form-bonus-preview="choose">
                    {bonusLine(formPicks.map(id => deckById.get(id)?.element ?? "neutral"))}
                  </div>
                  <input className="companies-name-input" value={formName} maxLength={60}
                    placeholder="Company name (the leader's, if left blank)"
                    aria-label="Company name"
                    onChange={e => setFormName(e.target.value)} />
                  <button type="button" className="companies-btn gold wide" disabled={busy || !formPicks.length}
                    data-choose-awokin-form="1"
                    onClick={() => void run(async () => {
                      const r = await api.formCompany({ memberIds: formPicks, name: formName.trim() || undefined });
                      setActiveId(r.formed.id);
                      setView("company");
                      await refresh(r);
                      props.onNotice(r.movedFrom.length
                        ? `${r.formed.name} forms — some members move from ${[...new Set(r.movedFrom)].join(", ")}.`
                        : `${r.formed.name} forms, ${formPicks.length} strong.`);
                    }, "The company would not form.")}>
                    Form company{formPicks.length ? ` — ${formPicks.length} chosen` : ""}
                  </button>
                  <div className="companies-quiet">Leader can be appointed after forming.</div>
                </div>
                <div className="form-company-col cyan-edge">
                  <div className="companies-title">FROM PARTY</div>
                  <div className="companies-quiet">
                    Your current party becomes the new company. The party then clears,
                    so you can summon more.
                  </div>
                  <div className="company-bonuses-head">CURRENT PARTY</div>
                  <div className="company-cards small">
                    {(party?.members ?? []).map(m => {
                      const face = deckById.get(m.awakenedId);
                      return face ? memberCard(face, { picked: true }) : null;
                    })}
                  </div>
                  {(party?.members ?? []).length === 0 && (
                    <div className="companies-quiet pad">The party stands empty — add Awokin to it first.</div>
                  )}
                  <div className="form-becomes">↓ becomes company ↓</div>
                  <div className="form-party-empty">
                    <div className="companies-title">PARTY — EMPTY</div>
                    <div className="companies-quiet">Ready to summon a fresh party</div>
                  </div>
                  <div className="company-bonuses-head" data-form-bonus-preview="party">
                    {bonusLine((party?.members ?? []).map(m => deckById.get(m.awakenedId)?.element ?? "neutral"))}
                  </div>
                  <input className="companies-name-input" value={formName} maxLength={60}
                    placeholder="Company name (the leader's, if left blank)"
                    aria-label="Company name from party"
                    onChange={e => setFormName(e.target.value)} />
                  <button type="button" className="companies-btn summon wide" disabled={busy || !(party?.members.length)}
                    data-from-party-form="1"
                    onClick={() => void run(async () => {
                      const r = await api.formCompany({ fromParty: true, name: formName.trim() || undefined });
                      setActiveId(r.formed.id);
                      setView("company");
                      await refresh(r);
                      props.onNotice(`${r.formed.name} forms from your party — the party clears, ready to summon more. No Awokin are lost.`);
                    }, "The company would not form from the party.")}>
                    Form company from party
                  </button>
                  <div className="companies-quiet">No Awokin are lost — they move into the company.</div>
                </div>
              </div>
              <button type="button" className="companies-btn" onClick={() => setView("company")}>← Back</button>
            </div>
          )}

          {view === "merge" && (
            <div data-merge-view="1">
              <div className="companies-title big">MERGE COMPANIES</div>
              <div className="companies-sub">Two companies become one — members, bonuses and star-pattern combine</div>
              <div className="merge-cols">
                {companies.map(c => {
                  const leader = c.members.find(m => m.awakenedId === c.leaderAwakenedId) ?? c.members[0];
                  const picked = mergePicks.includes(c.id);
                  return (
                    <div key={c.id} className={`merge-col${picked ? " picked" : ""}`}>
                      <div className="merge-head">
                        {leader && <img className="merge-mascot" src={leader.imageUrl} alt={leader.name} />}
                        <div>
                          <div className="company-name">{c.name}</div>
                          <div className="companies-quiet">
                            {leader ? `Leader ${leader.name} · mascot` : "No leader"}<br />{c.members.length} Awokin
                          </div>
                        </div>
                      </div>
                      <div className="company-cards small">
                        {c.members.map(m => memberCard(m, { leader: m.awakenedId === c.leaderAwakenedId }))}
                      </div>
                      <div className="companies-quiet">
                        Bonuses: pace {pct(c.bonuses.pace)} · work {pct(c.bonuses.work)} · fighting +{c.bonuses.fight}
                      </div>
                      <button type="button" className={`companies-btn wide${picked ? " summon" : ""}`}
                        aria-pressed={picked}
                        onClick={() => setMergePicks(prev =>
                          prev.includes(c.id) ? prev.filter(x => x !== c.id)
                            : prev.length >= 2 ? [prev[1], c.id] : [...prev, c.id])}>
                        {picked ? "✓ Selected to merge" : "Select to merge"}
                      </button>
                    </div>
                  );
                })}
              </div>
              {mergePicks.length === 2 && (() => {
                const [a, b] = mergePicks.map(id => companies.find(c => c.id === id)!).filter(Boolean);
                if (!a || !b) return null;
                const combined = [...a.members, ...b.members.filter(m => !a.members.some(x => x.awakenedId === m.awakenedId))];
                return (
                  <div className="merge-result">
                    <div className="company-name">{a.name} + {b.name}</div>
                    <div className="companies-sub">{combined.length} Awokin · choose the surviving name and leader/mascot</div>
                    <div className="company-bonuses-head" data-merge-bonus-preview="1">{bonusLine(combined.map(m => m.element))}</div>
                    <div className="company-cards small">
                      {combined.map(m => memberCard(m, {
                        picked: (mergeLeader ?? a.leaderAwakenedId) === m.awakenedId,
                        leader: (mergeLeader ?? a.leaderAwakenedId) === m.awakenedId,
                        foot: "★ lead",
                        onTap: () => setMergeLeader(m.awakenedId),
                      }))}
                    </div>
                    <input className="companies-name-input" value={mergeName} maxLength={60}
                      placeholder={`Surviving name (${a.name}, if left blank)`}
                      aria-label="Surviving company name"
                      onChange={e => setMergeName(e.target.value)} />
                    <div className="companies-btn-row">
                      <button type="button" className="companies-btn gold" disabled={busy}
                        data-merge-confirm="1"
                        onClick={() => void run(async () => {
                          const r = await api.mergeCompanies({
                            companyId: a.id, otherCompanyId: b.id,
                            name: mergeName.trim() || undefined,
                            leaderAwakenedId: mergeLeader ?? undefined,
                          });
                          setActiveId(r.merged.id);
                          setView("company");
                          await refresh(r);
                          props.onNotice(`${a.name} and ${b.name} merge into ${r.merged.name} — ${combined.length} Awokin, one company.`);
                        }, "The companies would not merge.")}>Merge companies</button>
                      <button type="button" className="companies-btn" onClick={() => setView("company")}>Keep separate</button>
                    </div>
                  </div>
                );
              })()}
              {mergePicks.length !== 2 && (
                <button type="button" className="companies-btn" onClick={() => setView("company")}>← Back</button>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}
