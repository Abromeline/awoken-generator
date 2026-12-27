import { sqlite } from "./store.js";

/**
 * SAVED COMPANIES (Nigel, 2026-12-26): named groups of a
 * Tender's Awokin that travel, work and fight together.
 * Membership is a ledger fact about the Tender and the
 * creature, like the party's — it stands on every ground
 * the creature stands on, and an order given to the
 * company is given to each member from where that member
 * stands at that moment (the standing march roads; no
 * snap-back, Push 239). One Awokin stands in one company
 * at a time: adding it to another company moves it, and
 * the move is spoken in the answer, never silent.
 *
 * THE COMBINED-ELEMENT BONUSES (Keeper measures, Nigel to
 * price): a company's strength is the combination of its
 * members' dominant elements. With D distinct dominant
 * elements among N members:
 *   movement pace  +4% per distinct element past the
 *                  first, +1% per member past the first,
 *                  capped +20% (march seconds divided by
 *                  1 + pace, homeland and Table alike)
 *   work pace      +5% per distinct element past the
 *                  first, +2% per member past the first,
 *                  capped +30% (the passive-life work
 *                  pace the terraform/purify/whim roads
 *                  ride)
 *   fighting       +(D-1) attack and raw harm, +1 more
 *                  at four members, capped +4 (the
 *                  homeland strike referee)
 *   shield         +2 per distinct element past the
 *                  first, +2 more at three members,
 *                  added to the shield pool as the
 *                  figure takes the field
 * A company of one, or of one element alone with few
 * members, earns little — the combination is the point.
 */

export interface CompanyBonuses {
  distinct: number;
  members: number;
  elements: string[];
  /** fraction, e.g. 0.13 = +13% pace */
  pace: number;
  /** fraction, e.g. 0.21 = +21% work pace */
  work: number;
  /** flat attack + raw harm */
  fight: number;
  /** flat shield pool */
  shield: number;
}

export interface CompanyRow {
  id: number;
  ownerKey: string;
  name: string;
  leaderAwakenedId: number | null;
  memberIds: number[];
}

const ELEMENT_ORDER = ["tide", "sky", "stone", "root", "fire"];

/** An Awokin's dominant element, read off its own record:
 *  the filed element tallied across its parts (the parts'
 *  elements live on the layer assets; the composition
 *  names them, and carries the element itself where the
 *  wake wrote it). Ties break by the canonical order, as
 *  at the Table; no tally at all reads neutral. */
export function dominantElementOf(awakenedId: number): string {
  const row = sqlite.prepare("SELECT composition_json FROM awakened WHERE id = ?")
    .get(awakenedId) as { composition_json: string } | undefined;
  if (!row) return "neutral";
  let layers: { source_id?: string; element?: string | null }[] = [];
  try { layers = JSON.parse(row.composition_json || "[]"); } catch { layers = []; }
  const tally = new Map<string, number>();
  for (const l of layers) {
    let el = l.element ?? null;
    if (!el && typeof l.source_id === "string") {
      const m = /^db:(\d+)$/.exec(l.source_id);
      if (m) {
        const asset = sqlite.prepare("SELECT element FROM layer_assets WHERE id = ?")
          .get(Number(m[1])) as { element: string | null } | undefined;
        el = asset?.element ?? null;
      }
    }
    if (el && el !== "neutral" && ELEMENT_ORDER.includes(el)) {
      tally.set(el, (tally.get(el) ?? 0) + 1);
    }
  }
  let best = "neutral";
  let bestCount = 0;
  for (const el of ELEMENT_ORDER) {
    const n = tally.get(el) ?? 0;
    if (n > bestCount) { best = el; bestCount = n; }
  }
  return best;
}

export function bonusesForElements(elements: string[]): CompanyBonuses {
  const distinctEls = [...new Set(elements.filter(e => e && e !== "neutral"))];
  const distinct = distinctEls.length;
  const n = elements.length;
  const pastFirstEl = Math.max(0, distinct - 1);
  const pastFirstMember = Math.max(0, n - 1);
  return {
    distinct,
    members: n,
    elements: distinctEls,
    pace: n < 2 ? 0 : Math.min(0.20, 0.04 * pastFirstEl + 0.01 * pastFirstMember),
    work: n < 2 ? 0 : Math.min(0.30, 0.05 * pastFirstEl + 0.02 * pastFirstMember),
    fight: n < 2 ? 0 : Math.min(4, pastFirstEl + (n >= 4 ? 1 : 0)),
    shield: n < 2 ? 0 : 2 * pastFirstEl + (n >= 3 ? 2 : 0),
  };
}

export function companyBonuses(memberIds: number[]): CompanyBonuses {
  return bonusesForElements(memberIds.map(id => dominantElementOf(id)));
}

