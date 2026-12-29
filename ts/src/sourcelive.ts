/** LynkStock's sourcing (enterprise step 4c; catalog/requirements.v1.json PRC-001, PRC-002, PRC-003 and PRC-005; rules in
 *  catalog/sourcing.v1.json; Johnny's STK-01). Supplier registrations with their due diligence checks, screening and certificates;
 *  sourcing events with sealed bids, opening by two people, evaluation and an award approved by a second person; purchase
 *  agreements (contracts, frameworks and blanket orders) with release orders, change orders and renewal alerts; the catalogue of
 *  agreed prices; spend, concentration and supplier scorecards. It works on its own: when the business keeps LynkAcc's supplier
 *  list, an approved registration joins it through LiveSuppliers (add, then approve by the same approver), and nothing else is
 *  written there. Money is whole minor units, quantities whole thousandths, weights, scores and shares whole basis points. */
import { SOURCING } from "./sourcing.generated.js";
import { mulDiv } from "./books.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { bankProblem, taxIdProblem } from "./suplive.js";
import type { SupBank, LiveSuppliers } from "./suplive.js";

export interface SrcRes { ok: boolean; why?: string; id?: string; value?: number }
export interface SrcPerson { id: string; role: string }
/** What a supplier may ask to change about itself. */
export type SrcDetail = "bank" | "legal_name" | "tax_id";
export type RegCheck = (typeof SOURCING.registration.checks)[number];
export type CertKind = (typeof SOURCING.certificates.kinds)[number];
export type EventKind = (typeof SOURCING.events.kinds)[number];
export type AgreementKind = (typeof SOURCING.agreements.kinds)[number];
export type EventState = (typeof SOURCING.events.states)[number];
export type Standing = "pending" | "approved" | "revalidate" | "certificate_expired" | "held" | "review" | "rejected";

export interface Certificate { kind: CertKind; number: string; expires: string }
export interface Registration {
  id: string; name: string; legal_name: string; tax_id: string; country: string; currency: string; terms: number; bank: SupBank | null; categories: string[];
  by: string; at: string; checks: Partial<Record<RegCheck, { ref: string; by: string; at: string }>>; certs: Certificate[];
  screening: "not_asked" | "pending" | "clear" | "possible_match" | "reviewed"; screeningTicket: string | null; review: { by: string; reason: string } | null;
  state: "pending" | "approved" | "rejected"; approvedBy: string | null; validUntil: string | null; supplierId: string | null;
}
export interface EventLine { sku: string; qty: number; unit: string }
export interface Criterion { key: string; weight: number }
export interface SourcingEvent {
  id: string; title: string; kind: EventKind; lines: EventLine[]; closes: string; priceWeight: number; criteria: Criterion[];
  by: string; state: EventState; invited: string[]; opener: string | null; witness: string | null; openedAt: string | null;
  conflicts: Record<string, string[]>; scores: { evaluator: string; reg: string; key: string; score: number }[];
  recommended: { reg: string; by: string; reason: string } | null; awardedBy: string | null; agreement: string | null; cancelWhy: string;
}
/** What anybody may see of a bid before opening: who sent it, when, which version and its fingerprint. Never a price. */
export interface BidReceipt { event: string; reg: string; at: string; version: number; fingerprint: string }
export interface BidLine { price: number }
export interface AgreementLine { sku: string; price: number; unit: string }
export interface Agreement {
  id: string; kind: AgreementKind; reg: string; lines: AgreementLine[]; from: string; to: string; cap: number | null; used: number;
  version: number; event: string | null; by: string; approvedBy: string;
}
export interface Release { id: string; agreement: string; version: number; lines: { sku: string; qty: number; price: number }[]; value: number; day: string; due: string; by: string; received: { day: string; good: number; bad: number }[] }
export interface ChangeOrder { id: string; agreement: string; field: "price" | "to" | "cap"; sku: string; value: number | string | null; by: string; reason: string; state: "waiting" | "approved" | "rejected"; decidedBy: string | null }
export interface Ranked { reg: string; total: number; price: number; points: number; pricePoints: number; criteriaPoints: Record<string, number> }

/** The screening partner's door (providers/registry.v1.json supplier_screening; the Python reference is
 *  services/sourcing_partners.py). The answer is written by the cloud alone through LiveSourcing.screeningAnswer. */
export interface Screening { start(requestId: string, country: string, fingerprint: string): { ok: boolean; state?: string; reason?: string } }
/** SANDBOX: takes the request and answers "pending"; it never claims a result. */
export class SandboxScreening implements Screening {
  asked: string[] = [];
  start(requestId: string, country: string, fingerprint: string): { ok: boolean; state?: string; reason?: string } {
    if (!requestId || !fingerprint) return { ok: false, reason: "request_needed" };
    if (!/^[A-Z]{2}$/.test(country)) return { ok: false, reason: "country_needed" };
    this.asked.push(requestId); return { ok: true, state: "pending" };
  }
}

