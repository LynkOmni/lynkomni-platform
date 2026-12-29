/** The insurer's desk and the clinic's cover page (MED, section 121.12, group 9), on LiveCover (ts/src/medlink.ts). LynkMedix is only the
 *  middle link: it carries a question, checks that a form is whole, shows what somebody should look at, and reminds. The insurer's own
 *  named person decides; the insurer's own rule may only say yes, and never to something that was marked. Money goes from the insurer to
 *  the clinic through the licensed payment partner, whose answer alone makes a claim paid. The insurer sees the claim, never the record.
 *  Rules in catalog/health.v1.json "cover_desk". Days are whole days, money whole cents. */
import { HEALTH_REG } from "./health.generated.js";
import type { MedR } from "./medcare.js";
import { LiveCover } from "./medlink.js";
import type { MedAnswer, MedClaim, MedPlan } from "./medlink.js";

const CD = HEALTH_REG.cover_desk, cvNo = (why: string): { ok: false; why: string } => ({ ok: false, why });
export type MedCoverRole = keyof typeof CD.roles;
export type MedCoverRight = "decide" | "approval" | "issue" | "appeal" | "rule" | "pay" | "release" | "plan";
export type MedFlag = (typeof CD.flags)[number];
export type MedAskKind = (typeof CD.asks)[number];
export interface MedCoverPerson { id: string; insurer: string; role: MedCoverRole }
/** Approval before treatment. In an emergency the care has begun, and the question only settles who pays. */
export interface MedApproval { id: string; insurer: string; member: string; place: string; code: string; cents: number; day: number; emergency: boolean; answer: { by: string; ok: boolean; why: string | null; day: number } | null }
/** Something only the insurer may change: a new member, a family member, leaving, a lost card, a death. */
export interface MedAsk { id: string; kind: MedAskKind; insurer: string; member: string; plan: string; day: number; employer?: string; signed: boolean; paid_to: number | null; state: "asked" | "accepted" | "refused" | "done"; by: string | null; why: string | null }
export interface MedPayRun { id: string; insurer: string; place: string; claims: string[]; cents: number; by: string; released: string | null; state: "prepared" | "released" | "paid" | "failed" }
export interface MedRule { codes: readonly string[]; upto: number; by: string }

export class LiveCoverDesk {
  readonly L: LiveCover;
  readonly approvals = new Map<string, MedApproval>();
  readonly asks = new Map<string, MedAsk>();
  readonly runs = new Map<string, MedPayRun>();
  readonly rules = new Map<string, MedRule>();
  readonly appeals = new Map<string, { claim: string; why: string; day: number; open: boolean }>();
  readonly log: { n: number; kind: string; ref: string; by: string; day: number }[] = [];
  constructor(private readonly team: readonly MedCoverPerson[], readonly today: () => number) { const p: Record<string, string[]> = {}; for (const x of team) (p[x.insurer] ??= []).push(x.id); this.L = new LiveCover(p, today); }
  private note(kind: string, ref: string, by: string): void { this.log.push({ n: this.log.length + 1, kind, ref, by, day: this.today() }); }
  person(id: string): MedCoverPerson | undefined { return this.team.find((x) => x.id === id); }
  can(by: string, insurer: string, r: MedCoverRight): boolean { const p = this.person(by); return !!p && p.insurer === insurer && (CD.roles[p.role] as readonly string[]).includes(r); }

  // ---- the insurer's plans and its own rule for a quick yes
  plan(by: string, p: MedPlan): MedR { if (!this.can(by, p.insurer, "plan")) return cvNo("role"); const r = this.L.plan(by, p); if (r.ok) this.note("plan", p.id, by); return r; }
  rule(by: string, insurer: string, codes: readonly string[], upto: number): MedR { if (!this.can(by, insurer, "rule")) return cvNo("role"); if (!Number.isSafeInteger(upto) || upto < 0) return cvNo("amount"); this.rules.set(insurer, { codes: [...codes], upto, by }); this.note("rule", insurer, by); return { ok: true }; }

