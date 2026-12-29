/** LynkMedix as the middle link (MED, owner 24 December 2026; rules in catalog/health.v1.json): LynkMedix Cover carries plans, questions,
 *  approvals and claims between clinics, members and insurers, and LynkMedix Supply carries orders and recalls between clinics and medicine
 *  suppliers. LynkOmni never insures, prices, decides a claim, holds money or sells a medicine: a decision is only ever written by the
 *  insurer's own named person, or an approval by the insurer's own rule. Money is whole cents. Patients and members never pay LynkOmni. */
import { HEALTH_REG } from "./health.generated.js";
import type { MedR } from "./medcare.js";

export type MedTier = "free" | "plus" | "pro" | "max";
export type MedClaimState = (typeof HEALTH_REG.cover.states)[number];
export interface MedPlan { insurer: string; id: string; pays_bp: Record<string, number>; needs_yes: readonly string[]; wait_days?: Record<string, number>; limit_cents?: number }
export interface MedMember { insurer: string; member: string; plan: string; from: number; paid_to: number; grace: number; employer?: string; ended?: number }
export interface MedClaim { id: string; insurer: string; member: string; place: string; code: string; day: number; cents: number; state: MedClaimState; pays: number; by: string | null; why: string | null; missing: string[]; times: number }
export type MedCoverState = "covered" | "grace" | "waiting" | "ended" | "unknown";
const mlNo = (why: string): { ok: false; why: string } => ({ ok: false, why });

/** One insurer's answer as a clinic keeps it: with no internet the last answer shows, with its day. */
export interface MedAnswer { state: MedCoverState; pays_bp: number; needs_yes: boolean; left_cents: number | null; day: number; insurer: string }

/** The number of the claim that belongs to one bill (core/health_cloud.py claim_of). */
export const medClaimId = (bill: string): string => `K-${bill.replace(":", "-").toUpperCase()}`;

/** The first day of the cover year in which this day lies: the member's own first day and each anniversary of it (29 February becomes
 *  1 March); the same as cover_year in core/health_cloud.py. */
export function medCoverYear(first: number, day: number): number {
  const D = 86_400_000, a = new Date(first * D), d = new Date(day * D), start = (y: number): number => { const x = Date.UTC(y, a.getUTCMonth(), a.getUTCDate()) / D; return x; };   // Date.UTC turns 29 February of another year into 1 March by itself
  const x = start(d.getUTCFullYear()); return x <= day ? x : start(d.getUTCFullYear() - 1);
}
export class LiveCover {
  readonly plans = new Map<string, MedPlan>();
  readonly members = new Map<string, MedMember>();
  private readonly byInsurer = new Map<string, Set<string>>();
  readonly claims = new Map<string, MedClaim>();
  private readonly history: { claim: string; state: MedClaimState; by: string; day: number }[] = [];
  private readonly yes = new Map<string, { by: string; ok: boolean; why: string | null }>();
  /** The insurer's own people. Nobody else can write a decision, LynkOmni's staff and LynkAssist included. */
  constructor(private readonly people: Record<string, readonly string[]>, private readonly today: () => number) {}

  private insurer(by: string, insurer: string): boolean { return (this.people[insurer] ?? []).includes(by); }
  plan(by: string, p: MedPlan): MedR { if (!this.insurer(by, p.insurer)) return mlNo("only_the_insurer"); if (Object.values(p.pays_bp).some((b) => !Number.isSafeInteger(b) || b < 0 || b > 10_000)) return mlNo("share"); this.plans.set(`${p.insurer}/${p.id}`, p); return { ok: true }; }
  /** The insurer issues; LynkMedix only shows the card exactly as it was issued. */
  issue(by: string, m: MedMember): MedR {
    if (!this.insurer(by, m.insurer)) return mlNo("only_the_insurer");
    if (!this.plans.has(`${m.insurer}/${m.plan}`)) return mlNo("plan");
    this.members.set(`${m.insurer}/${m.member}`, { ...m });
    (this.byInsurer.get(m.insurer) ?? this.byInsurer.set(m.insurer, new Set()).get(m.insurer)!).add(m.member);
    return { ok: true };
  }
  renew(by: string, insurer: string, member: string, paid_to: number): MedR { if (!this.insurer(by, insurer)) return mlNo("only_the_insurer"); const m = this.members.get(`${insurer}/${member}`); if (!m) return mlNo("unknown"); m.paid_to = Math.max(m.paid_to, paid_to); return { ok: true }; }
  end(by: string, insurer: string, member: string, day: number): MedR { if (!this.insurer(by, insurer)) return mlNo("only_the_insurer"); const m = this.members.get(`${insurer}/${member}`); if (!m) return mlNo("unknown"); m.ended = day; return { ok: true }; }

