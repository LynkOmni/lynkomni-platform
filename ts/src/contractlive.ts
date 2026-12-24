/** LynkFiles' contract lifecycle (enterprise step 3d; catalog/requirements.v1.json CPQ-003 with DOC-001; task FIL-01; rules in
 *  catalog/files.v1.json contracts). A contract is built from the business's own clause library and kept in versions, each with the
 *  fingerprint of its whole text. Signatures go only through LynkFiles' signing engine (ts/src/signlive.ts): the request carries the
 *  fingerprint of the exact version sent, a change while it is out makes a new version and cancels the request, and a signed contract
 *  never changes again (an amendment, signed the same way, changes what is in force). Obligations repeat on their own dates; renewal
 *  alerts come before the last day to give notice; an automatic renewal extends the term at its end unless notice was given in time.
 *  A legal hold, set and lifted by an owner or manager with a reason, freezes the contract, its versions, amendments, obligations and
 *  files. LynkCRM and LynkInv show contracts only as frozen copies (statusFor). Contracts have no public id: people see each
 *  contract's sequential number and title. */
import { FILES } from "./files.generated.js";
import { LiveSign } from "./signlive.js";
import type { SignLevel } from "./signlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

interface ContractRules { kinds: string[]; states: string[]; renewal_modes: string[]; alert_days: number[]; obligation_parties: string[]; hold_roles: string[] }
export const CT = (FILES as unknown as { contracts: ContractRules }).contracts;

export interface CtPerson { id: string; role: string }
export interface CtRes { ok: boolean; why?: string; id?: string }
export interface Clause { id: string; title: string; versions: { v: number; text: string }[] }
export interface CtVersion { v: number; clauses: { id: string; v: number; title: string; text: string }[]; terms: Terms; hash: string; at: string; by: string }
export interface Terms { start: string; end: string; value: number; currency: string; renewal: "auto" | "manual"; notice_days: number; term_months: number }
export interface Obligation { n: number; party: "us" | "them"; text: string; first: string; every_months: number; owner: string; done: string[] }
export interface Contract {
  n: number; kind: string; parent: number | null; title: string; account: string; versions: CtVersion[]; state: string; sign: string | null;
  signedVersion: number | null; active_from: string | null; notice_given: string | null; terminated: string | null; obligations: Obligation[];
  hold: { by: string; reason: string; at: string } | null; files: string[]; terms_end?: string; renewed_with?: number[]; history: { at: string; who: string; what: string; note?: string }[];
}
/** What LynkCRM and LynkInv may show of a contract: a frozen copy. */
export interface ContractCopy { readonly n: number; readonly title: string; readonly kind: string; readonly state: string; readonly end: string; readonly value: number; readonly currency: string; readonly held: boolean }