  // ---- claims
  claimsOf(insurer: string): MedClaim[] { return [...this.L.claims.values()].filter((c) => c.insurer === insurer); }
  /** What a person should look at. A mark is a question about the form, never about the member or the clinic, and it decides nothing. */
  flags(c: MedClaim): MedFlag[] {
    const m = this.L.members.get(`${c.insurer}/${c.member}`), p = m && this.L.plans.get(`${c.insurer}/${m.plan}`), out: MedFlag[] = [], s = this.L.state(c.insurer, c.member, c.code, c.day);
    if (this.claimsOf(c.insurer).some((x) => x.id !== c.id && x.member === c.member && x.code === c.code && x.day === c.day && x.place === c.place && x.state !== "refused")) out.push("likely_double");
    if (p && p.pays_bp[c.code] === undefined) out.push("not_in_plan"); if (s !== "covered" && s !== "grace") out.push("not_covered_that_day");
    const a = this.L.check(c.insurer, c.member, c.code, c.day); if (p && a.left_cents !== null && c.state !== "paid" && c.state !== "approved" && this.share(c) > a.left_cents) out.push("over_the_limit"); return out;
  }
  /** What the plan would pay, before the insurer has said anything. */
  share(c: MedClaim): number { const m = this.L.members.get(`${c.insurer}/${c.member}`), p = m && this.L.plans.get(`${c.insurer}/${m.plan}`); return p ? Math.floor((c.cents * (p.pays_bp[c.code] ?? 0)) / 10_000) : 0; }
  /** To decide, the oldest first. A claim the insurer asked the clinic about waits with the clinic. */
  todo(insurer: string): { claim: MedClaim; flags: MedFlag[]; days: number }[] { return this.claimsOf(insurer).filter((c) => c.state === "sent").map((claim) => ({ claim, flags: this.flags(claim), days: this.today() - claim.day })).sort((a, b) => b.days - a.days || (a.claim.id < b.claim.id ? -1 : 1)); }
  decide(by: string, id: string, to: "approved" | "part_approved" | "refused" | "asked", o: { pays?: number; why?: string } = {}): MedR {
    const c = this.L.claims.get(id); if (!c) return cvNo("unknown"); if (!this.can(by, c.insurer, "decide")) return cvNo("role");
    if (to === "approved" && this.share(c) < 1) return cvNo("amount"); const left = this.L.check(c.insurer, c.member, c.code, c.day).left_cents;
    if ((to === "approved" ? this.share(c) : to === "part_approved" ? o.pays ?? 0 : 0) > (left ?? Number.MAX_SAFE_INTEGER)) return cvNo("over_the_limit");
    const r = this.L.decide(by, id, to, o); if (r.ok) this.note(`claim_${to}`, id, by); return r;
  }
  /** The insurer's own rule says yes to what is small, usual and unmarked. Everything else waits for a person. */
  runRule(insurer: string): { yes: string[]; left: number } {
    const r = this.rules.get(insurer), yes: string[] = []; if (r) for (const x of this.todo(insurer)) if (!x.flags.length && r.codes.includes(x.claim.code) && x.claim.cents <= r.upto && this.share(x.claim) > 0 && !this.L.check(insurer, x.claim.member, x.claim.code).needs_yes && this.L.decide(r.by, x.claim.id, "approved", { rule: true }).ok) { yes.push(x.claim.id); this.note("claim_approved_by_rule", x.claim.id, r.by); }
    return { yes, left: this.todo(insurer).length };
  }

