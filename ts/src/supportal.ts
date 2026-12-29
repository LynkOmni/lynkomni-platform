/** LynkStock's supplier portal (enterprise step 7, Johnny's STK-01B; requirement PRC-001; rules in catalog/sourcing.v1.json portal,
 *  read through ts/src/sourcing.generated.ts). A supplier's people sign in with their own LynkOmni account: they register their company
 *  themselves (walk-up) or are invited by the business, send the evidence for each due diligence check and their certificates (new or
 *  renewed), answer the sourcing events they were invited to with sealed bids (replaced until the closing day), learn only their own
 *  outcome, confirm their release orders with a ship day and see their own scorecard. What a supplier sends joins LynkStock's sourcing
 *  engine (ts/src/sourcelive.ts, handed in) only when an owner or a manager accepts it, through the engine's own checks. A supplier
 *  sees nothing of any other supplier: every page is a frozen copy read for that supplier alone. Every view and action is logged,
 *  refusals included. Days are YYYY-MM-DD; money is whole minor units, quantities whole thousandths. */
import { SOURCING } from "./sourcing.generated.js";
import type { BidLine, CertKind, Criterion, LiveSourcing, RegCheck, SrcDetail, Standing } from "./sourcelive.js";
import { bankKey } from "./suplive.js";
import type { SupBank } from "./suplive.js";

export type SuRole = keyof typeof SOURCING.portal.roles;
export type SuRight = (typeof SOURCING.portal.roles)[SuRole][number];
export interface SuRes { ok: boolean; why?: string; id?: string }
export interface SuPerson { id: string; account: string; reg: string; role: SuRole; state: "invited" | "active" | "removed"; invitedBy: string; invited: string; joined: string | null }
export interface SuCert { kind: CertKind; number: string; expires: string }
export interface SuSubmission {
  id: string; reg: string; person: string; kind: "evidence" | "certificate" | "detail"; check: RegCheck | null; cert: SuCert | null; ref: string; day: string;
  /** A change of the supplier's own details, always shortened: never a whole account number. */
  detail?: { field: SrcDetail; from: string; to: string };
  state: "waiting" | "accepted" | "turned_down"; by: string | null; answer: string;
}
export interface SuConfirm { release: string; reg: string; person: string; day: string; shipBy: string; late: boolean }
export interface SuLog { day: string; person: string; reg: string; what: string; ref: string; ok: boolean }
export type SuOutcome = "open" | "closed" | "waiting" | "won" | "not_won" | "cancelled";
/** One supplier's portal as its people see it: frozen copies read from the sourcing engine for this supplier alone. */
export interface SuView {
  reg: string; name: string; currency: string; standing: Standing; validUntil: string | null; missing: readonly RegCheck[];
  checks: readonly { check: RegCheck; day: string }[];
  certs: readonly { kind: CertKind; number: string; expires: string; state: "valid" | "expiring" | "expired" }[];
  submissions: readonly SuSubmission[];
  invitations: readonly { id: string; title: string; kind: string; closes: string; outcome: SuOutcome; lines: readonly { sku: string; qty: number; unit: string }[]; priceWeight: number; criteria: readonly Criterion[]; mine: { version: number; at: string; fingerprint: string; prices: readonly number[]; note: string } | null }[];
  agreements: readonly { id: string; kind: string; from: string; to: string; version: number; cap: number | null; used: number; lines: readonly { sku: string; price: number; unit: string }[] }[];
  releases: readonly { id: string; agreement: string; day: string; due: string; value: number; lines: readonly { sku: string; qty: number; price: number }[]; received: readonly { day: string; good: number; bad: number }[]; confirmed: { day: string; shipBy: string; late: boolean } | null }[];
  scorecard: { on_time: number; quality: number; response: number; overall: number; deliveries: number } | null;
  people: readonly { id: string; account: string; role: SuRole; state: string }[];
  /** The supplier's own details as the business has them; the account only by its holder and last four signs. */
  details?: Readonly<Record<SrcDetail, string>>;
}

const suDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const suGap = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

const suShown = (field: SrcDetail, v: string | SupBank | null): string => { if (field !== "bank") return String(v ?? ""); const k = bankKey(v as SupBank | null); return k ? `${(v as SupBank).holder} · …${k.slice(-4)}` : ""; };