export function companiesFor(ownerKey: string): CompanyRow[] {
  const rows = sqlite.prepare(
    "SELECT id, name, leader_awakened_id FROM tender_companies WHERE owner_key = ? ORDER BY created_at ASC, id ASC",
  ).all(ownerKey) as { id: number; name: string; leader_awakened_id: number | null }[];
  return rows.map(r => ({
    id: r.id,
    ownerKey,
    name: r.name,
    leaderAwakenedId: r.leader_awakened_id,
    memberIds: (sqlite.prepare(
      "SELECT awakened_id FROM tender_company_members WHERE company_id = ? ORDER BY added_at ASC, awakened_id ASC",
    ).all(r.id) as { awakened_id: number }[]).map(m => m.awakened_id),
  }));
}

export function companyById(ownerKey: string, companyId: number): CompanyRow | null {
  return companiesFor(ownerKey).find(c => c.id === companyId) ?? null;
}

/** The company an Awokin stands in, or null. */
export function companyOfMember(ownerKey: string, awakenedId: number): CompanyRow | null {
  const row = sqlite.prepare(
    `SELECT c.id FROM tender_companies c
     JOIN tender_company_members m ON m.company_id = c.id
     WHERE c.owner_key = ? AND m.awakened_id = ? LIMIT 1`,
  ).get(ownerKey, awakenedId) as { id: number } | undefined;
  return row ? companyById(ownerKey, row.id) : null;
}

/** The bonuses an Awokin fights/works/marches under right
 *  now — its company's combined elements, or none. This
 *  is the one reckoning every spender reads: the march
 *  (homeland setMarch and the Table's march alike), the
 *  passive work pace, the strike referee, the shield
 *  roll. */
export function companyBonusesFor(ownerKey: string | null | undefined, awakenedId: number): CompanyBonuses {
  if (!ownerKey || !awakenedId) return bonusesForElements([]);
  const company = companyOfMember(ownerKey, awakenedId);
  if (!company) return bonusesForElements([]);
  return companyBonuses(company.memberIds);
}

function ownedName(ownerKey: string, awakenedId: number): string | null {
  const row = sqlite.prepare("SELECT name FROM awakened WHERE id = ? AND owner_key = ?")
    .get(awakenedId, ownerKey) as { name: string } | undefined;
  return row?.name ?? null;
}

/** Take an Awokin out of whatever company it stands in,
 *  settling that company's leader and life: a company
 *  left empty is disbanded; a company that loses its
 *  leader crowns its longest-standing member. Returns
 *  the company it left, by name, or null. */
function liftFromCompany(ownerKey: string, awakenedId: number): string | null {
  const from = companyOfMember(ownerKey, awakenedId);
  if (!from) return null;
  sqlite.prepare("DELETE FROM tender_company_members WHERE company_id = ? AND awakened_id = ?")
    .run(from.id, awakenedId);
  const left = from.memberIds.filter(id => id !== awakenedId);
  if (!left.length) {
    sqlite.prepare("DELETE FROM tender_companies WHERE id = ? AND owner_key = ?").run(from.id, ownerKey);
  } else if (from.leaderAwakenedId === awakenedId) {
    sqlite.prepare("UPDATE tender_companies SET leader_awakened_id = ? WHERE id = ?")
      .run(left[0], from.id);
  }
  return from.name;
}

export type CompanyResult =
  | { ok: true; company: CompanyRow; movedFrom?: string[] }
  | { ok: false; reason: string };

/** Form a company from named Awokin of the Tender's own
 *  deck hand. Members standing in other companies move
 *  (spoken in movedFrom). The leader defaults to the
 *  first member named; the name defaults to the leader's
 *  company. */
export function formCompany(
  ownerKey: string,
  memberIds: number[],
  opts?: { name?: string; leaderAwakenedId?: number },
): CompanyResult {
  const ids = [...new Set(memberIds.filter(id => Number.isInteger(id) && id > 0))];
  if (!ids.length) return { ok: false, reason: "Choose at least one Awokin for the company." };
  for (const id of ids) {
    if (!ownedName(ownerKey, id)) return { ok: false, reason: "That Awokin is not yours to put in a company." };
  }
  const leader = opts?.leaderAwakenedId && ids.includes(opts.leaderAwakenedId)
    ? opts.leaderAwakenedId : ids[0];
  const name = (opts?.name ?? "").trim().slice(0, 60) || `${ownedName(ownerKey, leader)} Company`;
  const movedFrom: string[] = [];
  for (const id of ids) {
    const from = liftFromCompany(ownerKey, id);
    if (from) movedFrom.push(from);
  }
  const now = Date.now();
  const companyId = Number(sqlite.prepare(
    "INSERT INTO tender_companies (owner_key, name, leader_awakened_id, created_at) VALUES (?, ?, ?, ?)",
  ).run(ownerKey, name, leader, now).lastInsertRowid);
  const ins = sqlite.prepare(
    "INSERT INTO tender_company_members (company_id, awakened_id, added_at) VALUES (?, ?, ?)",
  );
  ids.forEach((id, i) => ins.run(companyId, id, now + i));
  const company = companyById(ownerKey, companyId)!;
  return { ok: true, company, ...(movedFrom.length ? { movedFrom } : {}) };
}