  state(insurer: string, member: string, code?: string, day: number = this.today()): MedCoverState {
    const m = this.members.get(`${insurer}/${member}`); if (!m) return "unknown";
    if (day < m.from || (m.ended !== undefined && day >= m.ended)) return "ended";
    const w = code ? this.plans.get(`${insurer}/${m.plan}`)!.wait_days?.[code] : undefined;
    if (w !== undefined && day < m.from + w) return "waiting";
    return day <= m.paid_to ? "covered" : day <= m.paid_to + m.grace ? "grace" : "ended";
  }
  /** The insurer's answer at the desk. What is not covered is said, never why the person came. */
  /** `day`: the day of care whose cover year counts for what is left; today when it is left out. */
  check(insurer: string, member: string, code: string, day: number = this.today()): MedAnswer {
    const s = this.state(insurer, member, code), m = this.members.get(`${insurer}/${member}`), p = m ? this.plans.get(`${insurer}/${m.plan}`)! : null, on = s === "covered" || s === "grace";
    return { state: s, pays_bp: on && p ? p.pays_bp[code] ?? 0 : 0, needs_yes: on && !!p?.needs_yes.includes(code), left_cents: p?.limit_cents === undefined ? null : Math.max(0, p.limit_cents - this.used(insurer, member, m!.from, day)), day: this.today(), insurer };
  }
  private used(insurer: string, member: string, from: number, day: number): number { const y = medCoverYear(from, day); let c = 0; for (const x of this.claims.values()) if (x.insurer === insurer && x.member === member && medCoverYear(from, x.day) === y && (x.state === "approved" || x.state === "part_approved" || x.state === "paid")) c += x.pays; return c; }

  /** The price before care: what each insurer says it pays, first one first, and what is left for the person. An estimate until the insurer decides. */
  price(member: readonly { insurer: string; member: string }[], code: string, cents: number): { parts: { insurer: string; cents: number; state: MedCoverState; day: number }[]; person: number; estimate: true } {
    let left = cents; const parts: { insurer: string; cents: number; state: MedCoverState; day: number }[] = [];
    for (const x of member) { const a = this.check(x.insurer, x.member, code), want = Math.floor((cents * a.pays_bp) / 10_000), c = Math.min(left, want, a.left_cents ?? left); parts.push({ insurer: x.insurer, cents: c, state: a.state, day: a.day }); left -= c; }
    return { parts, person: left, estimate: true };
  }

  /** Approval before treatment is the insurer's answer. An emergency never waits for it. */
  ask(id: string, o: { emergency: boolean }): { treat_now: boolean; answer: "waiting" | "yes" | "no" } { const y = this.yes.get(id); return { treat_now: o.emergency || y?.ok === true, answer: !y ? "waiting" : y.ok ? "yes" : "no" }; }
  answer(by: string, insurer: string, id: string, ok: boolean, why?: string): MedR { if (!this.insurer(by, insurer)) return mlNo("only_the_insurer"); if (!ok && !why?.trim()) return mlNo("reason"); this.yes.set(id, { by, ok, why: why ?? null }); return { ok: true }; }