export class LiveSupplierPortal {
  people: SuPerson[] = []; submissions: SuSubmission[] = []; confirms: SuConfirm[] = []; log: SuLog[] = [];
  /** Each supplier's own copy of the bid it last sent through the portal: shown only to that supplier's people, never to the business
   *  before opening. A bid sent another way shows its receipt only (its prices stay sealed in the engine). */
  private copies = new Map<string, { prices: number[]; note: string }>();
  /** What was typed in a waiting change; forgotten once it is decided. */
  private asked = new Map<string, { value: string | SupBank; change: string | null }>();
  private n = 0;
  /** LynkStock's sourcing engine, handed in: registrations, events, sealed bids, agreements and release orders live there. */
  constructor(readonly src: LiveSourcing) {}
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  private today = (): string => this.src.today();
  /** The business's own people who accept what suppliers send: an owner or a manager (anyone, when the business lists no team). */
  private staff = (by: string): boolean => {
    if (by.startsWith("portal:") || this.people.some((p) => p.id === by)) return false;
    return !this.src.people.length || (SOURCING.portal.staff_roles as readonly string[]).includes(this.src.people.find((p) => p.id === by)?.role ?? "");
  };
  person = (id: string): SuPerson | undefined => this.people.find((p) => p.id === id);
  private note(person: string, reg: string, what: string, ref: string, ok: boolean): void { this.log.push({ day: this.today(), person, reg, what, ref, ok }); }
  /** May this person do this for this supplier? Every answer, yes or no, is logged. */
  private may(person: string, reg: string, right: SuRight, what: string, ref: string): SuRes {
    const p = this.person(person);
    const why = !p || p.state !== "active" ? "su_why_not_in" : p.reg !== reg ? "su_why_not_yours" : !(SOURCING.portal.roles[p.role] as readonly string[]).includes(right) ? "su_why_role" : "";
    this.note(person, reg, what, ref, !why);
    return why ? { ok: false, why } : { ok: true };
  }

  /** The same check for the supplier account (catalogues, ship notices, invoices, auctions); logged like any other. */
  allowed(person: string, reg: string, right: SuRight, what: string, ref: string): SuRes { return this.may(person, reg, right, what, ref); }
  /** May this person of the business decide on what suppliers send? A refusal is logged. */
  staffMay(by: string, reg: string, what: string, ref: string): boolean { const ok = this.staff(by); this.note(by, reg, what, ref, ok); return ok; }