const ctDayOk = (d: string): boolean => { const x = /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(`${d}T00:00:00Z`) : NaN; return !Number.isNaN(x) && new Date(x).toISOString().slice(0, 10) === d; };
const ctAddDays = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** The same day n months later, or the month's last day when it has no such day (31 January + 1 month = 28 or 29 February). */
export function ctAddMonths(d: string, n: number): string {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  const t = (y * 12 + (m - 1)) + n, yy = Math.floor(t / 12), mm = t % 12 + 1;
  const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return `${String(yy).padStart(4, "0")}-${String(mm).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** The end of the next term: a term that ends on the last day of a month always ends on a month's last day (31 May, 30 November, 31 May). */
export function ctNextEnd(end: string, months: number): string {
  if (ctAddDays(end, 1).slice(8) !== "01") return ctAddMonths(end, months);
  return ctAddDays(ctAddMonths(ctAddDays(end, 1), months), -1);
}

export class LiveContracts {
  clauses: Clause[] = []; contracts: Contract[] = []; signer: LiveSign; private last = 0;
  constructor(public people: readonly CtPerson[], public today: () => string, signer?: LiveSign) { this.signer = signer ?? new LiveSign(today); }
  contract = (n: number): Contract | undefined => this.contracts.find((c) => c.n === n);
  private role = (who: string): string => this.people.find((p) => p.id === who)?.role ?? "";
  private note(c: Contract, who: string, what: string, note?: string): void { c.history.push({ at: this.today(), who, what, ...(note ? { note } : {}) }); }
  current = (c: Contract): CtVersion => c.versions[c.versions.length - 1]!;
  /** Held when the contract or its master is under legal hold. */
  held(c: Contract): boolean { return !!c.hold || (c.parent !== null && !!this.contract(c.parent)?.hold); }

  // ---- the clause library ------------------------------------------------------------------------------------------------------
  /** A clause, or a new version of one; versions already used in contracts stay as they were. */
  saveClause(id: string, title: string, text: string): CtRes {
    if (!id.trim() || !title.trim() || !text.trim()) return { ok: false, why: "ct_why_clause" };
    const c = this.clauses.find((x) => x.id === id);
    if (!c) { this.clauses.push({ id, title: title.trim(), versions: [{ v: 1, text: text.trim() }] }); return { ok: true, id }; }
    if (c.versions.at(-1)!.text !== text.trim()) c.versions.push({ v: c.versions.length + 1, text: text.trim() });
    c.title = title.trim();
    return { ok: true, id };
  }
  private build(ids: readonly string[]): CtVersion["clauses"] | null {
    const out: CtVersion["clauses"] = [];
    for (const id of ids) { const c = this.clauses.find((x) => x.id === id); if (!c) return null; const v = c.versions.at(-1)!; out.push({ id, v: v.v, title: c.title, text: v.text }); }
    return out;
  }
  /** The fingerprint of a version's whole text and terms: what a signer signs. */
  hashOf(c: Contract, clauses: CtVersion["clauses"], terms: Terms, v: number): string {
    return shaHex(sha256(shaUtf8(JSON.stringify({ n: c.n, kind: c.kind, parent: c.parent, title: c.title, account: c.account, v, clauses: clauses.map((x) => [x.id, x.v, x.title, x.text]), terms }))));
  }
  private termsProblem(t: Terms): string | null {
    if (!ctDayOk(t.start) || !ctDayOk(t.end) || t.end < t.start) return "ct_why_dates";
    if (!Number.isInteger(t.value) || t.value < 0 || !/^[A-Z]{3}$/.test(t.currency)) return "ct_why_value";
    if (!CT.renewal_modes.includes(t.renewal) || !Number.isInteger(t.notice_days) || t.notice_days < 0 || !Number.isInteger(t.term_months) || t.term_months < 1) return "ct_why_renewal";
    return null;
  }

  // ---- contracts and versions ----------------------------------------------------------------------------------------------------
  draft(o: { kind: string; parent?: number | null; title: string; account: string; clauses: string[]; terms: Terms }, who: string): CtRes {
    if (!CT.kinds.includes(o.kind)) return { ok: false, why: "ct_why_kind" };
    if (!o.title.trim() || !o.account.trim()) return { ok: false, why: "ct_why_title" };
    const parent = o.parent ?? null;
    if (o.kind === "master" ? parent !== null : !parent || this.contract(parent)?.kind !== "master") return { ok: false, why: "ct_why_parent" };
    if (parent !== null) {
      const m = this.contract(parent)!;
      if (this.held(m)) return { ok: false, why: "ct_why_held" };
      if (m.state !== "active") return { ok: false, why: "ct_why_master_active" };
    }
    const tp = this.termsProblem(o.terms); if (tp) return { ok: false, why: tp };
    const clauses = this.build(o.clauses); if (!clauses || !clauses.length) return { ok: false, why: "ct_why_clause" };
    const c: Contract = { n: this.last = Math.max(this.last, ...this.contracts.map((x) => x.n)) + 1, kind: o.kind, parent, title: o.title.trim(), account: o.account.trim(), versions: [], state: "draft", sign: null, signedVersion: null,
      active_from: null, notice_given: null, terminated: null, obligations: [], hold: null, files: [], history: [] };
    c.versions.push({ v: 1, clauses, terms: { ...o.terms }, hash: this.hashOf(c, clauses, o.terms, 1), at: this.today(), by: who });
    this.contracts.push(c); this.note(c, who, "drafted");
    return { ok: true, id: String(c.n) };
  }
  /** Clauses of the current version whose wording has moved on in the library. */
  oldClauses(n: number): string[] {
    const c = this.contract(n); if (!c) return [];
    return this.current(c).clauses.filter((x) => (this.clauses.find((l) => l.id === x.id)?.versions.at(-1)?.v ?? x.v) > x.v).map((x) => x.id);
  }
  /** A new version (changed clauses or terms). The wording of every clause stays exactly as it was unless clauses are given, which takes
   *  their newest wording from the library: a change of value or date never changes a word by itself. Never on a signed or held contract; a version out for signature is replaced and its request cancelled. */
  revise(n: number, o: { clauses?: string[]; terms?: Partial<Terms> }, who: string): CtRes {
    const c = this.contract(n);
    if (!c) return { ok: false, why: "ct_why_missing" };
    if (this.held(c)) return { ok: false, why: "ct_why_held" };
    this.settle(n);
    if (!["draft", "out_for_signature"].includes(c.state)) return { ok: false, why: "ct_why_signed" };
    const cur = this.current(c), terms = { ...cur.terms, ...(o.terms ?? {}) }, tp = this.termsProblem(terms);
    if (tp) return { ok: false, why: tp };
    const clauses = o.clauses ? this.build(o.clauses) : cur.clauses.map((x) => ({ ...x }));
    if (!clauses || !clauses.length) return { ok: false, why: "ct_why_clause" };
    const v = cur.v + 1;
    if (c.state === "out_for_signature" && c.sign) { this.signer.cancel(c.sign, who); c.sign = null; c.state = "draft"; this.note(c, who, "request_cancelled"); }
    c.versions.push({ v, clauses, terms, hash: this.hashOf(c, clauses, terms, v), at: this.today(), by: who });
    this.note(c, who, "version", String(v));
    return { ok: true, id: String(n) };
  }
  /** Sends the current version to be signed through LynkFiles. */
  send(n: number, signers: string[], level: SignLevel, who: string, order = "in_order"): CtRes {
    const c = this.contract(n);
    if (!c) return { ok: false, why: "ct_why_missing" };
    if (this.held(c)) return { ok: false, why: "ct_why_held" };
    if (c.state !== "draft") return { ok: false, why: c.state === "out_for_signature" ? "ct_why_twice" : "ct_why_signed" };
    if (c.parent !== null && this.contract(c.parent)?.state !== "active") return { ok: false, why: "ct_why_master_active" };
    const v = this.current(c), r = this.signer.request({ doc: `contract:${c.n}`, version: v.v, hash: v.hash, signers, level, order, by: who });
    if (!r.ok) return { ok: false, why: r.why ?? "sg_why_signers" };
    c.sign = r.id!; c.state = "out_for_signature"; this.note(c, who, "sent", String(v.v));
    return { ok: true, id: String(n) };
  }
  /** Looks at the signing request: once signed in full on the current version, the contract is in force from the day the
   *  last signature counted, whatever day it is looked at. Under legal hold nothing changes until the hold is lifted. */
  settle(n: number): string {
    const c = this.contract(n);
    if (!c || c.state !== "out_for_signature" || !c.sign || this.held(c)) return c?.state ?? "";
    const r = this.signer.req(c.sign)!, s = this.signer.state(r), v = this.current(c);
    if (s === "completed" && this.signer.complete(c.sign, v.hash)) {
      c.state = "active"; c.signedVersion = v.v; c.active_from = this.signer.signedOn(c.sign) ?? this.today(); this.note(c, "system", "signed", String(v.v));
    } else if (["declined", "expired", "cancelled"].includes(s)) { c.state = "draft"; c.sign = null; this.note(c, "system", s); }
    return c.state;
  }
  private amendments(n: number): Contract[] {
    return this.contracts.filter((x) => x.parent === n && x.kind === "amendment" && x.signedVersion !== null).sort((x, y) => (x.active_from ?? "").localeCompare(y.active_from ?? "") || x.n - y.n);
  }
  /** The terms in force: the master's signed terms with its signed amendments applied in order. An automatic renewal moves the end of the
   *  terms it renewed; an amendment signed after it says its own end. */
  inForce(n: number): Terms | null {
    const c = this.contract(n);
    if (!c || c.signedVersion === null) return null;
    let t = { ...c.versions[c.signedVersion - 1]!.terms };
    const signed = this.amendments(n), before = signed.filter((a) => !c.terms_end || !c.renewed_with || c.renewed_with.includes(a.n)), after = signed.filter((a) => !before.includes(a));
    const take = (a: Contract): void => {
      const at = a.versions[a.signedVersion! - 1]!.terms;
      t = { ...t, end: at.end, value: at.value, currency: at.currency, renewal: at.renewal, notice_days: at.notice_days, term_months: at.term_months };
    };
    before.forEach(take);
    if (c.terms_end) t.end = c.terms_end;
    after.forEach(take);
    return t;
  }

  // ---- obligations ---------------------------------------------------------------------------------------------------------------
  addObligation(n: number, o: { party: string; text: string; first: string; every_months: number; owner: string }, who: string): CtRes {
    const c = this.contract(n);
    if (!c) return { ok: false, why: "ct_why_missing" };
    if (this.held(c)) return { ok: false, why: "ct_why_held" };
    if (!CT.obligation_parties.includes(o.party) || !o.text.trim()) return { ok: false, why: "ct_why_obligation" };
    if (!ctDayOk(o.first) || !Number.isInteger(o.every_months) || o.every_months < 0) return { ok: false, why: "ct_why_dates" };
    c.obligations.push({ n: c.obligations.length + 1, party: o.party as "us" | "them", text: o.text.trim(), first: o.first, every_months: o.every_months, owner: o.owner.trim(), done: [] });
    this.note(c, who, "obligation", o.text.trim());
    return { ok: true, id: String(n) };
  }
  /** Every date an obligation falls due up to a day (one date when it does not repeat), while the contract is in force:
   *  nothing falls due after the end of the term or after the day the contract was ended early. */
  dates(c: Contract, o: Obligation, until: string): string[] {
    const end = this.inForce(c.parent ?? c.n)?.end ?? until, stop = c.terminated ?? (c.parent !== null ? this.contract(c.parent)?.terminated : null) ?? until;
    const last = [until, end, stop].sort()[0]!, out: string[] = [];
    for (let k = 0, d = o.first; d <= last; k++, d = ctAddMonths(o.first, k * o.every_months)) { out.push(d); if (o.every_months === 0) break; }
    return out;
  }
  /** Obligations due on or before a day and not done yet. */
  overdue(n: number, day = this.today()): { obligation: number; due: string }[] {
    const c = this.contract(n);
    if (!c) return [];
    return c.obligations.flatMap((o) => this.dates(c, o, day).filter((d) => d < day && !o.done.includes(d)).map((due) => ({ obligation: o.n, due })));
  }
  markDone(n: number, obligation: number, due: string, who: string): CtRes {
    const c = this.contract(n), o = c?.obligations.find((x) => x.n === obligation);
    if (!c || !o) return { ok: false, why: "ct_why_missing" };
    if (this.held(c)) return { ok: false, why: "ct_why_held" };
    if (!this.dates(c, o, due).includes(due)) return { ok: false, why: "ct_why_dates" };
    if (!o.done.includes(due)) { o.done.push(due); this.note(c, who, "obligation_done", due); }
    return { ok: true, id: String(n) };
  }

  // ---- renewal ---------------------------------------------------------------------------------------------------------------------
  /** The last day notice can be given: notice_days before the end. */
  noticeBy(n: number): string | null { const t = this.inForce(n); return t ? ctAddDays(t.end, -t.notice_days) : null; }
  /** Alerts due on a day: the register's days before the notice deadline that the day has reached (the nearest one). */
  alert(n: number, day = this.today()): number | null {
    const c = this.contract(n), by = this.noticeBy(n);
    if (!c || !by || c.state !== "active" || c.notice_given || day > by) return null;
    const left = Math.round((Date.parse(by) - Date.parse(day)) / 864e5), hit = CT.alert_days.filter((a) => left <= a);
    return hit.length ? Math.min(...hit) : null;
  }
  giveNotice(n: number, who: string): CtRes {
    const c = this.contract(n), by = this.noticeBy(n);
    if (!c || !by) return { ok: false, why: "ct_why_missing" };
    if (this.held(c)) return { ok: false, why: "ct_why_held" };
    if (c.state !== "active") return { ok: false, why: "ct_why_state" };
    if (c.notice_given) return { ok: true, id: String(n) };
    if (this.today() > by) return { ok: false, why: "ct_why_notice_late" };
    c.notice_given = this.today(); this.note(c, who, "notice");
    return { ok: true, id: String(n) };
  }
  /** At the end of the term: an automatic renewal without notice extends the term; otherwise the contract expires. Run each day.
   *  A held contract is left exactly as it is and caught up the first day after its hold is lifted. */
  tick(day = this.today()): { renewed: number[]; expired: number[]; held: number[] } {
    const renewed: number[] = [], expired: number[] = [], held: number[] = [];
    for (const c of this.contracts.filter((x) => x.kind === "master" && x.state === "active")) {
      if (this.held(c)) { held.push(c.n); continue; }
      for (let t = this.inForce(c.n)!; day > t.end; t = this.inForce(c.n)!) {
        if (t.renewal === "auto" && !c.notice_given) { c.terms_end = ctNextEnd(t.end, t.term_months); c.renewed_with = this.amendments(c.n).map((a) => a.n); this.note(c, "system", "renewed", c.terms_end); renewed.push(c.n); }
        else { c.state = "expired"; this.note(c, "system", "expired"); expired.push(c.n); break; }
      }
    }
    return { renewed, expired, held };
  }
  terminate(n: number, who: string, reason: string): CtRes {
    const c = this.contract(n);
    if (!c) return { ok: false, why: "ct_why_missing" };
    if (this.held(c)) return { ok: false, why: "ct_why_held" };
    if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    if (c.state !== "active") return { ok: false, why: "ct_why_state" };
    c.state = "terminated"; c.terminated = this.today(); this.note(c, who, "terminated", reason.trim());
    return { ok: true, id: String(n) };
  }
  /** Only a draft never sent, and never under hold, may be deleted; everything signed is kept. */
  remove(n: number, who: string): CtRes {
    const c = this.contract(n);
    if (!c) return { ok: false, why: "ct_why_missing" };
    if (this.held(c)) return { ok: false, why: "ct_why_held" };
    if (c.state !== "draft" || c.history.some((h) => h.what === "sent")) return { ok: false, why: "ct_why_keep" };
    this.contracts = this.contracts.filter((x) => x !== c); void who;
    return { ok: true, id: String(n) };
  }
  attach(n: number, doc: string, who: string): CtRes {
    const c = this.contract(n);
    if (!c) return { ok: false, why: "ct_why_missing" };
    if (this.held(c)) return { ok: false, why: "ct_why_held" };
    if (!doc.trim()) return { ok: false, why: "ct_why_doc" };
    if (!c.files.includes(doc.trim())) { c.files.push(doc.trim()); this.note(c, who, "file", doc.trim()); }
    return { ok: true, id: String(n) };
  }

  // ---- legal hold ------------------------------------------------------------------------------------------------------------------
  setHold(n: number, who: string, reason: string): CtRes {
    const c = this.contract(n);
    if (!c) return { ok: false, why: "ct_why_missing" };
    if (!CT.hold_roles.includes(this.role(who))) return { ok: false, why: "ct_why_hold_role" };
    if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    if (c.hold) return { ok: true, id: String(n) };
    c.hold = { by: who, reason: reason.trim(), at: this.today() }; this.note(c, who, "hold_set", reason.trim());
    return { ok: true, id: String(n) };
  }
  liftHold(n: number, who: string, reason: string): CtRes {
    const c = this.contract(n);
    if (!c || !c.hold) return { ok: false, why: "ct_why_missing" };
    if (!CT.hold_roles.includes(this.role(who))) return { ok: false, why: "ct_why_hold_role" };
    if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    c.hold = null; this.note(c, who, "hold_lifted", reason.trim());
    return { ok: true, id: String(n) };
  }

  // ---- the doors -----------------------------------------------------------------------------------------------------------------
  /** A customer's contracts for LynkCRM and LynkInv: frozen copies, read here and never changed there. */
  statusFor(account: string): readonly ContractCopy[] {
    return Object.freeze(this.contracts.filter((c) => c.account === account).map((c) => {
      const t = (c.kind === "master" ? this.inForce(c.n) : null) ?? this.current(c).terms;
      return Object.freeze({ n: c.n, title: c.title, kind: c.kind, state: c.state, end: t.end, value: t.value, currency: t.currency, held: this.held(c) });
    }));
  }
}