  /** The form is checked before it goes, so the clinic mends it at once. The same claim sent again is the same claim. */
  send(c: { id: string; insurer: string; member: string; place: string; code: string; day: number; cents: number; papers?: readonly string[] }, papers: readonly string[] = []): MedR<{ claim: MedClaim; again: boolean }> | { ok: false; why: "missing"; missing: string[] } {
    const missing = [...HEALTH_REG.cover.claim_parts.filter((k) => c[k] === undefined || c[k] === ""), ...papers.filter((x) => !(c.papers ?? []).includes(x))];
    if (!Number.isSafeInteger(c.cents) || c.cents < 1) missing.push("cents");
    if (missing.length) return { ok: false, why: "missing", missing: [...new Set(missing)] };
    if (!this.people[c.insurer]) return mlNo("unknown_insurer");
    const old = this.claims.get(c.id);
    if (old) { if (old.state !== "refused" && old.state !== "asked") return { ok: true, claim: old, again: true }; old.cents = c.cents; old.code = c.code; old.state = "sent"; old.by = old.why = null; old.times++; this.history.push({ claim: c.id, state: "sent", by: c.place, day: this.today() }); return { ok: true, claim: old, again: true }; }
    const x: MedClaim = { id: c.id, insurer: c.insurer, member: c.member, place: c.place, code: c.code, day: c.day, cents: c.cents, state: "sent", pays: 0, by: null, why: null, missing: [], times: 1 };
    this.claims.set(c.id, x); this.history.push({ claim: c.id, state: "sent", by: c.place, day: this.today() });
    return { ok: true, claim: x, again: false };
  }
  /** A plan or a member exactly as the cloud has it; the person of the insurer who wrote it was checked there. */
  adoptPlan(p: MedPlan): void { this.plans.set(`${p.insurer}/${p.id}`, p); }
  adoptMember(m: MedMember): void { this.members.set(`${m.insurer}/${m.member}`, m); (this.byInsurer.get(m.insurer) ?? this.byInsurer.set(m.insurer, new Set()).get(m.insurer)!).add(m.member); }
  /** The claim exactly as the cloud has it, with its days; what stood here before is replaced. */
  adopt(c: MedClaim, days: readonly { state: MedClaimState; by: string; day: number }[]): void { this.claims.set(c.id, { ...c, missing: [...c.missing] }); const rest = this.history.filter((h) => h.claim !== c.id); this.history.splice(0, this.history.length, ...rest, ...days.map((d) => ({ claim: c.id, ...d }))); }
  /** The days of one claim, as they were written. */
  days(id: string): { state: MedClaimState; by: string; day: number }[] { return this.history.filter((h) => h.claim === id).map(({ state, by, day }) => ({ state, by, day })); }
  /** What the insurer's person sees: this claim and nothing of the record. */
  forInsurer(by: string, id: string): MedR<{ claim: { member: string; code: string; day: number; cents: number; place: string } }> { const c = this.claims.get(id); if (!c || !this.insurer(by, c.insurer)) return mlNo("only_the_insurer"); return { ok: true, claim: { member: c.member, code: c.code, day: c.day, cents: c.cents, place: c.place } }; }
  decide(by: string, id: string, to: MedClaimState, o: { pays?: number; why?: string; rule?: boolean } = {}): MedR {
    const c = this.claims.get(id); if (!c) return mlNo("unknown");
    if (!this.insurer(by, c.insurer)) return mlNo("only_the_insurer");
    if (!(HEALTH_REG.cover.moves[c.state] as readonly string[]).includes(to) || to === "sent") return mlNo("move");
    if (o.rule && to !== "approved" && to !== "paid") return mlNo("a_person_must_say_no");
    if ((to === "refused" || to === "asked" || to === "part_approved") && !o.why?.trim()) return mlNo("reason");
    if (to === "approved") c.pays = o.pays ?? this.share(c);
    if (to === "part_approved") { if (o.pays === undefined || !Number.isSafeInteger(o.pays) || o.pays < 1 || o.pays >= c.cents) return mlNo("amount"); c.pays = o.pays; }
    if (to === "refused") c.pays = 0;
    c.state = to; if (to !== "paid") { c.by = by; c.why = o.why ?? null; }
    this.history.push({ claim: id, state: to, by, day: this.today() });
    return { ok: true };
  }
  private share(c: MedClaim): number { const m = this.members.get(`${c.insurer}/${c.member}`), p = m && this.plans.get(`${c.insurer}/${m.plan}`); return p ? Math.floor((c.cents * (p.pays_bp[c.code] ?? 0)) / 10_000) : 0; }
  /** An appeal goes to somebody at the insurer who did not refuse it. */
  appeal(by: string, id: string, to: "approved" | "refused", why: string): MedR { const c = this.claims.get(id); if (!c || c.state !== "refused") return mlNo("not_refused"); if (!this.insurer(by, c.insurer)) return mlNo("only_the_insurer"); if (c.by === by) return mlNo("another_person"); if (!why.trim()) return mlNo("reason"); if (to === "approved") c.pays = this.share(c); c.state = to; c.by = by; c.why = why; this.history.push({ claim: id, state: to, by, day: this.today() }); return { ok: true }; }
  /** The employer sees who is covered and how many claims there were in all, never whose or for what. */
  forEmployer(employer: string): { covered: string[]; claims: number | null; cents: number | null } {
    const m = [...this.members.values()].filter((x) => x.employer === employer), who = new Set(m.map((x) => `${x.insurer}/${x.member}`)), c = [...this.claims.values()].filter((x) => who.has(`${x.insurer}/${x.member}`)), few = new Set(c.map((x) => x.member)).size < HEALTH_REG.counts.smallest_group;
    return { covered: m.filter((x) => ["covered", "grace"].includes(this.state(x.insurer, x.member))).map((x) => x.member).sort(), claims: few ? null : c.length, cents: few ? null : c.reduce((a, x) => a + x.pays, 0) };
  }
  memberCount(insurer: string): number { return this.byInsurer.get(insurer)?.size ?? 0; }
  /** Claims carried for an insurer in these days: a claim is counted once, however often it was mended and sent again. */
  carried(insurer: string, from: number, to: number): number { const s = new Set<string>(); for (const h of this.history) if (h.state === "sent" && h.day >= from && h.day <= to && this.claims.get(h.claim)?.insurer === insurer) s.add(h.claim); return s.size; }
  answerDays(insurer: string): number | null {
    const sent = new Map<string, number>(); let n = 0, d = 0;
    for (const h of this.history) { if (this.claims.get(h.claim)?.insurer !== insurer) continue; if (h.state === "sent") sent.set(h.claim, h.day); else if (h.state !== "paid" && sent.has(h.claim)) { n++; d += h.day - sent.get(h.claim)!; sent.delete(h.claim); } }
    return n < HEALTH_REG.counts.smallest_group ? null : Math.round(d / n);
  }
}