export const srcDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const srcDays = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
/** The same day a number of months later (the last day of the month where that day does not exist). */
export function srcAddMonths(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const t = (m - 1) + months, ny = y + Math.floor(t / 12), nm = ((t % 12) + 12) % 12, last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
const fp = (x: unknown): string => shaHex(sha256(shaUtf8(JSON.stringify(x)))).slice(0, 16);

export class LiveSourcing {
  regs: Registration[] = []; events: SourcingEvent[] = []; agreements: Agreement[] = []; releases: Release[] = []; changes: ChangeOrder[] = [];
  receipts: BidReceipt[] = [];
  /** Sealed bids, kept apart: read only through bids() once the event is opened. */
  private sealed = new Map<string, { lines: BidLine[]; note: string }>();
  people: readonly SrcPerson[] = [];
  screening: Screening = new SandboxScreening();
  /** LynkAcc's supplier list, when the business keeps one; sourcing works without it. */
  sups: LiveSuppliers | null = null;
  /** Held by its own answer to a stop question (ts/src/fairlive.ts), when the business asks them. */
  hold: ((reg: string) => boolean) | null = null;
  constructor(public today: () => string) {}
  private role = (who: string): string => this.people.find((p) => p.id === who)?.role ?? "";
  private boss = (who: string): boolean => !this.people.length || ["owner", "manager"].includes(this.role(who));
  private mayDecide(who: string, asker: string): string | null { return who === asker ? "so_why_own" : this.boss(who) ? null : "so_why_role"; }
  reg = (key: string): Registration | undefined => this.regs.find((r) => r.id === key || r.name.toLowerCase() === key.trim().toLowerCase());
  event = (id: string): SourcingEvent | undefined => this.events.find((e) => e.id === id);
  agreement = (id: string): Agreement | undefined => this.agreements.find((a) => a.id === id);

  // ---- registration and due diligence (PRC-001) --------------------------------------------------------------------------------
  register(o: { name: string; legal_name: string; tax_id: string; country: string; currency: string; terms: number; bank: SupBank | null; categories: string[] }, by: string): SrcRes {
    const name = o.name.trim();
    if (!name || !o.legal_name.trim()) return { ok: false, why: "sp_why_name" };
    if (this.reg(name)) return { ok: false, why: "sp_why_twice" };
    const bad = taxIdProblem(o.tax_id) ?? bankProblem(o.bank) ?? (/^[A-Z]{2}$/.test(o.country) ? null : "sp_why_country") ?? (/^[A-Z]{3}$/.test(o.currency) ? null : "sp_why_currency")
      ?? (Number.isInteger(o.terms) && o.terms >= 0 && o.terms <= 365 ? null : "sp_why_terms");
    if (bad) return { ok: false, why: bad };
    const id = `REG-${1000 + this.regs.length + 1}`;
    this.regs.push({ id, name, legal_name: o.legal_name.trim(), tax_id: o.tax_id.trim(), country: o.country, currency: o.currency, terms: o.terms, bank: o.bank, categories: o.categories.map((c) => c.trim()).filter(Boolean),
      by, at: this.today(), checks: {}, certs: [], screening: "not_asked", screeningTicket: null, review: null, state: "pending", approvedBy: null, validUntil: null, supplierId: null });
    return { ok: true, id };
  }
  /** Ticks a due diligence check with its evidence (a LynkFiles reference). Screening is never ticked by hand here. */
  tick(id: string, check: RegCheck, ref: string, by: string): SrcRes {
    const r = this.reg(id); if (!r) return { ok: false, why: "acl_why_state" };
    if (!(SOURCING.registration.checks as readonly string[]).includes(check) || check === "screening") return { ok: false, why: "sr_why_check" };
    if (!ref.trim()) return { ok: false, why: "sr_why_evidence" };
    r.checks[check] = { ref: ref.trim(), by, at: this.today() }; return { ok: true };
  }
  /** Asks the screening partner; only its answer (screeningAnswer, written by the cloud) counts. */
  screen(id: string): SrcRes {
    const r = this.reg(id); if (!r || r.state !== "pending") return { ok: false, why: "acl_why_state" };
    const ticket = `SCR-${r.id}-${(r.screeningTicket ? Number(r.screeningTicket.split("-").pop()) : 0) + 1}`;
    const a = this.screening.start(ticket, r.country, fp({ n: r.legal_name, t: r.tax_id }));
    if (!a.ok) return { ok: false, why: "sr_why_screening_off" };
    r.screening = "pending"; r.screeningTicket = ticket; return { ok: true, id: ticket };
  }
  /** CLOUD ONLY: the screening partner's answer for a ticket. A repeated answer changes nothing. */
  screeningAnswer(ticket: string, result: "clear" | "possible_match"): SrcRes {
    const r = this.regs.find((x) => x.screeningTicket === ticket); if (!r || r.screening !== "pending") return { ok: false, why: "acl_why_state" };
    r.screening = result; if (result === "clear") r.checks.screening = { ref: ticket, by: "partner", at: this.today() };
    return { ok: true };
  }
  /** A possible match is reviewed by an owner with a reason; it is never an accusation. */
  reviewMatch(id: string, clear: boolean, reason: string, who: string): SrcRes {
    const r = this.reg(id); if (!r || r.screening !== "possible_match") return { ok: false, why: "acl_why_state" };
    if (this.people.length && this.role(who) !== "owner") return { ok: false, why: "sr_why_owner" };
    if (!reason.trim()) return { ok: false, why: "so_why_reason" };
    r.review = { by: who, reason: reason.trim() };
    if (clear) { r.screening = "reviewed"; r.checks.screening = { ref: r.screeningTicket ?? "", by: who, at: this.today() }; } else r.state = "rejected";
    return { ok: true };
  }
  addCertificate(id: string, c: Certificate): SrcRes {
    const r = this.reg(id); if (!r) return { ok: false, why: "acl_why_state" };
    if (!(SOURCING.certificates.kinds as readonly string[]).includes(c.kind)) return { ok: false, why: "sr_why_cert_kind" };
    if (!c.number.trim()) return { ok: false, why: "sr_why_cert_number" };
    if (!srcDayOk(c.expires)) return { ok: false, why: "acl_why_date" };
    r.certs = r.certs.filter((x) => !(x.kind === c.kind && x.number === c.number.trim())).concat({ kind: c.kind, number: c.number.trim(), expires: c.expires });
    return { ok: true };
  }
  expiredCerts = (r: Registration, day = this.today()): Certificate[] => r.certs.filter((c) => c.expires < day);
  expiringCerts = (r: Registration, day = this.today()): Certificate[] => r.certs.filter((c) => c.expires >= day && srcDays(day, c.expires) <= SOURCING.certificates.warn_days);
  missing = (r: Registration): RegCheck[] => (SOURCING.registration.required as readonly RegCheck[]).filter((k) => !r.checks[k]);
  /** Approves a registration: an owner or manager who did not register it, once every required check is done and no certificate
   *  has expired. It joins LynkAcc's supplier list when the business keeps one. */
  approve(id: string, who: string): SrcRes {
    const r = this.reg(id); if (!r || r.state !== "pending") return { ok: false, why: "acl_why_state" };
    const bad = this.mayDecide(who, r.by); if (bad) return { ok: false, why: bad };
    if (this.missing(r).length) return { ok: false, why: "sr_why_checks" };
    if (this.expiredCerts(r).length) return { ok: false, why: "sr_why_cert_expired" };
    if (this.sups) {
      const a = this.sups.add({ name: r.name, legal_name: r.legal_name, tax_id: r.tax_id, country: r.country, currency: r.currency, terms: r.terms, bank: r.bank }, r.by);
      if (!a.ok) return { ok: false, why: a.why ?? "acl_why_state" };
      const b = this.sups.approve(a.id!, who); if (!b.ok) return { ok: false, why: b.why ?? "acl_why_state" };
      r.supplierId = a.id!;
    }
    r.state = "approved"; r.approvedBy = who; r.validUntil = srcAddMonths(this.today(), SOURCING.registration.revalidate_months);
    return { ok: true, id: r.supplierId ?? r.id };
  }
  /** Why these details cannot be used, or null. */
  detailProblem(field: SrcDetail, value: string | SupBank): string | null { return field === "bank" ? bankProblem(value as SupBank) ?? ((value as SupBank).iban || (value as SupBank).account ? null : "sp_why_account") : field === "tax_id" ? taxIdProblem(String(value)) : String(value).trim() ? null : "sp_why_name"; }
  /** A supplier's own ask to change a detail. Where LynkAcc keeps the supplier, the change waits there too, so nothing is paid meanwhile. */
  askDetail(id: string, field: SrcDetail, value: string | SupBank, by: string): SrcRes {
    const r = this.reg(id); if (!r || r.state === "rejected") return { ok: false, why: "acl_why_state" };
    const bad = this.detailProblem(field, value); if (bad) return { ok: false, why: bad };
    return this.sups && r.supplierId ? this.sups.change(r.supplierId, field, value, by) : { ok: true };
  }
  /** The business's answer on it: the same person decides in both places, and the old details stay until yes. */
  decideDetail(id: string, change: string | null, field: SrcDetail, value: string | SupBank, yes: boolean, who: string, reason = ""): SrcRes {
    const r = this.reg(id); if (!r) return { ok: false, why: "acl_why_state" };
    const known = change ? this.sups?.changes.find((c) => c.id === change) : undefined;   // already answered in LynkAcc: only the same answer fits
    if (known && known.state !== "waiting" && (known.state === "approved") !== yes) return { ok: false, why: "acl_why_state" };
    if (change && known?.state === "waiting" && this.sups) { const d = this.sups.decide(change, yes, who, reason); if (!d.ok) return d; }
    if (yes) { if (field === "bank") r.bank = value as SupBank; else if (field === "tax_id") r.tax_id = String(value).trim(); else r.legal_name = String(value).trim(); }
    return { ok: true, id: r.id };
  }
  /** Revalidates an approved supplier: an owner or manager, with every required check in place and no expired certificate. */
  revalidate(id: string, who: string): SrcRes {
    const r = this.reg(id); if (!r || r.state !== "approved") return { ok: false, why: "acl_why_state" };
    if (!this.boss(who)) return { ok: false, why: "so_why_role" };
    if (this.missing(r).length) return { ok: false, why: "sr_why_checks" };
    if (this.expiredCerts(r).length) return { ok: false, why: "sr_why_cert_expired" };
    r.validUntil = srcAddMonths(this.today(), SOURCING.registration.revalidate_months); return { ok: true };
  }
  standing(r: Registration, day = this.today()): Standing {
    if (r.state === "rejected") return "rejected";
    if (r.state === "pending") return r.screening === "possible_match" ? "review" : "pending";
    if (this.expiredCerts(r, day).length) return "certificate_expired";
    if (r.validUntil && r.validUntil < day) return "revalidate";
    if (this.hold?.(r.id)) return "held";
    return "approved";
  }
  eligible = (key: string, day = this.today()): boolean => { const r = this.reg(key); return !!r && this.standing(r, day) === "approved"; };

  // ---- sourcing events, sealed bids, evaluation and award (PRC-002) ----------------------------------------------------------------
  createEvent(o: { title: string; kind: EventKind; lines: EventLine[]; closes: string; priceWeight: number; criteria: Criterion[] }, by: string): SrcRes {
    if (!o.title.trim()) return { ok: false, why: "sr_why_title" };
    if (!(SOURCING.events.kinds as readonly string[]).includes(o.kind) || o.kind === "auction") return { ok: false, why: "acl_why_state" };   // an auction is run by ts/src/supacclive.ts
    if (!o.lines.length || o.lines.some((l) => !l.sku.trim() || !Number.isInteger(l.qty) || l.qty <= 0)) return { ok: false, why: "sr_why_lines" };
    if (!srcDayOk(o.closes) || o.closes < this.today()) return { ok: false, why: "sr_why_closes" };
    const ws = [o.priceWeight, ...o.criteria.map((c) => c.weight)];
    if (ws.some((w) => !Number.isInteger(w) || w < 0) || ws.reduce((s, w) => s + w, 0) !== 10000 || o.priceWeight <= 0) return { ok: false, why: "sr_why_weights" };
    if (new Set(o.criteria.map((c) => c.key)).size !== o.criteria.length || o.criteria.some((c) => !c.key.trim())) return { ok: false, why: "sr_why_criteria" };
    const id = `RFQ-${1000 + this.events.length + 1}`;
    this.events.push({ id, title: o.title.trim(), kind: o.kind, lines: o.lines.map((l) => ({ ...l, sku: l.sku.trim() })), closes: o.closes, priceWeight: o.priceWeight, criteria: o.criteria.map((c) => ({ key: c.key.trim(), weight: c.weight })),
      by, state: "draft", invited: [], opener: null, witness: null, openedAt: null, conflicts: {}, scores: [], recommended: null, awardedBy: null, agreement: null, cancelWhy: "" });
    return { ok: true, id };
  }
  /** A closed auction's result (ts/src/supacclive.ts): every supplier's last bid, already open to the business, joins as an opened
   *  event on price alone, so the recommendation, the second person's approval and the agreement are the ordinary ones. */
  fromAuction(o: { title: string; lines: EventLine[]; day: string; invited: string[]; bids: { reg: string; lines: BidLine[]; at: string; version: number }[] }, by: string): SrcRes {
    if (!o.bids.length) return { ok: false, why: "acl_why_state" };
    const id = `RFQ-${1000 + this.events.length + 1}`;
    this.events.push({ id, title: o.title, kind: "auction", lines: o.lines.map((l) => ({ ...l })), closes: o.day, priceWeight: 10000, criteria: [], by, state: "opened", invited: [...o.invited], opener: by, witness: null, openedAt: this.today(),
      conflicts: {}, scores: [], recommended: null, awardedBy: null, agreement: null, cancelWhy: "" });
    for (const b of o.bids) {
      this.sealed.set(`${id}/${b.reg}`, { lines: b.lines.map((l) => ({ price: l.price })), note: "" });
      this.receipts.push({ event: id, reg: b.reg, at: b.at, version: b.version, fingerprint: fp({ e: id, r: b.reg, v: b.version, l: b.lines.map((l) => l.price), n: "" }) });
    }
    return { ok: true, id };
  }
  invite(id: string, reg: string): SrcRes {
    const e = this.event(id), r = this.reg(reg); if (!e || !r || e.state !== "draft") return { ok: false, why: "acl_why_state" };
    if (!this.eligible(r.id)) return { ok: false, why: "sr_why_not_eligible" };
    if (!e.invited.includes(r.id)) e.invited.push(r.id); return { ok: true };
  }
  publish(id: string, by: string): SrcRes {
    const e = this.event(id); if (!e || e.state !== "draft") return { ok: false, why: "acl_why_state" };
    if (e.invited.length < SOURCING.events.min_invited) return { ok: false, why: "sr_why_invite_more" };
    if (e.by !== by && !this.boss(by)) return { ok: false, why: "so_why_role" };
    e.state = "open"; return { ok: true };
  }
  /** A supplier's sealed bid: one price per line. It may be replaced until the closing day; only the last counts. */
  bid(id: string, reg: string, lines: BidLine[], note = "", day = this.today()): SrcRes {
    const e = this.event(id), r = this.reg(reg); if (!e || !r) return { ok: false, why: "acl_why_state" };
    if (e.state !== "open") return { ok: false, why: "sr_why_not_open" };
    if (!e.invited.includes(r.id)) return { ok: false, why: "sr_why_not_invited" };
    if (day > e.closes) return { ok: false, why: "sr_why_late" };
    if (lines.length !== e.lines.length || lines.some((l) => !Number.isInteger(l.price) || l.price <= 0)) return { ok: false, why: "sr_why_bid_lines" };
    const prev = this.receipts.find((x) => x.event === e.id && x.reg === r.id), version = (prev?.version ?? 0) + 1;
    this.sealed.set(`${e.id}/${r.id}`, { lines: lines.map((l) => ({ price: l.price })), note });
    const receipt = { event: e.id, reg: r.id, at: day, version, fingerprint: fp({ e: e.id, r: r.id, v: version, l: lines.map((l) => l.price), n: note }) };
    this.receipts = this.receipts.filter((x) => !(x.event === e.id && x.reg === r.id)).concat(receipt);
    return { ok: true, id: receipt.fingerprint };
  }
  received = (id: string): BidReceipt[] => this.receipts.filter((x) => x.event === id);
  /** Opens the bids after the closing day: an opener and a different witness, both on the team. Nothing is readable before. */
  open(id: string, opener: string, witness: string, day = this.today()): SrcRes {
    const e = this.event(id); if (!e || e.state !== "open") return { ok: false, why: "acl_why_state" };
    if (day <= e.closes) return { ok: false, why: "sr_why_not_closed" };
    if (opener === witness) return { ok: false, why: "sr_why_witness" };
    if (this.people.length && (!this.people.some((p) => p.id === opener) || !this.people.some((p) => p.id === witness))) return { ok: false, why: "so_why_role" };
    e.state = "opened"; e.opener = opener; e.witness = witness; e.openedAt = day; return { ok: true, value: this.received(id).length };
  }
  /** The bids with their prices, only once opened; before that, null for everybody. */
  bids(id: string): { reg: string; lines: BidLine[]; note: string; total: number; version: number }[] | null {
    const e = this.event(id); if (!e || !["opened", "awarded"].includes(e.state)) return null;
    return this.received(id).map((x) => { const b = this.sealed.get(`${id}/${x.reg}`)!; return { reg: x.reg, lines: b.lines, note: b.note, version: x.version, total: this.bidTotal(e, b.lines) }; });
  }
  private bidTotal = (e: SourcingEvent, lines: BidLine[]): number => e.lines.reduce((s, l, i) => s + mulDiv(l.qty, lines[i]!.price, 1000), 0);
  /** An evaluator names the suppliers they have a conflict with before scoring; they never score those. */
  declare(id: string, evaluator: string, conflictWith: string[]): SrcRes {
    const e = this.event(id); if (!e || !["opened"].includes(e.state)) return { ok: false, why: "acl_why_state" };
    // a conflict once said stays, and what the person had already scored for that supplier no longer counts
    const all = [...new Set([...(e.conflicts[evaluator] ?? []), ...conflictWith.map((k) => this.reg(k)?.id ?? k)])];
    e.conflicts[evaluator] = all; e.scores = e.scores.filter((s) => !(s.evaluator === evaluator && all.includes(s.reg))); return { ok: true };
  }
  score(id: string, evaluator: string, reg: string, key: string, score: number): SrcRes {
    const e = this.event(id), r = this.reg(reg); if (!e || !r || e.state !== "opened") return { ok: false, why: "acl_why_state" };
    if (!(evaluator in e.conflicts)) return { ok: false, why: "sr_why_declare" };
    if (e.conflicts[evaluator]!.includes(r.id)) return { ok: false, why: "sr_why_conflict" };
    if (!e.criteria.some((c) => c.key === key)) return { ok: false, why: "sr_why_criteria" };
    if (!Number.isInteger(score) || score < 0 || score > SOURCING.evaluation.score_max) return { ok: false, why: "sr_why_score" };
    if (!this.received(id).some((x) => x.reg === r.id)) return { ok: false, why: "acl_why_state" };
    e.scores = e.scores.filter((s) => !(s.evaluator === evaluator && s.reg === r.id && s.key === key)).concat({ evaluator, reg: r.id, key, score });
    return { ok: true };
  }
  /** The ranking: price points (price weight x lowest total / own total) plus each criterion's weight x scores / the most they
   *  could be; highest first, ties to the lower price. */
  rank(id: string): Ranked[] {
    const e = this.event(id), b = this.bids(id); if (!e || !b || !b.length) return [];
    const low = Math.min(...b.map((x) => x.total));
    return b.map((x) => {
      const pricePoints = mulDiv(e.priceWeight, low, x.total), criteriaPoints: Record<string, number> = {};
      for (const c of e.criteria) {
        const ss = e.scores.filter((s) => s.reg === x.reg && s.key === c.key);
        criteriaPoints[c.key] = ss.length ? mulDiv(c.weight, ss.reduce((s, y) => s + y.score, 0), ss.length * SOURCING.evaluation.score_max) : 0;
      }
      const points = pricePoints + Object.values(criteriaPoints).reduce((s, v) => s + v, 0);
      return { reg: x.reg, total: x.total, price: x.total, points, pricePoints, criteriaPoints };
    }).sort((a, b2) => b2.points - a.points || a.total - b2.total);
  }
  recommend(id: string, reg: string, by: string, reason = ""): SrcRes {
    const e = this.event(id), r = this.reg(reg); if (!e || !r || e.state !== "opened") return { ok: false, why: "acl_why_state" };
    const rk = this.rank(id); if (!rk.some((x) => x.reg === r.id)) return { ok: false, why: "acl_why_state" };
    if (rk[0]!.reg !== r.id && !reason.trim()) return { ok: false, why: "sr_why_reason_not_best" };
    if (e.conflicts[by]?.includes(r.id)) return { ok: false, why: "sr_why_conflict_award" };
    e.recommended = { reg: r.id, by, reason: reason.trim() }; return { ok: true };
  }
  /** Approves the award (an owner or manager who did not recommend it) and makes the purchase agreement at the bid's prices. */
  award(id: string, who: string, o: { kind: AgreementKind; from: string; to: string; cap: number | null }): SrcRes {
    const e = this.event(id); if (!e || e.state !== "opened" || !e.recommended) return { ok: false, why: "acl_why_state" };
    const bad = this.mayDecide(who, e.recommended.by); if (bad) return { ok: false, why: bad };
    if (e.conflicts[who]?.includes(e.recommended.reg)) return { ok: false, why: "sr_why_conflict_award" };
    if (!this.eligible(e.recommended.reg)) return { ok: false, why: "sr_why_not_eligible" };
    const b = this.bids(id)!.find((x) => x.reg === e.recommended!.reg)!;
    const a = this.makeAgreement({ kind: o.kind, reg: e.recommended.reg, lines: e.lines.map((l, i) => ({ sku: l.sku, unit: l.unit, price: b.lines[i]!.price })), from: o.from, to: o.to, cap: o.cap, event: e.id }, e.recommended.by, who);
    if (!a.ok) return a;
    e.state = "awarded"; e.awardedBy = who; e.agreement = a.id!; return a;
  }
  cancel(id: string, who: string, reason: string): SrcRes {
    const e = this.event(id); if (!e || ["awarded", "cancelled"].includes(e.state)) return { ok: false, why: "acl_why_state" };
    if (!this.boss(who)) return { ok: false, why: "so_why_role" };
    if (!reason.trim()) return { ok: false, why: "so_why_reason" };
    e.state = "cancelled"; e.cancelWhy = reason.trim(); return { ok: true };
  }

  // ---- purchase agreements, release orders and change orders (PRC-003) -------------------------------------------------------------
  private makeAgreement(o: { kind: AgreementKind; reg: string; lines: AgreementLine[]; from: string; to: string; cap: number | null; event: string | null }, by: string, approvedBy: string): SrcRes {
    if (!(SOURCING.agreements.kinds as readonly string[]).includes(o.kind)) return { ok: false, why: "acl_why_state" };
    if (!srcDayOk(o.from) || !srcDayOk(o.to) || o.to < o.from) return { ok: false, why: "sr_why_dates" };
    if (o.kind !== "contract" && (o.cap === null || !Number.isInteger(o.cap) || o.cap <= 0)) return { ok: false, why: "sr_why_cap" };
    if (o.cap !== null && (!Number.isInteger(o.cap) || o.cap <= 0)) return { ok: false, why: "sr_why_cap" };
    const id = `AGR-${1000 + this.agreements.length + 1}`;
    this.agreements.push({ id, kind: o.kind, reg: o.reg, lines: o.lines, from: o.from, to: o.to, cap: o.cap, used: 0, version: 1, event: o.event, by, approvedBy });
    return { ok: true, id };
  }
  /** An agreement made without an event (a direct contract): asked by one person, approved by an owner or manager who did not ask. */
  directAgreement(o: { kind: AgreementKind; reg: string; lines: AgreementLine[]; from: string; to: string; cap: number | null }, by: string, who: string): SrcRes {
    const r = this.reg(o.reg); if (!r) return { ok: false, why: "acl_why_state" };
    const bad = this.mayDecide(who, by); if (bad) return { ok: false, why: bad };
    if (!this.eligible(r.id)) return { ok: false, why: "sr_why_not_eligible" };
    if (!o.lines.length || o.lines.some((l) => !l.sku.trim() || !Number.isInteger(l.price) || l.price <= 0)) return { ok: false, why: "sr_why_lines" };
    return this.makeAgreement({ ...o, reg: r.id, event: null }, by, who);
  }
  inForce = (a: Agreement, day = this.today()): boolean => a.from <= day && day <= a.to;
  /** A release order against an agreement, at its prices: in force, under its cap and for an eligible supplier only. */
  release(id: string, lines: { sku: string; qty: number }[], due: string, by: string, day = this.today()): SrcRes {
    const a = this.agreement(id); if (!a) return { ok: false, why: "acl_why_state" };
    if (!this.inForce(a, day)) return { ok: false, why: "sr_why_not_in_force" };
    if (!this.eligible(a.reg, day)) return { ok: false, why: "sr_why_not_eligible" };
    if (!srcDayOk(due) || due < day) return { ok: false, why: "sr_why_due" };
    if (!lines.length || lines.some((l) => !Number.isInteger(l.qty) || l.qty <= 0)) return { ok: false, why: "sr_why_lines" };
    const priced: { sku: string; qty: number; price: number }[] = [];
    for (const l of lines) { const al = a.lines.find((x) => x.sku === l.sku.trim()); if (!al) return { ok: false, why: "sr_why_not_agreed" }; priced.push({ sku: al.sku, qty: l.qty, price: al.price }); }
    const value = priced.reduce((s, l) => s + mulDiv(l.qty, l.price, 1000), 0);
    if (a.cap !== null && a.used + value > a.cap) return { ok: false, why: "sr_why_over_cap" };
    const rid = `REL-${1000 + this.releases.length + 1}`;
    a.used += value;
    this.releases.push({ id: rid, agreement: a.id, version: a.version, lines: priced, value, day, due, by, received: [] });
    return { ok: true, id: rid, value };
  }
  /** Goods in against a release order: what was accepted and what was not; used for the scorecard. */
  receiveRelease(id: string, day: string, good: number, bad: number): SrcRes {
    const r = this.releases.find((x) => x.id === id); if (!r) return { ok: false, why: "acl_why_state" };
    if (!srcDayOk(day) || !Number.isInteger(good) || !Number.isInteger(bad) || good < 0 || bad < 0 || good + bad <= 0) return { ok: false, why: "sr_why_lines" };
    const ordered = r.lines.reduce((s, l) => s + l.qty, 0), got = r.received.reduce((s, x) => s + x.good + x.bad, 0);
    if (got + good + bad > ordered) return { ok: false, why: "sr_why_more_in" };
    r.received.push({ day, good, bad }); return { ok: true };
  }
  /** A change order (a line's price, the end day or the cap) waits for an owner or a manager who did not ask, with a reason. */
  askChange(id: string, field: ChangeOrder["field"], value: number | string | null, by: string, reason: string, sku = ""): SrcRes {
    const a = this.agreement(id); if (!a) return { ok: false, why: "acl_why_state" };
    if (!reason.trim()) return { ok: false, why: "so_why_reason" };
    if (field === "price" && (!a.lines.some((l) => l.sku === sku) || !Number.isInteger(value) || (value as number) <= 0)) return { ok: false, why: "sr_why_lines" };
    if (field === "to" && (typeof value !== "string" || !srcDayOk(value) || value < a.from)) return { ok: false, why: "sr_why_dates" };
    if (field === "cap" && value !== null && (!Number.isInteger(value) || (value as number) < a.used)) return { ok: false, why: "sr_why_cap" };
    const cid = `CHG-${1000 + this.changes.length + 1}`;
    this.changes.push({ id: cid, agreement: a.id, field, sku, value, by, reason: reason.trim(), state: "waiting", decidedBy: null }); return { ok: true, id: cid };
  }
  decideChange(id: string, yes: boolean, who: string): SrcRes {
    const c = this.changes.find((x) => x.id === id); if (!c || c.state !== "waiting") return { ok: false, why: "acl_why_state" };
    const bad = this.mayDecide(who, c.by); if (bad) return { ok: false, why: bad };
    if (yes && c.field === "cap" && c.value !== null && (c.value as number) < this.agreement(c.agreement)!.used) return { ok: false, why: "sr_why_cap" };   // more was ordered since it was asked
    if (yes && c.field === "to" && (c.value as string) < this.agreement(c.agreement)!.from) return { ok: false, why: "sr_why_dates" };
    c.state = yes ? "approved" : "rejected"; c.decidedBy = who;
    if (yes) {
      const a = this.agreement(c.agreement)!;
      if (c.field === "price") a.lines = a.lines.map((l) => (l.sku === c.sku ? { ...l, price: c.value as number } : l));
      else if (c.field === "to") a.to = c.value as string; else a.cap = c.value as number | null;
      a.version += 1;
    }
    return { ok: true };
  }
  /** Agreements in force that end within the alert days. */
  renewals = (day = this.today()): Agreement[] => this.agreements.filter((a) => a.to >= day && srcDays(day, a.to) <= SOURCING.agreements.renewal_alert_days);
  /** The catalogue: every line of the agreements in force, cheapest first per item. */
  catalogue(day = this.today()): { sku: string; price: number; unit: string; agreement: string; reg: string }[] {
    return this.agreements.filter((a) => this.inForce(a, day) && this.eligible(a.reg, day)).flatMap((a) => a.lines.map((l) => ({ sku: l.sku, price: l.price, unit: l.unit, agreement: a.id, reg: a.reg })))
      .sort((x, y) => x.sku.localeCompare(y.sku) || x.price - y.price);
  }
  /** The lowest agreed price for an item today, for a purchase request. */
  priceFor = (sku: string, day = this.today()): { price: number; agreement: string; reg: string } | null => {
    const l = this.catalogue(day).find((x) => x.sku === sku); return l ? { price: l.price, agreement: l.agreement, reg: l.reg } : null;
  };

  // ---- spend, concentration and scorecards (PRC-005) --------------------------------------------------------------------------------
  spend(from: string, to: string): { total: number; bySupplier: { reg: string; value: number; share: number; flagged: boolean }[]; byItem: { sku: string; value: number; suppliers: number; singleSource: boolean }[] } {
    const rel = this.releases.filter((r) => r.day >= from && r.day <= to), total = rel.reduce((s, r) => s + r.value, 0);
    const sup = new Map<string, number>(), item = new Map<string, number>();
    for (const r of rel) {
      const reg = this.agreement(r.agreement)!.reg; sup.set(reg, (sup.get(reg) ?? 0) + r.value);
      for (const l of r.lines) item.set(l.sku, (item.get(l.sku) ?? 0) + mulDiv(l.qty, l.price, 1000));
    }
    const sources = (sku: string): number => new Set(this.agreements.filter((a) => a.from <= to && a.to >= from && a.lines.some((l) => l.sku === sku)).map((a) => a.reg)).size;   // agreed at any time in the period
    return {
      total,
      bySupplier: [...sup.entries()].map(([reg, value]) => { const share = total ? mulDiv(value, 10000, total) : 0; return { reg, value, share, flagged: share > SOURCING.spend.concentration_bps }; }).sort((a, b) => b.value - a.value),
      byItem: [...item.entries()].map(([sku, value]) => { const n = sources(sku); return { sku, value, suppliers: n, singleSource: n <= 1 }; }).sort((a, b) => b.value - a.value),
    };
  }
  /** A supplier's scorecard, each part out of 10,000: deliveries on time, goods accepted, bids answered; then weighed. */
  scorecard(key: string): { on_time: number; quality: number; response: number; overall: number; deliveries: number } | null {
    const r = this.reg(key); if (!r) return null;
    const rel = this.releases.filter((x) => this.agreement(x.agreement)!.reg === r.id && x.received.length);
    const deliveries = rel.flatMap((x) => x.received.map((g) => ({ onTime: g.day <= x.due, good: g.good, all: g.good + g.bad })));
    const on_time = deliveries.length ? mulDiv(deliveries.filter((d) => d.onTime).length, 10000, deliveries.length) : 0;
    const all = deliveries.reduce((s, d) => s + d.all, 0), quality = all ? mulDiv(deliveries.reduce((s, d) => s + d.good, 0), 10000, all) : 0;
    const asked = this.events.filter((e) => e.invited.includes(r.id) && e.state !== "draft"), answered = asked.filter((e) => this.receipts.some((x) => x.event === e.id && x.reg === r.id)).length;
    const response = asked.length ? mulDiv(answered, 10000, asked.length) : 0;
    const w = SOURCING.spend.scorecard, overall = mulDiv(on_time, w.on_time, 10000) + mulDiv(quality, w.quality, 10000) + mulDiv(response, w.response, 10000);
    return { on_time, quality, response, overall, deliveries: deliveries.length };
  }
}