  // ---- people --------------------------------------------------------------------------------------------------------------------
  /** Walk-up registration: a person signs in with their account and registers their company through the engine's own checks; they
   *  become its supplier admin. The registration waits for the business's checks and an owner's or manager's approval like any other. */
  signUp(account: string, o: { name: string; legal_name: string; tax_id: string; country: string; currency: string; terms: number; bank: SupBank | null; categories: string[] }): SuRes {
    if (!account.trim()) return { ok: false, why: "su_why_fill" };
    const r = this.src.register(o, `portal:${account}`);
    if (!r.ok) { this.note(`portal:${account}`, "", "sign_up", o.name, false); return { ok: false, why: r.why ?? "su_why_state" }; }
    const id = this.id("SP");
    this.people.push({ id, account, reg: r.id!, role: "supplier_admin", state: "active", invitedBy: account, invited: this.today(), joined: this.today() });
    this.note(id, r.id!, "sign_up", o.name, true);
    return { ok: true, id };
  }
  /** The business, or a supplier admin of that supplier, invites a person (their LynkOmni account) with a role. */
  invite(by: string, account: string, reg: string, role: SuRole): SuRes {
    const r = this.src.reg(reg);
    if (!account.trim() || !(role in SOURCING.portal.roles)) return { ok: false, why: "su_why_fill" };
    if (!r || r.state === "rejected") return { ok: false, why: "su_why_supplier" };
    if (!this.staff(by)) {
      const admin = this.person(by);
      if (!admin || admin.state !== "active" || admin.reg !== r.id || admin.role !== "supplier_admin") { this.note(by, r.id, "invite", account, false); return { ok: false, why: "su_why_role" }; }
    }
    if (this.people.some((p) => p.account === account && p.reg === r.id && p.state !== "removed")) return { ok: false, why: "su_why_twice" };
    const id = this.id("SP");
    this.people.push({ id, account, reg: r.id, role, state: "invited", invitedBy: by, invited: this.today(), joined: null });
    this.note(by, r.id, "invite", account, true);
    return { ok: true, id };
  }
  /** The invited person signs in with the account the invitation named, within invite_days. */
  join(id: string, account: string): SuRes {
    const p = this.person(id);
    if (!p || p.state !== "invited") return { ok: false, why: "su_why_not_in" };
    if (p.account !== account) return { ok: false, why: "su_why_not_yours" };
    if (suGap(p.invited, this.today()) > SOURCING.portal.invite_days) return { ok: false, why: "su_why_expired" };
    p.state = "active"; p.joined = this.today(); this.note(id, p.reg, "join", account, true);
    return { ok: true, id };
  }
  /** The business, or the supplier's admin, changes a person's role or takes them off. Nobody changes their own. */
  setRole(by: string, id: string, role: SuRole | "removed"): SuRes {
    const p = this.person(id); if (!p) return { ok: false, why: "su_why_not_in" };
    if (by === id) return { ok: false, why: "su_why_own" };
    const admin = this.person(by);
    if (!this.staff(by) && !(admin?.state === "active" && admin.role === "supplier_admin" && admin.reg === p.reg)) { this.note(by, p.reg, "role", role, false); return { ok: false, why: "su_why_role" }; }
    if (role === "removed") p.state = "removed"; else p.role = role;
    this.note(by, p.reg, "role", role, true);
    return { ok: true, id };
  }
  /** The supplier a person works for, when they are in. */
  supplierOf(person: string): string | null { const p = this.person(person); return p?.state === "active" ? p.reg : null; }

  // ---- what a supplier sees ------------------------------------------------------------------------------------------------------
  view(person: string, reg: string): SuView | SuRes {
    const may = this.may(person, reg, "view", "view", reg); if (!may.ok) return may;
    const S = this.src, r = S.reg(reg)!, day = this.today();
    const certState = (c: SuCert): "valid" | "expiring" | "expired" => (c.expires < day ? "expired" : suGap(day, c.expires) <= SOURCING.certificates.warn_days ? "expiring" : "valid");
    const checks = (SOURCING.registration.checks as readonly RegCheck[]).filter((k) => r.checks[k]).map((k) => Object.freeze({ check: k, day: r.checks[k]!.at }));
    const invitations = S.events.filter((e) => e.invited.includes(r.id) && e.state !== "draft").map((e) => {
      const rc = S.receipts.find((x) => x.event === e.id && x.reg === r.id), copy = this.copies.get(`${e.id}/${r.id}`);
      const outcome: SuOutcome = e.state === "cancelled" ? "cancelled" : e.state === "awarded" ? (S.agreement(e.agreement ?? "")?.reg === r.id ? "won" : "not_won") : e.state === "opened" ? "waiting" : day > e.closes ? "closed" : "open";
      return Object.freeze({ id: e.id, title: e.title, kind: e.kind, closes: e.closes, outcome, lines: Object.freeze(e.lines.map((l) => Object.freeze({ ...l }))), priceWeight: e.priceWeight, criteria: Object.freeze(e.criteria.map((c) => Object.freeze({ ...c }))),
        mine: rc ? Object.freeze({ version: rc.version, at: rc.at, fingerprint: rc.fingerprint, prices: Object.freeze(copy ? [...copy.prices] : []), note: copy?.note ?? "" }) : null });
    });
    const mineAg = S.agreements.filter((a) => a.reg === r.id);
    const agreements = mineAg.map((a) => Object.freeze({ id: a.id, kind: a.kind, from: a.from, to: a.to, version: a.version, cap: a.cap, used: a.used, lines: Object.freeze(a.lines.map((l) => Object.freeze({ ...l }))) }));
    const releases = S.releases.filter((x) => mineAg.some((a) => a.id === x.agreement)).map((x) => {
      const c = this.confirms.find((y) => y.release === x.id);
      return Object.freeze({ id: x.id, agreement: x.agreement, day: x.day, due: x.due, value: x.value, lines: Object.freeze(x.lines.map((l) => Object.freeze({ ...l }))), received: Object.freeze(x.received.map((g) => Object.freeze({ ...g }))), confirmed: c ? Object.freeze({ day: c.day, shipBy: c.shipBy, late: c.late }) : null });
    });
    return Object.freeze({
      reg: r.id, name: r.name, currency: r.currency, standing: S.standing(r, day), validUntil: r.validUntil, missing: Object.freeze(S.missing(r)), checks: Object.freeze(checks),
      certs: Object.freeze(r.certs.map((c) => Object.freeze({ ...c, state: certState(c) }))), submissions: Object.freeze(this.submissions.filter((x) => x.reg === r.id).map((x) => Object.freeze({ ...x }))),
      invitations: Object.freeze(invitations), agreements: Object.freeze(agreements), releases: Object.freeze(releases), scorecard: S.scorecard(r.id),
      details: Object.freeze({ bank: suShown("bank", r.bank), legal_name: r.legal_name, tax_id: r.tax_id }),
      people: Object.freeze(this.people.filter((p) => p.reg === r.id && p.state !== "removed").map((p) => Object.freeze({ id: p.id, account: p.account, role: p.role, state: p.state }))),
    });
  }