  // ---- an appeal goes to somebody who did not say no
  askAppeal(claim: string, why: string): MedR { const c = this.L.claims.get(claim); if (!c || c.state !== "refused" || this.appeals.get(claim)?.open) return cvNo("not_refused"); if (!why.trim()) return cvNo("reason"); this.appeals.set(claim, { claim, why: why.trim(), day: this.today(), open: true }); this.note("appeal", claim, c.place); return { ok: true }; }
  openAppeals(insurer: string): { claim: MedClaim; why: string; days: number }[] { return [...this.appeals.values()].filter((a) => a.open).map((a) => ({ claim: this.L.claims.get(a.claim)!, why: a.why, days: this.today() - a.day })).filter((a) => a.claim.insurer === insurer).sort((a, b) => b.days - a.days); }
  settleAppeal(by: string, claim: string, to: "approved" | "refused", why: string): MedR { const a = this.appeals.get(claim), c = this.L.claims.get(claim); if (!a?.open || !c) return cvNo("unknown"); if (!this.can(by, c.insurer, "appeal")) return cvNo("role"); if (to === "approved" && this.share(c) > (this.L.check(c.insurer, c.member, c.code, c.day).left_cents ?? Number.MAX_SAFE_INTEGER)) return cvNo("over_the_limit"); const r = this.L.appeal(by, claim, to, why); if (r.ok) { a.open = false; this.note(`appeal_${to}`, claim, by); } return r; }

  // ---- approval before treatment
  askApproval(q: Omit<MedApproval, "day" | "answer">): MedR<{ treat_now: boolean; again: boolean }> { if (!Number.isSafeInteger(q.cents) || q.cents < 1) return cvNo("amount"); const old = this.approvals.get(q.id); if (!old) { this.approvals.set(q.id, { ...q, day: this.today(), answer: null }); this.note("approval_asked", q.id, q.place); } return { ok: true, treat_now: this.L.ask(q.id, { emergency: q.emergency }).treat_now, again: !!old }; }
  waitingApprovals(insurer: string): MedApproval[] { return [...this.approvals.values()].filter((a) => a.insurer === insurer && !a.answer).sort((a, b) => a.day - b.day || (a.id < b.id ? -1 : 1)); }
  answerApproval(by: string, id: string, ok: boolean, why?: string): MedR { const a = this.approvals.get(id); if (!a || a.answer) return cvNo("unknown"); if (!this.can(by, a.insurer, "approval")) return cvNo("role"); const r = this.L.answer(by, a.insurer, id, ok, why); if (r.ok) { a.answer = { by, ok, why: why?.trim() || null, day: this.today() }; this.note(ok ? "approval_yes" : "approval_no", id, by); } return r; }