export function disbandCompany(ownerKey: string, companyId: number): { ok: true; name: string } | { ok: false; reason: string } {
  const company = companyById(ownerKey, companyId);
  if (!company) return { ok: false, reason: "That company does not stand in your ledger." };
  sqlite.prepare("DELETE FROM tender_company_members WHERE company_id = ?").run(companyId);
  sqlite.prepare("DELETE FROM tender_companies WHERE id = ? AND owner_key = ?").run(companyId, ownerKey);
  return { ok: true, name: company.name };
}

export function addCompanyMember(ownerKey: string, companyId: number, awakenedId: number): CompanyResult {
  const company = companyById(ownerKey, companyId);
  if (!company) return { ok: false, reason: "That company does not stand in your ledger." };
  const name = ownedName(ownerKey, awakenedId);
  if (!name) return { ok: false, reason: "That Awokin is not yours to put in a company." };
  if (company.memberIds.includes(awakenedId)) {
    return { ok: false, reason: `${name} already stands in ${company.name}.` };
  }
  const from = liftFromCompany(ownerKey, awakenedId);
  sqlite.prepare("INSERT INTO tender_company_members (company_id, awakened_id, added_at) VALUES (?, ?, ?)")
    .run(companyId, awakenedId, Date.now());
  return {
    ok: true,
    company: companyById(ownerKey, companyId)!,
    ...(from ? { movedFrom: [from] } : {}),
  };
}

export function removeCompanyMember(ownerKey: string, companyId: number, awakenedId: number): CompanyResult {
  const company = companyById(ownerKey, companyId);
  if (!company) return { ok: false, reason: "That company does not stand in your ledger." };
  if (!company.memberIds.includes(awakenedId)) {
    return { ok: false, reason: "That Awokin does not stand in this company." };
  }
  liftFromCompany(ownerKey, awakenedId);
  const after = companyById(ownerKey, companyId);
  // A company emptied by the removal is disbanded; the
  // answer carries its last shape so the panel can speak.
  return { ok: true, company: after ?? { ...company, memberIds: [] } };
}

export function setCompanyLeader(ownerKey: string, companyId: number, awakenedId: number): CompanyResult {
  const company = companyById(ownerKey, companyId);
  if (!company) return { ok: false, reason: "That company does not stand in your ledger." };
  if (!company.memberIds.includes(awakenedId)) {
    return { ok: false, reason: "The leader must stand in the company." };
  }
  sqlite.prepare("UPDATE tender_companies SET leader_awakened_id = ? WHERE id = ? AND owner_key = ?")
    .run(awakenedId, companyId, ownerKey);
  return { ok: true, company: companyById(ownerKey, companyId)! };
}

/** Merge two companies into one: every member of both,
 *  the surviving name and leader chosen by the Tender
 *  (defaulting to the first company's). The second
 *  company's ledger row is struck; no Awokin is lost. */
export function mergeCompanies(
  ownerKey: string,
  aId: number,
  bId: number,
  opts?: { name?: string; leaderAwakenedId?: number },
): CompanyResult {
  if (aId === bId) return { ok: false, reason: "Name two different companies to merge." };
  const a = companyById(ownerKey, aId);
  const b = companyById(ownerKey, bId);
  if (!a || !b) return { ok: false, reason: "Both companies must stand in your ledger to merge." };
  const memberIds = [...new Set([...a.memberIds, ...b.memberIds])];
  const leader = opts?.leaderAwakenedId && memberIds.includes(opts.leaderAwakenedId)
    ? opts.leaderAwakenedId
    : (a.leaderAwakenedId && memberIds.includes(a.leaderAwakenedId) ? a.leaderAwakenedId : memberIds[0]);
  const name = (opts?.name ?? "").trim().slice(0, 60) || a.name;
  const now = Date.now();
  sqlite.prepare("DELETE FROM tender_company_members WHERE company_id IN (?, ?)").run(aId, bId);
  sqlite.prepare("DELETE FROM tender_companies WHERE id = ? AND owner_key = ?").run(bId, ownerKey);
  sqlite.prepare("UPDATE tender_companies SET name = ?, leader_awakened_id = ? WHERE id = ? AND owner_key = ?")
    .run(name, leader, aId, ownerKey);
  const ins = sqlite.prepare(
    "INSERT INTO tender_company_members (company_id, awakened_id, added_at) VALUES (?, ?, ?)",
  );
  memberIds.forEach((id, i) => ins.run(aId, id, now + i));
  return { ok: true, company: companyById(ownerKey, aId)! };
}
