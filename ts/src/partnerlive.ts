/** LynkCRM's partner channel (enterprise step 9, Johnny's CRM-06; requirement PRT-001 and the partner portal of PRT-002; rules in
 *  catalog/partners.v1.json, read through ts/src/partners.generated.ts). A partner applies (from the portal) or is invited, is
 *  onboarded step by step and becomes active only when every step is recorded and an owner or manager who did not ask approves it;
 *  it then joins LynkCRM's accounts with the partner lifecycle. Tiers are the business's own (minimum won amount, protection days,
 *  referral fee, resale discount); a tier review only proposes. A deal registration is matched to a customer by its account, else
 *  by its name and country; meeting another partner's protected registration or an open deal of the business's own makes it a
 *  conflict that a person settles, never the person who registered it. An approved registration is protected for its tier's days
 *  and extended at most once; the business's own deal on a protected customer is a channel conflict, and a protected deal won before
 *  it is settled still earns the partner's fee (the deal protection is honoured). Fees are rounded once and earned once per
 *  registration, only in the programme's currency; a monthly statement is prepared, approved by someone else, sent to LynkAcc once
 *  (key prt:<statement>) for a second person to approve, and paid only through the payment partner on its confirmation. A partner's
 *  people see only their own partner's records; every look and action is logged, refusals included. LynkCRM's accounts and deals are
 *  handed in; LynkAcc's books and the payment partner are doors. Money is whole minor units; days are YYYY-MM-DD. */
import { PARTNER_PROGRAMME } from "./partners.generated.js";
import { mulDiv } from "./books.js";
import { normalise } from "./crm.js";
import type { LiveCRM } from "./crmlive.js";
import type { Deal, LiveDeals } from "./deallive.js";
import type { LiveBooks } from "./acclive.js";
import type { PayoutRail } from "./explive.js";

const PT_REG = PARTNER_PROGRAMME;
export type PtKind = typeof PT_REG.kinds[number];
export type PtState = typeof PT_REG.states[number];
export type PtTierName = typeof PT_REG.tiers.order[number];
export type PtStep = typeof PT_REG.onboarding.steps[number];
export type PtRegState = typeof PT_REG.registration.states[number];
export type PtOutcome = typeof PT_REG.registration.outcomes[number];
export type PtRole = keyof typeof PT_REG.portal.roles;
export type PtRight = (typeof PT_REG.portal.roles)[PtRole][number];
export type PtFeeState = typeof PT_REG.fees.states[number];
export const PT_KINDS = PT_REG.kinds as readonly PtKind[];
export const PT_STATES = PT_REG.states as readonly PtState[];
export const PT_TIERS = PT_REG.tiers.order as readonly PtTierName[];
export const PT_STEPS = PT_REG.onboarding.steps as readonly PtStep[];
export const PT_REG_STATES = PT_REG.registration.states as readonly PtRegState[];
export const PT_REASONS = PT_REG.registration.reject_reasons as readonly string[];
export const PT_OUTCOMES = PT_REG.registration.outcomes as readonly PtOutcome[];
export const PT_ROLES = Object.keys(PT_REG.portal.roles) as PtRole[];
export const PT_FEE_STATES = PT_REG.fees.states as readonly PtFeeState[];
export type PtLeadState = typeof PT_REG.leads.states[number];
export type PtClaimState = typeof PT_REG.funds.claim_states[number];
export type PtPostState = typeof PT_REG.community.states[number];
export type PtPostKind = typeof PT_REG.community.kinds[number];
export const PT_DECLINE_REASONS = PT_REG.leads.decline_reasons as readonly string[];
export const PT_PROOF_KINDS = PT_REG.funds.proof_kinds as readonly string[];
export const PT_POST_KINDS = PT_REG.community.kinds as readonly PtPostKind[];
export const PT_REMOVE_REASONS = PT_REG.community.remove_reasons as readonly string[];

export interface PtRes { ok: boolean; why?: string; id?: string; value?: number }
export interface PtBenefits { min_won: number; protection_days: number; fee_bp: number; discount_bp: number }
export interface PtProgramme { currency: string; tiers: Record<PtTierName, PtBenefits>; setBy: string; at: string }
export interface Partner {
  id: string; name: string; kind: PtKind; country: string; account: string | null; state: PtState; tier: PtTierName;
  askedBy: string; asked: string; decidedBy: string | null; decided: string | null; reason: string;
  steps: Partial<Record<PtStep, { by: string; at: string; ref: string }>>;
  tiers: { tier: PtTierName; from: string; by: string; reason: string }[];
}
export interface PtPerson { id: string; account: string; partner: string; role: PtRole; state: "waiting" | "invited" | "active" | "removed"; invitedBy: string; joined: string | null }
export interface PtCustomer { name: string; country: string; industry: string }
export interface Registration {
  id: string; partner: string; by: string; customer: PtCustomer; account: string | null; product: string; amount: number; currency: string; close: string;
  state: PtRegState; submitted: string; conflicts: { kind: "registration" | "deal"; ref: string }[];
  decidedBy: string | null; decided: string | null; outcome: PtOutcome | null; reason: string; share_bp: number;
  fee_bp: number; discount_bp: number; expires: string | null; extended: number; deal: number | null;
}
/** A business's own deal on a protected customer, waiting for a person to settle it. */
export interface PtConflict { id: string; reg: string; deal: number; found: string; state: "open" | "settled"; outcome: PtOutcome | null; share_bp: number; by: string | null; at: string | null; reason: string }
export interface PtFeeLine { reg: string; deal: number; won: string; amount: number; fee_bp: number; share_bp: number; fee: number; protected: boolean }
export interface PtStatement {
  id: string; partner: string; month: string; lines: PtFeeLine[]; apart: { reg: string; deal: number; amount: number; currency: string }[]; total: number;
  state: PtFeeState; preparedBy: string; approvedBy: string | null; journal: string | null; payRef: string | null; paid: string | null;
}
/** A lead offered to one partner, with a time to answer. */
export interface PtLeadOffer {
  id: string; lead: string; partner: string; customer: PtCustomer; product: string; amount: number; currency: string; close: string;
  days: number; offered: string; due: string; by: string; state: PtLeadState; answered: string | null; answeredBy: string | null; reason: string; reg: string | null;
}
/** A partner's marketing fund for a quarter, in the programme's currency. */
export interface PtFund { partner: string; quarter: string; amount: number; by: string; at: string }
export interface PtClaim {
  id: string; partner: string; quarter: string; activity: string; day: string; amount: number; proofs: { kind: string; ref: string }[];
  by: string; submitted: string; state: PtClaimState; decidedBy: string | null; reason: string; journal: string | null; payRef: string | null; paid: string | null;
}
/** A community post: held until an owner or manager shows it; a post for a tier is seen at that tier or above. */
export interface PtPost {
  id: string; partner: string; by: string; kind: PtPostKind; text: string; tier: PtTierName | null; parent: string | null;
  state: PtPostState; posted: string; decidedBy: string | null; reason: string; reports: number;
}
/** One update a partner's own CRM reads back, in order. */
export interface PtUpdate { format: string; seq: number; id: string; partner_ref: string | null; state: PtRegState; outcome: PtOutcome | null; expires: string | null; deal_stage: string | null }
export interface PtLog { n: number; at: string; who: string; what: string; ref: string; ok: boolean; partner: string }
/** What a partner's person sees: frozen copies of that partner's records only. */
export interface PtView {
  partner: string; name: string; kind: PtKind; state: PtState; tier: PtTierName; benefits: PtBenefits | null; currency: string;
  registrations: readonly { id: string; customer: string; country: string; product: string; amount: number; currency: string; state: PtRegState; outcome: PtOutcome | null; reason: string; expires: string | null; share_bp: number; deal_stage: string | null }[];
  statements: readonly { id: string; month: string; total: number; state: PtFeeState; lines: number }[];
  people: readonly { id: string; account: string; role: PtRole; state: string }[];
}

const ptDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const ptAddDays = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const ptMonthEnd = (m: string): string => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10);
const ptQuarter = (d: string): string => `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
/** Whether a text holds an email address or a phone number (seven or more digits, spaces, dots, dashes and brackets allowed between). */
export const ptHasContact = (t: string): boolean => /[^\s@]+@[^\s@]+\.[^\s@]+/.test(t) || /\+?\d(?:[\s.()\-]*\d){6,}/.test(t);
const ptMonthsBack = (day: string, months: number): string => { const d = new Date(`${day}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - months); return d.toISOString().slice(0, 10); };
/** A customer's name as compared for registrations: one case, no punctuation, no company endings. */
export const ptKey = (name: string, country: string): string =>
  `${normalise(name).replace(/[^\p{L}\p{N} ]/gu, "").replace(/\b(ltd|limited|inc|llc|plc|sa|gmbh|co)\b/gu, "").replace(/\s+/g, " ").trim()}|${country.trim().toUpperCase()}`;
const ptWhole = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
const ptBp = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= 10000;
/** The fee of one won deal: amount x fee x share, rounded once. */
export const ptFee = (amount: number, fee_bp: number, share_bp: number): number => mulDiv(amount, fee_bp * share_bp, 100_000_000);

export class LivePartners {
  programme: PtProgramme | null = null;
  partners: Partner[] = []; people: PtPerson[] = []; regs: Registration[] = []; conflicts: PtConflict[] = []; statements: PtStatement[] = []; log: PtLog[] = [];
  /** The payment partner's door (providers/registry.v1.json bank_transfer); handed in. */
  rail: PayoutRail | null = null;
  offers: PtLeadOffer[] = []; funds: PtFund[] = []; claims: PtClaim[] = []; posts: PtPost[] = [];
  /** A partner's own CRM: its references to our registrations, the content each was sent with, and the updates read back. */
  refs: { partner: string; ref: string; reg: string; hash: string }[] = []; outbox: (PtUpdate & { partner: string; key: string })[] = [];
  private seq: Record<string, number> = {};
  constructor(public crm: LiveCRM, public deals: LiveDeals) {}
  today = (): string => this.crm.today();
  private next(p: string): string { this.seq[p] = (this.seq[p] ?? 0) + 1; return `${p}-${String(this.seq[p]).padStart(3, "0")}`; }
  private role(who: string): string { return this.crm.people.find((p) => p.id === who)?.role ?? ""; }
  private may(who: string, right: string): boolean { return ((PT_REG.roles as Record<string, readonly string[]>)[this.role(who)] ?? []).includes(right); }
  private note(who: string, what: string, ref: string, ok = true, partner = ""): void { this.log.push({ n: this.log.length + 1, at: this.today(), who, what, ref, ok, partner }); }
  partner = (id: string): Partner | undefined => this.partners.find((p) => p.id === id);
  reg = (id: string): Registration | undefined => this.regs.find((r) => r.id === id);
  statement = (id: string): PtStatement | undefined => this.statements.find((s) => s.id === id);
  person = (id: string): PtPerson | undefined => this.people.find((p) => p.id === id);
  benefits(p: Partner): PtBenefits | null { return this.programme?.tiers[p.tier] ?? null; }

  // ---- the programme -------------------------------------------------------------------------------------------------------------
  /** The business's own tiers: each tier's minimum won amount rises, protection days within the register's limit, fees and discounts
   *  in whole basis points. Only an owner or manager sets them; LynkOmni never invents a tier, a fee or a discount. */
  setProgramme(o: { currency: string; tiers: Record<PtTierName, PtBenefits> }, who: string): PtRes {
    if (!this.may(who, "run")) return { ok: false, why: "prt_why_role" };
    if (!/^[A-Z]{3}$/.test(o.currency)) return { ok: false, why: "prt_why_currency" };
    let last = -1;
    for (const t of PT_TIERS) {
      const b = o.tiers[t];
      if (!b || !ptWhole(b.min_won) || b.min_won <= last && t !== PT_TIERS[0]) return { ok: false, why: "prt_why_tier_order" };
      if (!Number.isInteger(b.protection_days) || b.protection_days < 1 || b.protection_days > PT_REG.tiers.protection_days_max) return { ok: false, why: "prt_why_days" };
      if (!ptBp(b.fee_bp) || !ptBp(b.discount_bp)) return { ok: false, why: "prt_why_bp" };
      last = b.min_won;
    }
    if (o.tiers[PT_TIERS[0]!]!.min_won !== 0) return { ok: false, why: "prt_why_tier_order" };
    if (this.programme && this.programme.currency !== o.currency && this.statements.length) return { ok: false, why: "prt_why_currency_fixed" };
    this.programme = { currency: o.currency, tiers: JSON.parse(JSON.stringify(o.tiers)) as Record<PtTierName, PtBenefits>, setBy: who, at: this.today() };
    this.note(who, "programme", o.currency); return { ok: true };
  }