  // ---- members: the insurer accepts, the person signs and pays the insurer, and only then a card is issued
  ask(x: { id: string; kind: MedAskKind; insurer: string; member: string; plan?: string; employer?: string }): MedR { if (this.asks.has(x.id)) return { ok: true }; const m = this.L.members.get(`${x.insurer}/${x.member}`), fresh = x.kind === "join" || x.kind === "family"; if (!fresh && !m) return cvNo("unknown"); const plan = x.plan ?? m?.plan ?? ""; if (fresh && !this.L.plans.has(`${x.insurer}/${plan}`)) return cvNo("plan"); this.asks.set(x.id, { id: x.id, kind: x.kind, insurer: x.insurer, member: x.member, plan, day: this.today(), ...(x.employer ? { employer: x.employer } : {}), signed: false, paid_to: null, state: "asked", by: null, why: null }); this.note(`ask_${x.kind}`, x.id, "member"); return { ok: true }; }
  openAsks(insurer: string): MedAsk[] { return [...this.asks.values()].filter((a) => a.insurer === insurer && (a.state === "asked" || a.state === "accepted")).sort((a, b) => a.day - b.day || (a.id < b.id ? -1 : 1)); }
  accept(by: string, id: string): MedR { const a = this.asks.get(id); if (!a || a.state !== "asked") return cvNo("unknown"); if (!this.can(by, a.insurer, "issue")) return cvNo("role"); a.by = by; this.note("ask_accepted", id, by); if (a.kind === "join" || a.kind === "family") { a.state = "accepted"; return { ok: true }; } a.state = "done"; return a.kind === "leave" || a.kind === "died" ? this.L.end(by, a.insurer, a.member, this.today() + (a.kind === "leave" ? 1 : 0)) : { ok: true }; }
  refuse(by: string, id: string, why: string): MedR { const a = this.asks.get(id); if (!a || a.state !== "asked") return cvNo("unknown"); if (!this.can(by, a.insurer, "issue")) return cvNo("role"); if (!why.trim()) return cvNo("reason"); a.state = "refused"; a.by = by; a.why = why.trim(); this.note("ask_refused", id, by); return { ok: true }; }
  signed(id: string): MedR { const a = this.asks.get(id); if (!a || a.state !== "accepted") return cvNo("unknown"); a.signed = true; this.note("terms_signed", id, "member"); return { ok: true }; }
  /** Only the payment partner says that the insurer has the money, and until which day. */
  contribution(insurer: string, member: string, paid_to: number): MedR { const a = [...this.asks.values()].find((x) => x.insurer === insurer && x.member === member && x.state === "accepted"); if (a) { a.paid_to = paid_to; this.note("contribution", a.id, "partner"); return { ok: true }; } const m = this.L.members.get(`${insurer}/${member}`); if (!m) return cvNo("unknown"); m.paid_to = Math.max(m.paid_to, paid_to); this.note("contribution", member, "partner"); return { ok: true }; }
  issue(by: string, id: string, grace: number): MedR { const a = this.asks.get(id); if (!a || a.state !== "accepted") return cvNo("unknown"); if (!this.can(by, a.insurer, "issue")) return cvNo("role"); if (!a.signed) return cvNo("not_signed"); if (a.paid_to === null) return cvNo("not_paid"); const r = this.L.issue(by, { insurer: a.insurer, member: a.member, plan: a.plan, from: this.today(), paid_to: a.paid_to, grace, ...(a.employer ? { employer: a.employer } : {}) }); if (r.ok) { a.state = "done"; this.note("card_issued", id, by); } return r; }
  /** Whose cover ends soon, or is in its days of grace. LynkMedix reminds; ending a cover is the insurer's own step. */
  late(insurer: string): { member: string; ends: number; grace: boolean }[] { const t = this.today(); return [...this.L.members.values()].filter((m) => m.insurer === insurer && m.ended === undefined && t >= m.paid_to - CD.told_before_days && t <= m.paid_to + m.grace).map((m) => ({ member: m.member, ends: t <= m.paid_to ? m.paid_to : m.paid_to + m.grace, grace: t > m.paid_to })).sort((a, b) => Number(b.grace) - Number(a.grace) || a.ends - b.ends || (a.member < b.member ? -1 : 1)); }

  // ---- paying the clinics
  private inRun(): Set<string> { return new Set([...this.runs.values()].filter((r) => r.state !== "failed").flatMap((r) => r.claims)); }
  toPay(insurer: string): { place: string; claims: string[]; cents: number }[] { const busy = this.inRun(), m = new Map<string, { place: string; claims: string[]; cents: number }>(); for (const c of this.claimsOf(insurer)) if ((c.state === "approved" || c.state === "part_approved") && !busy.has(c.id)) { const x = m.get(c.place) ?? { place: c.place, claims: [], cents: 0 }; x.claims.push(c.id); x.cents += c.pays; m.set(c.place, x); } return [...m.values()].sort((a, b) => (a.place < b.place ? -1 : 1)); }
  prepare(by: string, insurer: string, place: string): MedR<{ run: MedPayRun }> { if (!this.can(by, insurer, "pay")) return cvNo("role"); const x = this.toPay(insurer).find((p) => p.place === place); if (!x) return cvNo("nothing"); const run: MedPayRun = { id: `PAY-${this.runs.size + 1}`, insurer, place, claims: x.claims, cents: x.cents, by, released: null, state: "prepared" }; this.runs.set(run.id, run); this.note("pay_prepared", run.id, by); return { ok: true, run }; }
  release(by: string, id: string): MedR { const r = this.runs.get(id); if (!r || r.state !== "prepared") return cvNo("unknown"); if (!this.can(by, r.insurer, "release")) return cvNo("role"); if (r.by === by) return cvNo("another_person"); r.released = by; r.state = "released"; this.note("pay_released", id, by); return { ok: true }; }
  /** The payment partner's answer, once. A failed payment frees its claims to be paid again; nothing is ever paid twice. */
  partner(id: string, ok: boolean): MedR { const r = this.runs.get(id); if (!r) return cvNo("unknown"); if (r.state === "paid" || r.state === "failed") return { ok: true }; if (r.state !== "released") return cvNo("not_released"); r.state = ok ? "paid" : "failed"; if (ok) for (const c of r.claims) this.L.decide(r.released!, c, "paid"); this.note(ok ? "pay_done" : "pay_failed", id, "partner"); return { ok: true }; }