  // ---- what a supplier sends ------------------------------------------------------------------------------------------------------
  /** Evidence for a due diligence check (a LynkFiles reference); it waits for the business. Screening is never sent by a supplier. */
  sendEvidence(person: string, reg: string, check: RegCheck, ref: string): SuRes {
    const may = this.may(person, reg, "documents", "evidence", check); if (!may.ok) return may;
    if (!(SOURCING.registration.checks as readonly string[]).includes(check) || check === "screening") return { ok: false, why: "su_why_check" };
    if (!ref.trim()) return { ok: false, why: "su_why_evidence" };
    if (this.src.reg(reg)!.state === "rejected") return { ok: false, why: "su_why_supplier" };
    return this.queue({ reg, person, kind: "evidence", check, cert: null, ref: ref.trim() });
  }
  /** A certificate, new or renewed, with its LynkFiles reference; it waits for the business. An expired one is not sent. */
  sendCertificate(person: string, reg: string, cert: SuCert, ref: string): SuRes {
    const may = this.may(person, reg, "documents", "certificate", cert.number); if (!may.ok) return may;
    if (!(SOURCING.certificates.kinds as readonly string[]).includes(cert.kind)) return { ok: false, why: "su_why_cert_kind" };
    if (!cert.number.trim()) return { ok: false, why: "su_why_cert_number" };
    if (!suDayOk(cert.expires)) return { ok: false, why: "su_why_date" };
    if (cert.expires < this.today()) return { ok: false, why: "su_why_cert_expired" };
    if (!ref.trim()) return { ok: false, why: "su_why_evidence" };
    return this.queue({ reg, person, kind: "certificate", check: null, cert: { kind: cert.kind, number: cert.number.trim(), expires: cert.expires }, ref: ref.trim() });
  }
  /** The supplier admin asks to change its own bank details, legal name or tax number, after the step-up card. It waits for the business. */
  sendDetail(person: string, reg: string, field: SrcDetail, value: string | SupBank, ref: string, stepped: boolean): SuRes {
    const may = this.may(person, reg, "register", "detail", field); if (!may.ok) return may;
    if (!(SOURCING.portal.details as readonly string[]).includes(field)) return { ok: false, why: "su_why_fill" };
    if (this.submissions.some((x) => x.reg === reg && x.state === "waiting" && x.detail?.field === field)) return { ok: false, why: "su_why_state" };
    const bad = this.src.detailProblem(field, value); if (bad) return { ok: false, why: bad };
    if ((SOURCING.portal.detail_needs_letter as readonly string[]).includes(field) && !ref.trim()) return { ok: false, why: "su_why_evidence" };
    if (!stepped) return { ok: false, why: "step_up" };
    const r = this.src.askDetail(reg, field, value, `portal:${person}`); if (!r.ok) return { ok: false, why: r.why ?? "su_why_state" };
    const q = this.queue({ reg, person, kind: "detail", check: null, cert: null, ref: ref.trim(), detail: { field, from: suShown(field, this.src.reg(reg)![field]), to: suShown(field, value) } });
    this.asked.set(q.id!, { value, change: r.id ?? null }); return q;
  }
  private queue(o: { detail?: SuSubmission["detail"]; reg: string; person: string; kind: "evidence" | "certificate" | "detail"; check: RegCheck | null; cert: SuCert | null; ref: string }): SuRes {
    const id = this.id("SUB");
    this.submissions.push({ id, ...o, day: this.today(), state: "waiting", by: null, answer: "" });
    return { ok: true, id };
  }
  /** What waits for the business. */
  waiting(): SuSubmission[] { return this.submissions.filter((x) => x.state === "waiting"); }
  /** An owner or a manager accepts (the engine's own tick or addCertificate) or turns down with a reason the supplier sees. */
  decide(by: string, id: string, yes: boolean, reason = ""): SuRes {
    const s = this.submissions.find((x) => x.id === id); if (!s || s.state !== "waiting") return { ok: false, why: "su_why_state" };
    if (!this.staff(by)) { this.note(by, s.reg, "decide", id, false); return { ok: false, why: "su_why_staff" }; }
    if (!yes) {
      if (!reason.trim()) return { ok: false, why: "su_why_reason" };
      if (s.detail) { const a = this.asked.get(id)!, d = this.src.decideDetail(s.reg, a.change, s.detail.field, a.value, false, by, reason); if (!d.ok) return { ok: false, why: d.why ?? "su_why_state" }; this.asked.delete(id); }
      s.state = "turned_down"; s.by = by; s.answer = reason.trim(); this.note(by, s.reg, "turn_down", id, true); return { ok: true, id };
    }
    const r = s.detail ? this.src.decideDetail(s.reg, this.asked.get(id)!.change, s.detail.field, this.asked.get(id)!.value, true, by) : s.kind === "evidence" ? this.src.tick(s.reg, s.check!, s.ref, by) : this.src.addCertificate(s.reg, s.cert!);
    if (!r.ok) return { ok: false, why: r.why ?? "su_why_state" };
    this.asked.delete(id); s.state = "accepted"; s.by = by; this.note(by, s.reg, "accept", id, true);
    return { ok: true, id };
  }