/** What an insurer pays LynkOmni for a month: its plan, more members, and claims above the allowance. Free is never charged. */
export function medCoverMonth(tier: MedTier, members: number, claims: number): { plan: number; members: number; claims: number; total: number; move_up: boolean } {
  const t = HEALTH_REG.tiers.cover, plan = HEALTH_REG.tiers.cents[tier], over = Math.max(0, members - t[tier]), more = Math.max(0, claims - t.claims[tier]);
  if (tier === "free") return { plan: 0, members: 0, claims: 0, total: 0, move_up: over > 0 || more > 0 };
  const m = Math.ceil(over / t.extra.per) * t.extra.cents, c = more * t.claim_cents;
  return { plan, members: m, claims: c, total: plan + m + c, move_up: false };
}
/** What a place pays for a month. At a limit care goes on; only the bill for more visits is worked out. */
export function medCareMonth(tier: MedTier, visits: number): { total: number; care_goes_on: true; move_up: boolean } { const t = HEALTH_REG.tiers.care, over = Math.max(0, visits - t[tier]); return { total: tier === "free" ? 0 : HEALTH_REG.tiers.cents[tier] + Math.ceil(over / t.extra.per) * t.extra.cents, care_goes_on: true, move_up: tier === "free" && over > 0 }; }

// ---- LynkMedix Supply
export type MedSupplyState = (typeof HEALTH_REG.supply.states)[number];
export interface MedSupplyOrder { id: string; place: string; supplier: string; lines: { item: string; qty: number }[]; state: MedSupplyState; sent: { item: string; batch: string; qty: number; expiry: number }[] }
/** A supplier with a checked licence sees items and amounts, never a patient, a prescriber or a reason. */
export class LiveSupply {
  readonly orders = new Map<string, MedSupplyOrder>();
  readonly recalls: { supplier: string; batch: string; why: string }[] = [];
  constructor(private readonly licensed: ReadonlySet<string>) {}
  order(o: { id: string; place: string; supplier: string; lines: readonly { item: string; qty: number }[] } & Record<string, unknown>): MedR<{ again: boolean }> {
    if (HEALTH_REG.supply.never_seen_by_supplier.some((k) => k in o || o.lines.some((l) => k in l))) return mlNo("private");
    if (!this.licensed.has(o.supplier)) return mlNo("licence");
    if (!o.lines.length || o.lines.some((l) => !Number.isSafeInteger(l.qty) || l.qty < 1)) return mlNo("whole_number");
    if (this.orders.has(o.id)) return { ok: true, again: true };
    this.orders.set(o.id, { id: o.id, place: o.place, supplier: o.supplier, lines: o.lines.map((l) => ({ ...l })), state: "ordered", sent: [] });
    return { ok: true, again: false };
  }
  dispatch(supplier: string, id: string, sent: readonly { item: string; batch: string; qty: number; expiry: number }[]): MedR { const o = this.orders.get(id); if (!o || o.supplier !== supplier) return mlNo("unknown"); if (o.state === "sent" || o.state === "delivered" || o.state === "short") return { ok: true }; o.sent = sent.map((x) => ({ ...x })); o.state = "sent"; return { ok: true }; }
  /** What arrived, counted by the clinic. A shortage is said, never hidden. */
  arrive(place: string, id: string, counted: Record<string, number>): MedR<{ short: { batch: string; qty: number }[]; first: boolean }> {
    const o = this.orders.get(id); if (!o || o.place !== place || !o.sent.length) return mlNo("unknown");
    const first = o.state === "sent", short = o.sent.filter((x) => (counted[x.batch] ?? 0) < x.qty).map((x) => ({ batch: x.batch, qty: x.qty - (counted[x.batch] ?? 0) }));
    if (first) o.state = short.length ? "short" : "delivered";
    return { ok: true, short, first };
  }
  /** A recall reaches every place the batch was sent to. */
  recall(supplier: string, batch: string, why: string): MedR<{ places: { place: string; qty: number }[] }> {
    if (!why.trim()) return mlNo("reason");
    const m = new Map<string, number>(); for (const o of this.orders.values()) if (o.supplier === supplier) for (const x of o.sent) if (x.batch === batch) m.set(o.place, (m.get(o.place) ?? 0) + x.qty);
    this.recalls.push({ supplier, batch, why });
    return { ok: true, places: [...m].map(([place, qty]) => ({ place, qty })).sort((a, b) => (a.place < b.place ? -1 : 1)) };
  }
}