  // ---- figures: small groups stay hidden
  report(insurer: string, from: number): { members: number; claims: number; waiting: number; oldest: number | null; approved: number | null; refused: number | null; paid: number; days: number | null } {
    const c = this.claimsOf(insurer).filter((x) => x.day >= from), w = this.todo(insurer), done = c.filter((x) => !["sent", "asked", "draft"].includes(x.state)), few = done.length < HEALTH_REG.counts.smallest_group, no = done.filter((x) => x.state === "refused").length;
    return { members: [...this.L.members.values()].filter((m) => m.insurer === insurer && ["covered", "grace"].includes(this.L.state(insurer, m.member))).length, claims: c.length, waiting: w.length, oldest: w[0]?.days ?? null, approved: few ? null : done.length - no, refused: few ? null : no, paid: c.filter((x) => x.state === "paid").reduce((a, x) => a + x.pays, 0), days: this.L.answerDays(insurer) };
  }
}

/** The clinic's side. With no internet the insurer's last answer shows with its day, and what is asked waits on the device, once. */
export class LiveCoverPlace {
  readonly kept = new Map<string, MedAnswer>();
  private readonly out: { id: string; go: () => boolean }[] = [];
  constructor(readonly D: LiveCoverDesk, readonly place: string, private readonly online: () => boolean) {}
  check(insurer: string, member: string, code: string): { answer: MedAnswer | null; fresh: boolean } { const k = `${insurer}/${member}/${code}`; if (!this.online()) return { answer: this.kept.get(k) ?? null, fresh: false }; const a = this.D.L.check(insurer, member, code); this.kept.set(k, a); return { answer: a, fresh: true }; }
  /** The price before care, from the answer that is kept. Always an estimate until the insurer decides. */
  price(insurer: string, member: string, code: string, cents: number): { insurer: number; person: number } | null { const a = this.check(insurer, member, code).answer; if (!a) return null; const c = Math.min(Math.floor((cents * a.pays_bp) / 10_000), a.left_cents ?? cents); return { insurer: c, person: cents - c }; }
  private put(id: string, go: () => boolean): "sent" | "queued" | "refused" { if (this.online()) return go() ? "sent" : "refused"; if (!this.out.some((x) => x.id === id)) this.out.push({ id, go }); return "queued"; }
  approval(q: { id: string; insurer: string; member: string; code: string; cents: number; emergency: boolean }): { state: "sent" | "queued" | "refused"; treat_now: boolean } { return { state: this.put(`a:${q.id}`, () => this.D.askApproval({ ...q, place: this.place }).ok), treat_now: this.D.L.ask(q.id, { emergency: q.emergency }).treat_now }; }
  claim(c: { id: string; insurer: string; member: string; code: string; day: number; cents: number }): "sent" | "queued" | "refused" { return this.put(`c:${c.id}`, () => this.D.L.send({ ...c, place: this.place }).ok); }
  waiting(id: string): boolean { return this.out.some((x) => x.id === id); }
  flush(): number { if (!this.online()) return 0; const l = this.out.splice(0); for (const x of l) x.go(); return l.length; }
}