  // ---- partners --------------------------------------------------------------------------------------------------------------------
  /** A partner applies from the portal (by "portal:<account>", who becomes its first admin once approved) or the business invites one. */
  apply(o: { name: string; kind: PtKind; country: string }, by: string): PtRes {
    if (!this.programme) return { ok: false, why: "prt_why_no_programme" };
    const portal = by.startsWith("portal:");
    if (!portal && !this.may(by, "run")) return { ok: false, why: "prt_why_role" };
    if (!o.name.trim()) return { ok: false, why: "prt_why_name" };
    if (!(PT_KINDS as readonly string[]).includes(o.kind)) return { ok: false, why: "prt_why_kind" };
    if (!/^[A-Z]{2}$/.test(o.country)) return { ok: false, why: "prt_why_country" };
    const key = ptKey(o.name, o.country);
    if (this.partners.some((p) => ptKey(p.name, p.country) === key && !["ended", "declined"].includes(p.state))) return { ok: false, why: "prt_why_twice" };
    const id = this.next("PT");
    this.partners.push({ id, name: o.name.trim(), kind: o.kind, country: o.country, account: null, state: "applied", tier: PT_TIERS[0]!, askedBy: by, asked: this.today(), decidedBy: null, decided: null, reason: "", steps: {}, tiers: [] });
    if (portal) this.people.push({ id: this.next("PT_REG"), account: by.slice(7), partner: id, role: PT_REG.portal.first_role as PtRole, state: "waiting", invitedBy: by, joined: null });
    this.note(by, "apply", id, true, id); return { ok: true, id };
  }
  /** An onboarding step is recorded by an owner or manager, with its reference (the signed agreement, the check, the course). */
  recordStep(id: string, step: PtStep, ref: string, who: string): PtRes {
    const p = this.partner(id); if (!p || p.state !== "applied") return { ok: false, why: "prt_why_state" };
    if (!(PT_REG.onboarding.record as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    if (!(PT_STEPS as readonly string[]).includes(step)) return { ok: false, why: "prt_why_step" };
    if (!ref.trim()) return { ok: false, why: "prt_why_ref" };
    p.steps[step] = { by: who, at: this.today(), ref: ref.trim() }; this.note(who, `step_${step}`, id, true, id); return { ok: true };
  }
  missingSteps(p: Partner): PtStep[] { return PT_STEPS.filter((s) => !p.steps[s]); }
  /** Approved only when every onboarding step is recorded, by an owner or manager who did not ask; the partner joins LynkCRM's accounts. */
  decidePartner(id: string, yes: boolean, who: string, reason = ""): PtRes {
    const p = this.partner(id); if (!p || p.state !== "applied") return { ok: false, why: "prt_why_state" };
    if (!(PT_REG.onboarding.approve as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    if (p.askedBy === who) return { ok: false, why: "prt_why_own" };
    if (!yes && !reason.trim()) return { ok: false, why: "prt_why_reason" };
    if (yes && this.missingSteps(p).length) return { ok: false, why: "prt_why_steps" };
    p.decidedBy = who; p.decided = this.today(); p.reason = reason.trim();
    if (!yes) { p.state = "declined"; for (const x of this.people.filter((q) => q.partner === id)) x.state = "removed"; this.note(who, "decline", id, true, id); return { ok: true }; }
    const same = this.crm.accounts.find((a) => !a.gone && ptKey(a.name, a.country) === ptKey(p.name, p.country));
    if (same) { if (same.lifecycle !== "partner") this.crm.editAccount(same.id, "lifecycle", "partner", who); p.account = same.id; }
    else { const r = this.crm.addAccount({ name: p.name, country: p.country, lifecycle: "partner" }, who); if (!r.ok) return { ok: false, why: r.why ?? "prt_why_state" }; p.account = r.id!; }
    p.state = "active"; p.tiers.push({ tier: p.tier, from: this.today(), by: who, reason: "" });
    for (const x of this.people.filter((q) => q.partner === id && q.state === "waiting")) { x.state = "active"; x.joined = this.today(); }
    this.note(who, "approve", id, true, id); return { ok: true };
  }
  /** Suspend, bring back or end a partner, always with a reason; an ended partner's open registrations end with it. */
  setPartnerState(id: string, to: PtState, who: string, reason: string): PtRes {
    const p = this.partner(id); if (!p) return { ok: false, why: "prt_why_state" };
    if (!this.may(who, "run")) return { ok: false, why: "prt_why_role" };
    if (!((PT_REG.moves as Record<string, readonly string[]>)[p.state] ?? []).includes(to) || p.state === "applied") return { ok: false, why: "prt_why_move" };
    if (!reason.trim()) return { ok: false, why: "prt_why_reason" };
    p.state = to; p.reason = reason.trim();
    if (to === "ended") for (const r of this.regs.filter((x) => x.partner === id && ["submitted", "conflict", "approved"].includes(x.state))) { r.state = r.state === "approved" ? "expired" : "rejected"; r.reason ||= "outside_programme"; }
    this.note(who, `state_${to}`, id, true, id); return { ok: true };
  }
  /** What a partner won in the programme's currency over the tier window up to a day: its won registrations' amounts. */
  wonFor(id: string, day: string): number {
    const from = ptMonthsBack(day, PT_REG.tiers.window_months);
    return this.regs.filter((r) => r.partner === id && r.deal !== null).reduce((s, r) => {
      const d = this.deals.deal(r.deal!), won = d ? this.wonDay(d) : null;
      return d && won && won > from && won <= day && d.currency === this.programme?.currency ? s + d.amount : s;
    }, 0);
  }
  /** The tier review only proposes: the highest tier whose minimum the partner's won amount reaches. */
  tierReview(day = this.today()): { partner: string; won: number; now: PtTierName; proposed: PtTierName }[] {
    if (!this.programme) return [];
    return this.partners.filter((p) => p.state === "active").map((p) => {
      const won = this.wonFor(p.id, day);
      const proposed = [...PT_TIERS].reverse().find((t) => won >= this.programme!.tiers[t].min_won) ?? PT_TIERS[0]!;
      return { partner: p.id, won, now: p.tier, proposed };
    });
  }
  /** A person sets the tier; a tier other than the review's proposal needs a reason. */
  setTier(id: string, tier: PtTierName, who: string, reason = ""): PtRes {
    const p = this.partner(id); if (!p || p.state !== "active") return { ok: false, why: "prt_why_state" };
    if (!(PT_REG.tiers.set as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    if (!(PT_TIERS as readonly string[]).includes(tier)) return { ok: false, why: "prt_why_tier" };
    const proposed = this.tierReview().find((x) => x.partner === id)?.proposed;
    if (tier !== proposed && !reason.trim()) return { ok: false, why: "prt_why_reason" };
    if (tier === p.tier) return { ok: false, why: "prt_why_same" };
    p.tier = tier; p.tiers.push({ tier, from: this.today(), by: who, reason: reason.trim() }); this.note(who, "tier", `${id}:${tier}`, true, id); return { ok: true };
  }

  // ---- deal registrations ----------------------------------------------------------------------------------------------------------
  /** The customer's LynkCRM account: by name and country (the same comparison as duplicates). */
  private accountFor(c: PtCustomer): string | null { const k = ptKey(c.name, c.country); return this.crm.accounts.find((a) => !a.gone && a.lifecycle !== "partner" && ptKey(a.name, a.country) === k)?.id ?? null; }
  private sameCustomer(r: Registration, account: string | null, key: string): boolean { return (account !== null && r.account === account) || ptKey(r.customer.name, r.customer.country) === key; }
  /** Is a registration protected on a day? Approved (or converted) and not past its end. */
  protects(r: Registration, day = this.today()): boolean { return (r.state === "approved" || r.state === "converted") && r.expires !== null && day <= r.expires; }
  /** The registration protecting a customer on a day, if any. */
  protectedBy(account: string, day = this.today()): Registration | undefined { return this.regs.find((r) => r.account === account && this.protects(r, day)); }
  private linked(n: number): Registration | undefined { return this.regs.find((r) => r.deal === n); }
  /** A partner's person (or the business's own staff for them) registers a deal. Another partner's protected registration or an open
   *  deal of the business's own on the same customer makes it a conflict for a person to settle. */
  register(partnerId: string, o: { customer: PtCustomer; product: string; amount: number; currency: string; close: string }, by: string): PtRes {
    const p = this.partner(partnerId); if (!p) return { ok: false, why: "prt_why_state" };
    const portal = this.person(by);
    if (portal) { const m = this.mayPortal(by, partnerId, "register", "register", o.customer.name); if (!m.ok) return m; }
    else if (!this.may(by, "register_for") && !this.may(by, "run")) return { ok: false, why: "prt_why_role" };
    const r = this.registerChecked(p, o, by);
    // a portal action is logged once: by the access check, then marked refused when the registration itself was refused
    if (portal) { const last = this.log[this.log.length - 1]!; last.ok = r.ok; if (r.id) last.ref = r.id; }
    else if (r.ok) this.note(by, "register", r.id!, true, partnerId);
    return r;
  }
  private registerChecked(p: Partner, o: { customer: PtCustomer; product: string; amount: number; currency: string; close: string }, by: string): PtRes {
    const partnerId = p.id;
    if (p.state !== "active") return { ok: false, why: "prt_why_not_active" };
    const c = { name: o.customer.name.trim(), country: o.customer.country.trim().toUpperCase(), industry: o.customer.industry.trim() };
    if (!c.name) return { ok: false, why: "prt_why_name" };
    if (!/^[A-Z]{2}$/.test(c.country)) return { ok: false, why: "prt_why_country" };
    if (!o.product.trim()) return { ok: false, why: "prt_why_product" };
    if (!ptWhole(o.amount) || o.amount === 0) return { ok: false, why: "prt_why_amount" };
    if (!/^[A-Z]{3}$/.test(o.currency)) return { ok: false, why: "prt_why_currency" };
    if (!ptDayOk(o.close) || o.close < this.today()) return { ok: false, why: "prt_why_date" };
    const account = this.accountFor(c), key = ptKey(c.name, c.country), b = this.benefits(p)!;
    const live = this.regs.filter((r) => this.sameCustomer(r, account, key) && (["submitted", "conflict"].includes(r.state) || this.protects(r)));
    if (live.some((r) => r.partner === partnerId)) return { ok: false, why: "prt_why_twice" };
    const conflicts: Registration["conflicts"] = live.filter((r) => this.protects(r)).map((r) => ({ kind: "registration", ref: r.id }));
    if (account) for (const d of this.deals.deals.filter((x) => x.account === account && !["won", "lost"].includes(x.stage) && !this.linked(x.n))) conflicts.push({ kind: "deal", ref: String(d.n) });
    const id = this.next("DR");
    this.regs.push({ id, partner: partnerId, by, customer: c, account, product: o.product.trim(), amount: o.amount, currency: o.currency, close: o.close,
      state: conflicts.length ? "conflict" : "submitted", submitted: this.today(), conflicts, decidedBy: null, decided: null, outcome: null, reason: "", share_bp: 10000,
      fee_bp: b.fee_bp, discount_bp: b.discount_bp, expires: null, extended: 0, deal: null });
    return { ok: true, id };
  }
  /** A person settles a registration: approve (for the partner), co-sell with the partner's share, the business's own deal (direct) or
   *  reject; never the person who registered it, and a conflict or a rejection always with a reason. */
  decide(id: string, outcome: PtOutcome, who: string, o: { reason?: string; share_bp?: number; deal?: number } = {}): PtRes {
    const r = this.reg(id); if (!r || !["submitted", "conflict"].includes(r.state)) return { ok: false, why: "prt_why_state" };
    if (!(PT_REG.registration.decide as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    if (r.by === who) return { ok: false, why: "prt_why_own" };
    const reason = (o.reason ?? "").trim();
    if ((r.state === "conflict" || outcome === "rejected" || outcome === "direct") && !reason) return { ok: false, why: "prt_why_reason" };
    if ((outcome === "rejected" || outcome === "direct") && !PT_REASONS.includes(reason)) return { ok: false, why: "prt_why_reason" };
    const p = this.partner(r.partner)!;
    if (outcome === "co_sell" && (!Number.isInteger(o.share_bp) || o.share_bp! <= 0 || o.share_bp! >= 10000)) return { ok: false, why: "prt_why_share" };
    if ((outcome === "partner" || outcome === "co_sell") && p.state !== "active") return { ok: false, why: "prt_why_not_active" };
    const dealConf = r.conflicts.filter((c) => c.kind === "deal").map((c) => Number(c.ref));
    if (o.deal !== undefined && !dealConf.includes(o.deal)) return { ok: false, why: "prt_why_deal" };
    // another partner's protection is honoured: while it lasts, this registration can only be rejected
    if (outcome !== "rejected" && r.conflicts.some((c) => c.kind === "registration" && this.protects(this.reg(c.ref)!))) return { ok: false, why: "prt_why_protected" };
    r.decidedBy = who; r.decided = this.today(); r.outcome = outcome; r.reason = reason;
    if (outcome === "rejected" || outcome === "direct") { r.state = "rejected"; this.note(who, `decide_${outcome}`, id, true, r.partner); return { ok: true }; }
    r.state = "approved"; r.share_bp = outcome === "co_sell" ? o.share_bp! : 10000;
    r.expires = ptAddDays(this.today(), this.benefits(p)!.protection_days);
    const deal = o.deal ?? (dealConf.length === 1 ? dealConf[0] : undefined);
    if (deal !== undefined) { r.deal = deal; r.state = "converted"; }   // the business's own deal now carries the partner
    this.note(who, `decide_${outcome}`, id, true, r.partner); return { ok: true };
  }
  /** Once, before it ends, with a reason. */
  extend(id: string, who: string, reason: string): PtRes {
    const r = this.reg(id); if (!r || r.state !== "approved" || !this.protects(r)) return { ok: false, why: "prt_why_state" };
    if (!(PT_REG.registration.decide as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    if (r.extended >= PT_REG.registration.extend_max) return { ok: false, why: "prt_why_extended" };
    if (!reason.trim()) return { ok: false, why: "prt_why_reason" };
    r.extended++; r.expires = ptAddDays(r.expires!, PT_REG.registration.extend_days); this.note(who, "extend", `${id}:${reason.trim()}`, true, r.partner); return { ok: true };
  }
  /** Approved registrations past their end expire; the business's own deals on a protected customer become channel conflicts. */
  sweep(day = this.today()): { expired: number; found: number } {
    let expired = 0, found = 0;
    for (const r of this.regs.filter((x) => x.state === "approved" && x.expires !== null && day > x.expires)) { r.state = "expired"; expired++; }
    for (const r of this.regs.filter((x) => this.protects(x, day) && x.account)) {
      for (const d of this.deals.deals.filter((x) => x.account === r.account && x.n !== r.deal && !this.linked(x.n) && !this.conflicts.some((c) => c.deal === x.n))) {
        if ((d.stage === "won" || d.stage === "lost") && (this.wonDay(d) ?? d.history.at(-1)?.at ?? "") < r.decided!) continue;
        this.conflicts.push({ id: this.next("CC"), reg: r.id, deal: d.n, found: day, state: "open", outcome: null, share_bp: 0, by: null, at: null, reason: "" }); found++;
      }
    }
    return { expired, found };
  }
  /** A person settles a channel conflict: for the partner (the deal joins the registration), as co-selling with the partner's share,
   *  or for the business (direct), always with a reason. */
  settle(id: string, outcome: Exclude<PtOutcome, "rejected">, who: string, reason: string, share_bp = 0): PtRes {
    const c = this.conflicts.find((x) => x.id === id); if (!c || c.state !== "open") return { ok: false, why: "prt_why_state" };
    if (!(PT_REG.registration.decide as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    const r = this.reg(c.reg)!, d = this.deals.deal(c.deal);
    if (r.by === who || d?.owner === who) return { ok: false, why: "prt_why_own" };
    if (!reason.trim()) return { ok: false, why: "prt_why_reason" };
    if (outcome === "co_sell" && (!Number.isInteger(share_bp) || share_bp <= 0 || share_bp >= 10000)) return { ok: false, why: "prt_why_share" };
    if (outcome !== "direct" && r.deal !== null) return { ok: false, why: "prt_why_has_deal" };
    c.state = "settled"; c.outcome = outcome; c.by = who; c.at = this.today(); c.reason = reason.trim(); c.share_bp = outcome === "co_sell" ? share_bp : outcome === "partner" ? 10000 : 0;
    if (outcome !== "direct") { r.deal = c.deal; r.share_bp = c.share_bp; r.state = "converted"; }
    this.note(who, `settle_${outcome}`, id, true, r.partner); return { ok: true };
  }
  /** An approved registration becomes a LynkCRM deal (and the customer an account when LynkCRM did not know it). */
  convert(id: string, o: { pipeline: string; owner: string }, who: string): PtRes {
    const r = this.reg(id); if (!r || r.state !== "approved") return { ok: false, why: "prt_why_state" };
    if (!this.may(who, "decide")) return { ok: false, why: "prt_why_role" };
    if (!r.account) { const a = this.crm.addAccount({ name: r.customer.name, country: r.customer.country, industry: r.customer.industry }, who); if (!a.ok) return { ok: false, why: a.why ?? "prt_why_state" }; r.account = a.id!; }
    const d = this.deals.open({ name: `${r.product} · ${r.customer.name}`, account: r.account, pipeline: o.pipeline, amount: r.amount, currency: r.currency, close: r.close, owner: o.owner, source: `partner:${r.partner}` }, who);
    if (!d.ok) return { ok: false, why: d.why ?? "prt_why_state" };
    r.deal = Number(d.id); r.state = "converted"; this.note(who, "convert", id, true, r.partner); return { ok: true, id: d.id };
  }

  // ---- fees ------------------------------------------------------------------------------------------------------------------------
  wonDay(d: Deal): string | null { return d.stage === "won" ? (d.reviews.filter((x) => x.outcome === "won").at(-1)?.at ?? null) : null; }
  /** The fee lines a partner earned in a month: each linked deal won in the month, plus the business's own deal won on a customer the
   *  partner protected while the conflict was still open (the deal protection is honoured); each registration once. */
  earned(partnerId: string, month: string): { lines: PtFeeLine[]; apart: PtStatement["apart"] } {
    const p = this.partner(partnerId), cur = this.programme?.currency;
    const lines: PtFeeLine[] = [], apart: PtStatement["apart"] = [];
    if (!p || !(PT_REG.fee_kinds as readonly string[]).includes(p.kind)) return { lines, apart };
    const done = new Set(this.statements.flatMap((s) => s.lines.map((l) => l.reg)).concat(this.statements.flatMap((s) => s.apart.map((l) => l.reg))));
    for (const r of this.regs.filter((x) => x.partner === partnerId && !done.has(x.id))) {
      let deal = r.deal !== null ? this.deals.deal(r.deal) : undefined, prot = false, share = r.share_bp;
      if (!deal) {
        const open = this.conflicts.find((c) => c.reg === r.id && c.state === "open" && this.deals.deal(c.deal)?.stage === "won" && this.protects(r, this.wonDay(this.deals.deal(c.deal)!)!));
        if (open) { deal = this.deals.deal(open.deal); prot = true; share = 10000; }
      }
      const won = deal ? this.wonDay(deal) : null;
      if (!deal || !won || won.slice(0, 7) !== month) continue;
      if (deal.currency !== cur) { apart.push({ reg: r.id, deal: deal.n, amount: deal.amount, currency: deal.currency }); continue; }
      lines.push({ reg: r.id, deal: deal.n, won, amount: deal.amount, fee_bp: r.fee_bp, share_bp: share, fee: ptFee(deal.amount, r.fee_bp, share), protected: prot });
    }
    return { lines, apart };
  }
  prepareStatement(partnerId: string, month: string, who: string): PtRes {
    if (!(PT_REG.fees.prepare as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || ptMonthEnd(month) >= this.today()) return { ok: false, why: "prt_why_month" };
    const { lines, apart } = this.earned(partnerId, month);
    if (!lines.length && !apart.length) return { ok: false, why: "prt_why_nothing" };
    const id = this.next("PS");
    this.statements.push({ id, partner: partnerId, month, lines, apart, total: lines.reduce((s, l) => s + l.fee, 0), state: "draft", preparedBy: who, approvedBy: null, journal: null, payRef: null, paid: null });
    this.note(who, "statement", id, true, partnerId); return { ok: true, id, value: lines.reduce((s, l) => s + l.fee, 0) };
  }
  approveStatement(id: string, who: string): PtRes {
    const s = this.statement(id); if (!s || s.state !== "draft") return { ok: false, why: "prt_why_state" };
    if (!(PT_REG.fees.approve as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    if (s.preparedBy === who) return { ok: false, why: "prt_why_own" };
    s.state = "approved"; s.approvedBy = who; this.note(who, "approve_statement", id, true, s.partner); return { ok: true };
  }
  /** LynkAcc: one journal per statement (key prt:<statement>) that a second person approves there. */
  post(id: string, books: LiveBooks, who: string): PtRes {
    const s = this.statement(id); if (!s || s.state !== "approved") return { ok: false, why: "prt_why_state" };
    if (!this.may(who, "fees")) return { ok: false, why: "prt_why_role" };
    if (!s.total) { s.state = "posted"; return { ok: true, value: 0 }; }
    const res = books.sendKeyed({ date: ptMonthEnd(s.month), lines: [[PT_REG.fees.accounts.expense, s.total, 0], [PT_REG.fees.accounts.payable, 0, s.total]], ref: `${this.partner(s.partner)!.name} ${s.month}`, by: who, key: `prt:${s.id}`, src: "partners" });
    if (!res.ok) return { ok: false, why: res.why ?? "prt_why_state" };
    s.journal = res.id ?? null; s.state = "posted"; this.note(who, "post", id, true, s.partner); return { ok: true, id: res.id ?? undefined, value: s.total };
  }
  /** Paid only through the payment partner; with LynkAcc joined, only once the journal is approved there. */
  pay(id: string, who: string, books: LiveBooks | null = null): PtRes {
    const s = this.statement(id); if (!s) return { ok: false, why: "prt_why_state" };
    if (!this.may(who, "fees")) return { ok: false, why: "prt_why_role" };
    if (books ? s.state !== "posted" || !books.gl.posted(`prt:${s.id}`) : s.state !== "approved") return { ok: false, why: books ? "prt_why_not_in_books" : "prt_why_state" };
    if (!this.rail) return { ok: false, why: "prt_why_rail" };
    if (!s.total) { s.state = "paid"; s.paid = this.today(); return { ok: true }; }
    const sent = this.rail.submit(s.id, [{ person: s.partner, amount: s.total }]);
    if (!sent.ok) return { ok: false, why: sent.why ?? "prt_why_rail" };
    s.payRef = sent.ref ?? s.id; s.state = "sent"; this.note(who, "pay", id, true, s.partner); return { ok: true, id: s.payRef };
  }
  /** The payment partner confirmed (cloud only): paid; LynkAcc clears what was owed. */
  paidConfirmed(payRef: string, date: string, books: LiveBooks | null = null): PtRes {
    const s = this.statements.find((x) => x.payRef === payRef); if (!s || s.state !== "sent") return { ok: false, why: "prt_why_state" };
    if (books) { const r = books.partnerFeesPaid({ date, ref: payRef, amount: s.total, by: "partner" }); if (!r.ok) return { ok: false, why: r.why ?? "prt_why_state" }; }
    s.state = "paid"; s.paid = date; this.note("partner", "paid", s.id, true, s.partner); return { ok: true };
  }
  /** What LynkAcc should hold in partner fees payable (2460): posted statements and fund claims not yet paid. */
  payableOpen(): number { return this.statements.filter((s) => s.state === "posted" || s.state === "sent").reduce((a, s) => a + s.total, 0) + this.claims.filter((c) => c.state === "posted" || c.state === "sent").reduce((a, c) => a + c.amount, 0); }

  // ---- the partner portal ----------------------------------------------------------------------------------------------------------
  /** May this person do this for this partner? Every answer, yes or no, is logged. */
  mayPortal(person: string, partnerId: string, right: PtRight, what: string, ref: string): PtRes {
    const p = this.person(person), pt = this.partner(partnerId);
    const why = !p || p.state !== "active" ? "prt_why_not_in" : p.partner !== partnerId ? "prt_why_not_yours" : !(PT_REG.portal.roles[p.role] as readonly string[]).includes(right) ? "prt_why_portal_role" : !pt || pt.state !== "active" ? "prt_why_not_active" : "";
    this.note(person, what, ref, !why, partnerId);
    return why ? { ok: false, why } : { ok: true };
  }
  /** The business, or an admin of that partner, invites a person (their LynkOmni account) with a role. */
  invite(by: string, account: string, partnerId: string, role: PtRole): PtRes {
    const pt = this.partner(partnerId); if (!pt) return { ok: false, why: "prt_why_state" };
    if (!PT_ROLES.includes(role)) return { ok: false, why: "prt_why_portal_role" };
    if (this.person(by)) { const m = this.mayPortal(by, partnerId, "invite", "invite", account); if (!m.ok) return m; }
    else if (!this.may(by, "run")) return { ok: false, why: "prt_why_role" };
    if (!account.trim()) return { ok: false, why: "prt_why_name" };
    if (this.people.some((x) => x.partner === partnerId && x.account === account.trim() && x.state !== "removed")) return { ok: false, why: "prt_why_twice" };
    const id = this.next("PT_REG"); this.people.push({ id, account: account.trim(), partner: partnerId, role, state: "invited", invitedBy: by, joined: null });
    this.note(by, "invite", id, true, partnerId); return { ok: true, id };
  }
  join(person: string): PtRes { const p = this.person(person); if (!p || p.state !== "invited") return { ok: false, why: "prt_why_state" }; p.state = "active"; p.joined = this.today(); this.note(person, "join", person, true, p.partner); return { ok: true }; }
  /** Nobody changes their own role; an admin of the partner or the business changes another person's. */
  setRole(by: string, person: string, role: PtRole): PtRes {
    const p = this.person(person); if (!p || p.state === "removed") return { ok: false, why: "prt_why_state" };
    if (by === person) { this.note(by, "role", person, false, p.partner); return { ok: false, why: "prt_why_own_role" }; }
    if (!PT_ROLES.includes(role)) return { ok: false, why: "prt_why_portal_role" };
    if (this.person(by)) { const m = this.mayPortal(by, p.partner, "invite", "role", person); if (!m.ok) return m; }
    else if (!this.may(by, "run")) return { ok: false, why: "prt_why_role" };
    p.role = role; this.note(by, "role", `${person}:${role}`, true, p.partner); return { ok: true };
  }
  /** The partner's own records as its person sees them: frozen copies, for that partner alone. */
  portal(person: string): { ok: true; view: PtView } | { ok: false; why: string } {
    const p = this.person(person);
    const m = this.mayPortal(person, p?.partner ?? "", "see", "see", "home");
    if (!m.ok) return { ok: false, why: m.why! };
    const pt = this.partner(p!.partner)!, own = PT_REG.portal.roles[p!.role] as readonly string[];
    const view: PtView = {
      partner: pt.id, name: pt.name, kind: pt.kind, state: pt.state, tier: pt.tier, benefits: this.benefits(pt) ? { ...this.benefits(pt)! } : null, currency: this.programme?.currency ?? "",
      registrations: this.regs.filter((r) => r.partner === pt.id).map((r) => ({ id: r.id, customer: r.customer.name, country: r.customer.country, product: r.product, amount: r.amount, currency: r.currency,
        state: r.state, outcome: r.outcome, reason: r.reason && PT_REASONS.includes(r.reason) ? r.reason : "", expires: r.expires, share_bp: r.share_bp, deal_stage: r.deal !== null ? this.deals.deal(r.deal)?.stage ?? null : null })),
      statements: own.includes("statements") ? this.statements.filter((s) => s.partner === pt.id && s.state !== "draft").map((s) => ({ id: s.id, month: s.month, total: s.total, state: s.state, lines: s.lines.length })) : [],
      people: this.people.filter((x) => x.partner === pt.id && x.state !== "removed").map((x) => ({ id: x.id, account: x.account, role: x.role, state: x.state })),
    };
    return { ok: true, view: JSON.parse(JSON.stringify(view)) as PtView };
  }
  /** One registration through the portal: another partner's is refused and logged. */
  portalRegistration(person: string, id: string): { ok: true; reg: PtView["registrations"][number] } | { ok: false; why: string } {
    const r = this.reg(id), p = this.person(person);
    const m = this.mayPortal(person, r?.partner ?? `?${id}`, "see", "registration", id);
    if (!m.ok || !p) return { ok: false, why: m.why ?? "prt_why_not_in" };
    const v = this.portal(person); if (!v.ok) return v;
    return { ok: true, reg: v.view.registrations.find((x) => x.id === id)! };
  }

  // ---- leads offered to partners ------------------------------------------------------------------------------------------------
  /** An owner or manager offers a lead to one active partner at a time, with a time to answer in days. A customer another partner
   *  protects is never offered. */
  offerLead(o: { lead: string; customer: PtCustomer; product: string; amount: number; currency: string; close: string }, partnerId: string, days: number, who: string): PtRes {
    if (!(PT_REG.leads.offer as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    const p = this.partner(partnerId); if (!p || p.state !== "active") return { ok: false, why: "prt_why_not_active" };
    if (!Number.isInteger(days) || days < 1 || days > PT_REG.leads.answer_days.max) return { ok: false, why: "prt_why_days" };
    this.sweepLeads();
    if (!o.lead.trim()) return { ok: false, why: "prt_why_name" };
    if (this.offers.some((x) => x.lead === o.lead && (x.state === "offered" || x.state === "accepted"))) return { ok: false, why: "prt_why_offered" };
    const c = { name: o.customer.name.trim(), country: o.customer.country.trim().toUpperCase(), industry: o.customer.industry.trim() };
    if (!c.name) return { ok: false, why: "prt_why_name" };
    if (!/^[A-Z]{2}$/.test(c.country)) return { ok: false, why: "prt_why_country" };
    if (!o.product.trim()) return { ok: false, why: "prt_why_product" };
    if (!ptWhole(o.amount) || o.amount === 0) return { ok: false, why: "prt_why_amount" };
    if (!/^[A-Z]{3}$/.test(o.currency)) return { ok: false, why: "prt_why_currency" };
    if (!ptDayOk(o.close) || o.close < this.today()) return { ok: false, why: "prt_why_date" };
    const account = this.accountFor(c), key = ptKey(c.name, c.country);
    if (this.regs.some((r) => r.partner !== partnerId && this.sameCustomer(r, account, key) && this.protects(r))) return { ok: false, why: "prt_why_protected" };
    const id = this.next("LO"), due = ptAddDays(this.today(), days);
    this.offers.push({ id, lead: o.lead.trim(), partner: partnerId, customer: c, product: o.product.trim(), amount: o.amount, currency: o.currency, close: o.close,
      days, offered: this.today(), due, by: who, state: "offered", answered: null, answeredBy: null, reason: "", reg: null });
    this.note(who, "offer_lead", id, true, partnerId); return { ok: true, id };
  }
  /** Offers not answered by the end of their time come back to the business. */
  sweepLeads(day = this.today()): number {
    let n = 0;
    for (const x of this.offers) if (x.state === "offered" && x.due < day) { x.state = "expired"; n++; this.note("cloud", "lead_expired", x.id, true, x.partner); }
    return n;
  }
  /** The partner's person accepts (it becomes the partner's approved registration, protected from today) or declines with a reason. */
  answerLead(id: string, yes: boolean, person: string, reason = ""): PtRes {
    this.sweepLeads();
    const x = this.offers.find((y) => y.id === id);
    const m = this.mayPortal(person, x?.partner ?? `?${id}`, "leads", yes ? "accept_lead" : "decline_lead", id); if (!m.ok) return m;
    if (!x || x.state !== "offered") { this.log[this.log.length - 1]!.ok = false; return { ok: false, why: x?.state === "expired" ? "prt_why_expired" : "prt_why_state" }; }
    if (!yes && !PT_DECLINE_REASONS.includes(reason)) { this.log[this.log.length - 1]!.ok = false; return { ok: false, why: "prt_why_reason" }; }
    x.answered = this.today(); x.answeredBy = person;
    if (!yes) { x.state = "declined"; x.reason = reason; return { ok: true }; }
    const p = this.partner(x.partner)!, b = this.benefits(p)!, rid = this.next("DR");
    this.regs.push({ id: rid, partner: p.id, by: person, customer: { ...x.customer }, account: this.accountFor(x.customer), product: x.product, amount: x.amount, currency: x.currency, close: x.close,
      state: "approved", submitted: this.today(), conflicts: [], decidedBy: x.by, decided: this.today(), outcome: "partner", reason: "", share_bp: 10000,
      fee_bp: b.fee_bp, discount_bp: b.discount_bp, expires: ptAddDays(this.today(), b.protection_days), extended: 0, deal: null });
    x.state = "accepted"; x.reg = rid; return { ok: true, id: rid };
  }
  /** Each partner's time to answer: offers, answers and the average days to answer in tenths of a day, rounded once. */
  responseTimes(): { partner: string; offered: number; accepted: number; declined: number; expired: number; avgTenths: number | null }[] {
    return this.partners.filter((p) => this.offers.some((x) => x.partner === p.id)).map((p) => {
      const mine = this.offers.filter((x) => x.partner === p.id), answered = mine.filter((x) => x.answered !== null);
      const days = answered.reduce((a, x) => a + Math.round((Date.parse(`${x.answered}T00:00:00Z`) - Date.parse(`${x.offered}T00:00:00Z`)) / 864e5), 0);
      return { partner: p.id, offered: mine.length, accepted: mine.filter((x) => x.state === "accepted").length, declined: mine.filter((x) => x.state === "declined").length,
        expired: mine.filter((x) => x.state === "expired").length, avgTenths: answered.length ? mulDiv(days, 10, answered.length) : null };
    });
  }

  // ---- marketing funds -------------------------------------------------------------------------------------------------------------
  /** An owner or manager budgets a partner's fund for a quarter (YYYY-Qn) in the programme's currency; never below what is claimed. */
  setFund(partnerId: string, quarter: string, amount: number, who: string): PtRes {
    if (!(PT_REG.funds.budget as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    const p = this.partner(partnerId); if (!p || p.state !== "active") return { ok: false, why: "prt_why_not_active" };
    if (!this.programme) return { ok: false, why: "prt_why_programme" };
    if (!/^\d{4}-Q[1-4]$/.test(quarter)) return { ok: false, why: "prt_why_quarter" };
    if (!ptWhole(amount)) return { ok: false, why: "prt_why_amount" };
    if (amount < this.fundUsed(partnerId, quarter)) return { ok: false, why: "prt_why_below_claimed" };
    const f = this.funds.find((x) => x.partner === partnerId && x.quarter === quarter);
    if (f) { f.amount = amount; f.by = who; f.at = this.today(); } else this.funds.push({ partner: partnerId, quarter, amount, by: who, at: this.today() });
    this.note(who, "fund", `${partnerId}:${quarter}`, true, partnerId); return { ok: true, value: amount };
  }
  /** What the claims not rejected already hold of a fund (claims waiting for a decision included). */
  fundUsed(partnerId: string, quarter: string): number { return this.claims.filter((c) => c.partner === partnerId && c.quarter === quarter && c.state !== "rejected").reduce((a, c) => a + c.amount, 0); }
  fundLeft(partnerId: string, quarter: string): number { return (this.funds.find((x) => x.partner === partnerId && x.quarter === quarter)?.amount ?? 0) - this.fundUsed(partnerId, quarter); }
  /** A claim from the partner's person (or the business for them): the activity, its day in the fund's quarter, within claim_days,
   *  the amount (never above what is left) and at least one proof (a kept file's reference). */
  claim(partnerId: string, o: { quarter: string; activity: string; day: string; amount: number; proofs: { kind: string; ref: string }[] }, by: string): PtRes {
    const portal = this.person(by);
    if (portal) { const m = this.mayPortal(by, partnerId, "funds", "claim", o.activity); if (!m.ok) return m; }
    else if (!this.may(by, "run")) return { ok: false, why: "prt_why_role" };
    const fail = (why: string): PtRes => { if (portal) this.log[this.log.length - 1]!.ok = false; return { ok: false, why }; };
    if (!this.funds.some((x) => x.partner === partnerId && x.quarter === o.quarter)) return fail("prt_why_no_fund");
    if (!o.activity.trim()) return fail("prt_why_activity");
    if (!ptDayOk(o.day) || ptQuarter(o.day) !== o.quarter || o.day > this.today()) return fail("prt_why_date");
    if (ptAddDays(o.day, PT_REG.funds.claim_days) < this.today()) return fail("prt_why_too_late");
    if (!ptWhole(o.amount) || o.amount === 0) return fail("prt_why_amount");
    if (!o.proofs.length || o.proofs.some((x) => !PT_PROOF_KINDS.includes(x.kind) || !x.ref.trim())) return fail("prt_why_proof");
    if (o.amount > this.fundLeft(partnerId, o.quarter)) return fail("prt_why_over_fund");
    const id = this.next("MC");
    this.claims.push({ id, partner: partnerId, quarter: o.quarter, activity: o.activity.trim(), day: o.day, amount: o.amount, proofs: o.proofs.map((x) => ({ kind: x.kind, ref: x.ref.trim() })),
      by, submitted: this.today(), state: "submitted", decidedBy: null, reason: "", journal: null, payRef: null, paid: null });
    if (portal) this.log[this.log.length - 1]!.ref = id; else this.note(by, "claim", id, true, partnerId);
    return { ok: true, id };
  }
  /** An owner or manager who did not make the claim approves it, or rejects it with a reason. */
  decideClaim(id: string, yes: boolean, who: string, reason = ""): PtRes {
    const c = this.claims.find((x) => x.id === id); if (!c || c.state !== "submitted") return { ok: false, why: "prt_why_state" };
    if (!(PT_REG.funds.approve as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    if (c.by === who) return { ok: false, why: "prt_why_own" };
    if (!yes && !reason.trim()) return { ok: false, why: "prt_why_reason" };
    c.state = yes ? "approved" : "rejected"; c.decidedBy = who; c.reason = reason.trim();
    this.note(who, yes ? "approve_claim" : "reject_claim", id, true, c.partner); return { ok: true };
  }
  /** LynkAcc: one journal per approved claim (key mdf:<claim>) that a second person approves there. */
  postClaim(id: string, books: LiveBooks, who: string): PtRes {
    const c = this.claims.find((x) => x.id === id); if (!c || c.state !== "approved") return { ok: false, why: "prt_why_state" };
    if (!this.may(who, "fees")) return { ok: false, why: "prt_why_role" };
    const res = books.sendKeyed({ date: this.today(), lines: [[PT_REG.funds.accounts.expense, c.amount, 0], [PT_REG.funds.accounts.payable, 0, c.amount]], ref: `${this.partner(c.partner)!.name} ${c.activity}`, by: who, key: `mdf:${c.id}`, src: "partners" });
    if (!res.ok) return { ok: false, why: res.why ?? "prt_why_state" };
    c.journal = res.id ?? null; c.state = "posted"; this.note(who, "post_claim", id, true, c.partner); return { ok: true, id: res.id ?? undefined, value: c.amount };
  }
  /** Paid only through the payment partner; with LynkAcc joined, only once the journal is approved there. */
  payClaim(id: string, who: string, books: LiveBooks | null = null): PtRes {
    const c = this.claims.find((x) => x.id === id); if (!c) return { ok: false, why: "prt_why_state" };
    if (!this.may(who, "fees")) return { ok: false, why: "prt_why_role" };
    if (books ? c.state !== "posted" || !books.gl.posted(`mdf:${c.id}`) : c.state !== "approved") return { ok: false, why: books ? "prt_why_not_in_books" : "prt_why_state" };
    if (!this.rail) return { ok: false, why: "prt_why_rail" };
    const sent = this.rail.submit(c.id, [{ person: c.partner, amount: c.amount }]);
    if (!sent.ok) return { ok: false, why: sent.why ?? "prt_why_rail" };
    c.payRef = sent.ref ?? c.id; c.state = "sent"; this.note(who, "pay_claim", id, true, c.partner); return { ok: true, id: c.payRef };
  }
  /** The payment partner confirmed (cloud only): paid; LynkAcc clears what was owed to the partner. */
  claimPaid(payRef: string, date: string, books: LiveBooks | null = null): PtRes {
    const c = this.claims.find((x) => x.payRef === payRef); if (!c || c.state !== "sent") return { ok: false, why: "prt_why_state" };
    if (books) { const r = books.partnerFeesPaid({ date, ref: payRef, amount: c.amount, by: "partner" }); if (!r.ok) return { ok: false, why: r.why ?? "prt_why_state" }; }
    c.state = "paid"; c.paid = date; this.note("partner", "claim_paid", c.id, true, c.partner); return { ok: true };
  }

  // ---- the partner community -------------------------------------------------------------------------------------------------------
  /** A partner's person (or the business) writes a post or a reply. A partner's post is held until an owner or manager shows it; the
   *  business's own post shows at once. A post holding an email address or a phone number is refused. */
  writePost(by: string, o: { kind: PtPostKind; text: string; audience: "all" | "tier"; parent?: string }): PtRes {
    const portal = this.person(by), partnerId = portal?.partner ?? "";
    if (portal) { const m = this.mayPortal(by, partnerId, "community", "post", o.kind); if (!m.ok) return m; }
    else if (!(PT_REG.community.moderate as readonly string[]).includes(this.role(by))) return { ok: false, why: "prt_why_role" };
    const fail = (why: string): PtRes => { if (portal) this.log[this.log.length - 1]!.ok = false; return { ok: false, why }; };
    const text = o.text.trim();
    if (!PT_POST_KINDS.includes(o.kind)) return fail("prt_why_kind");
    if (!text || [...text].length > PT_REG.community.text_max) return fail("prt_why_text");
    if (ptHasContact(text)) return fail("prt_why_contact");
    if (!(PT_REG.community.audience as readonly string[]).includes(o.audience)) return fail("prt_why_audience");
    const parent = o.parent ? this.posts.find((x) => x.id === o.parent) : undefined;
    if (o.parent && (!parent || parent.state !== "shown" || parent.parent)) return fail("prt_why_state");
    const tier = o.audience === "tier" ? (portal ? this.partner(partnerId)!.tier : PT_TIERS[PT_TIERS.length - 1]!) : null, id = this.next("CP");
    this.posts.push({ id, partner: partnerId, by, kind: o.kind, text, tier: parent ? parent.tier : tier, parent: parent?.id ?? null, state: portal ? "held" : "shown",
      posted: this.today(), decidedBy: portal ? null : by, reason: "", reports: 0 });
    if (portal) this.log[this.log.length - 1]!.ref = id; else this.note(by, "post", id);
    return { ok: true, id };
  }
  /** An owner or manager shows a held post, or removes any post with a reason. */
  moderate(id: string, show: boolean, who: string, reason = ""): PtRes {
    const x = this.posts.find((y) => y.id === id); if (!x || x.state === "removed") return { ok: false, why: "prt_why_state" };
    if (!(PT_REG.community.moderate as readonly string[]).includes(this.role(who))) return { ok: false, why: "prt_why_role" };
    if (show) { if (x.state !== "held") return { ok: false, why: "prt_why_state" }; x.state = "shown"; }
    else { if (!PT_REMOVE_REASONS.includes(reason)) return { ok: false, why: "prt_why_reason" }; x.state = "removed"; x.reason = reason; }
    x.decidedBy = who; this.note(who, show ? "show_post" : "remove_post", id, true, x.partner); return { ok: true };
  }
  /** Whether a partner may see a post: shown, and for all or for its tier and above. */
  private seesPost(partnerId: string, x: PtPost): boolean {
    const p = this.partner(partnerId); if (!p || x.state !== "shown") return false;
    return x.tier === null || PT_TIERS.indexOf(p.tier) >= PT_TIERS.indexOf(x.tier);
  }
  /** A partner's person reports a post they can see: it is held again for a moderator. */
  report(id: string, person: string): PtRes {
    const x = this.posts.find((y) => y.id === id), p = this.person(person);
    const m = this.mayPortal(person, p?.partner ?? "", "see", "report", id); if (!m.ok) return m;
    if (!x || !this.seesPost(p!.partner, x)) { this.log[this.log.length - 1]!.ok = false; return { ok: false, why: "prt_why_state" }; }
    x.reports += 1; x.state = "held"; return { ok: true };
  }
  /** The community as a partner's person sees it: shown posts for their tier, and their own partner's posts still held. */
  feed(person: string): { ok: true; posts: readonly Readonly<PtPost>[] } | { ok: false; why: string } {
    const p = this.person(person);
    const m = this.mayPortal(person, p?.partner ?? "", "see", "community", "feed"); if (!m.ok) return { ok: false, why: m.why! };
    const mine = this.posts.filter((x) => this.seesPost(p!.partner, x) || (x.partner === p!.partner && x.state === "held"));
    return { ok: true, posts: JSON.parse(JSON.stringify(mine)) as PtPost[] };
  }

  // ---- partners that keep their own CRM --------------------------------------------------------------------------------------------
  /** A registration sent through the open API by the partner's person (their API key): the partner's own reference makes it the same
   *  registration when sent again with the same content; other content under the same reference is refused. Every call is logged. */
  importRegistration(person: string, msg: unknown): PtRes {
    const p = this.person(person), partnerId = p?.partner ?? "";
    const m = this.mayPortal(person, partnerId, "register", "api_in", "registration"); if (!m.ok) return m;
    const fail = (why: string): PtRes => { this.log[this.log.length - 1]!.ok = false; return { ok: false, why }; };
    const x = (msg && typeof msg === "object" ? msg : {}) as Record<string, unknown>, c = (x["customer"] && typeof x["customer"] === "object" ? x["customer"] : {}) as Record<string, unknown>;
    if (x["format"] !== PT_REG.exchange.formats.in) return fail("prt_why_format");
    const ref = typeof x["partner_ref"] === "string" ? x["partner_ref"] : "";
    if (!/^[A-Za-z0-9._:-]+$/.test(ref) || ref.length > PT_REG.exchange.ref_max) return fail("prt_why_ref");
    const str = (v: unknown): string => (typeof v === "string" ? v : ""), num = (v: unknown): number => (typeof v === "number" ? v : NaN);
    const body = { customer: { name: str(c["name"]), country: str(c["country"]), industry: str(c["industry"]) }, product: str(x["product"]), amount: num(x["amount"]), currency: str(x["currency"]), close: str(x["close"]) };
    const hash = JSON.stringify(body), seen = this.refs.find((r) => r.partner === partnerId && r.ref === ref);
    if (seen) { if (seen.hash !== hash) return fail("prt_why_changed"); this.log[this.log.length - 1]!.ref = seen.reg; return { ok: true, id: seen.reg, value: 0 }; }
    const r = this.registerChecked(this.partner(partnerId)!, body, person);
    if (!r.ok) return fail(r.why!);
    this.refs.push({ partner: partnerId, ref, reg: r.id!, hash }); this.log[this.log.length - 1]!.ref = r.id!;
    return { ok: true, id: r.id, value: 1 };
  }
  /** The updates the partner's own CRM reads back: only its own registrations, each change once, in order after the last seq it read;
   *  never a customer's contact details. */
  exportUpdates(person: string, after = 0): { ok: true; updates: readonly PtUpdate[] } | { ok: false; why: string } {
    const p = this.person(person), partnerId = p?.partner ?? "";
    const m = this.mayPortal(person, partnerId, "see", "api_out", String(after)); if (!m.ok) return { ok: false, why: m.why! };
    for (const r of this.regs.filter((y) => y.partner === partnerId)) {
      const stage = r.deal !== null ? this.deals.deal(r.deal)?.stage ?? null : null, key = JSON.stringify([r.state, r.outcome, r.expires, stage]);
      const last = [...this.outbox].reverse().find((u) => u.partner === partnerId && u.id === r.id);
      if (last?.key === key) continue;
      this.outbox.push({ format: PT_REG.exchange.formats.out, seq: this.outbox.filter((u) => u.partner === partnerId).length + 1, id: r.id, partner_ref: this.refs.find((y) => y.reg === r.id)?.ref ?? null,
        state: r.state, outcome: r.outcome, expires: r.expires, deal_stage: stage, partner: partnerId, key });
    }
    const out = this.outbox.filter((u) => u.partner === partnerId && u.seq > after).map(({ partner: _p, key: _k, ...u }) => u);
    return { ok: true, updates: JSON.parse(JSON.stringify(out)) as PtUpdate[] };
  }

  // ---- doors -----------------------------------------------------------------------------------------------------------------------
  /** LynkAcc: frozen copies of the fee statements, their journals and what is still owed. */
  accRows(): readonly { id: string; partner: string; month: string; total: number; state: PtFeeState; journal: string | null; paid: string | null }[] {
    return Object.freeze(this.statements.map((s) => Object.freeze({ id: s.id, partner: this.partner(s.partner)?.name ?? s.partner, month: s.month, total: s.total, state: s.state, journal: s.journal, paid: s.paid })));
  }
}