  // ---- bids and release orders --------------------------------------------------------------------------------------------------
  /** A sealed bid (one price per line, whole minor units per unit) through the engine: replaced until the closing day, the last
   *  counts; the supplier keeps its own copy. Returns the receipt's fingerprint. */
  bid(person: string, reg: string, event: string, prices: number[], note = ""): SuRes {
    const may = this.may(person, reg, "bid", "bid", event); if (!may.ok) return may;
    const lines: BidLine[] = prices.map((price) => ({ price }));
    const r = this.src.bid(event, reg, lines, note.trim());
    if (!r.ok) return { ok: false, why: r.why ?? "su_why_state" };
    this.copies.set(`${event}/${reg}`, { prices: [...prices], note: note.trim() });
    return { ok: true, id: r.id };
  }
  /** Confirms a release order with the day it will ship; a day after the due day is shown as late, never refused. May be changed. */
  confirmRelease(person: string, reg: string, release: string, shipBy: string): SuRes {
    const may = this.may(person, reg, "confirm", "confirm", release); if (!may.ok) return may;
    const x = this.src.releases.find((y) => y.id === release);
    if (!x || this.src.agreement(x.agreement)?.reg !== reg) return { ok: false, why: "su_why_not_yours" };
    if (!suDayOk(shipBy) || shipBy < x.day) return { ok: false, why: "su_why_date" };
    this.confirms = this.confirms.filter((c) => c.release !== release).concat({ release, reg, person, day: this.today(), shipBy, late: shipBy > x.due });
    return { ok: true, id: release };
  }
  /** The business's view of confirmations (late ones first). */
  confirmations(): SuConfirm[] { return [...this.confirms].sort((a, b) => Number(b.late) - Number(a.late) || a.release.localeCompare(b.release)); }
}

