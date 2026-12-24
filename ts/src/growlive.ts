/** LynkGrow's campaigns and journeys (enterprise step 8, Johnny's CRM-07; requirements MKT-001 to MKT-004; rules in
 *  catalog/campaigns.v1.json, read through ts/src/campaigns.generated.ts, on the rights of catalog/enterprise.v1.json).
 *  A business keeps its audience, consents and suppressions here and builds campaigns as journeys of sends, waits, splits and
 *  experiments with a goal. A campaign is a draft until it has been simulated (nothing written or sent) and tested on the business's
 *  own test list; someone other than its builder approves it; then it is launched, paused or closed. Every send checks, in this
 *  order: unsubscribed, hard bounce, too many soft bounces, complaint, do not contact, consent asked for that channel (and LynkCRM's
 *  consent when the contact is kept there), an address for the channel, and the frequency cap, which the business can only lower.
 *  Unsubscribing, a complaint or a hard bounce takes the contact out of every running journey at once. Every send, skip, bounce,
 *  complaint and unsubscribe is in the compliance log. Attribution is a view of touches, never proof. Leads from forms and replies go
 *  into LynkCRM's own lead engine through a door handed in (grLeadsDoor); LynkCRM's consent through grCrmDoor. */
import { CAMPAIGNS } from "./campaigns.generated.js";
import { ENTERPRISE } from "./enterprise.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { LiveLeads } from "./leadlive.js";
import type { LiveCRM } from "./crmlive.js";

const GR = CAMPAIGNS;
export type GrRole = (typeof GR.roles)[number];
export type GrChannel = keyof typeof GR.channels;
export type GrState = (typeof GR.states)[number];
export type GrSkip = (typeof GR.skip_reasons)[number];
export type GrSuppression = (typeof GR.suppressions)[number];
export type GrEventKind = (typeof GR.journey.events)[number];
export type GrLogKind = (typeof GR.log)[number];
export type GrModel = (typeof GR.attribution.models)[number];
export type GrOp = (typeof GR.segment.operators)[number];
export interface GrRes { ok: boolean; why?: string; id?: string; value?: number }
export interface GrPerson { id: string; name: string; role: GrRole; business: string }
export interface GrConsent { given: boolean; basis: string; at: number }
export interface GrContact {
  key: string; name: string; email: string; phone: string; app: boolean; country: string; language: string; lifecycle: string; industry: string; source: string; score: number;
  consents: Record<string, GrConsent[]>; events: { kind: GrEventKind; campaign: string; at: number; /** What a purchase was worth, in the business's minor units. */ amount?: number }[];
}
export interface GrRule { field: string; op: GrOp; value: string | number | boolean | readonly string[] }
export interface GrSegment { id: string; name: string; kind: "static" | "dynamic"; keys: string[]; rules: GrRule[] }
export interface GrVariant { name: string; bp: number; to: number }
export interface GrStep {
  kind: (typeof GR.journey.steps)[number]; channel?: GrChannel; message?: string; days?: number;
  event?: GrEventKind; rule?: GrRule; yes?: number; no?: number; variants?: GrVariant[]; holdout_bp?: number; to?: number;
}
export interface GrCampaign {
  id: string; business: string; name: string; builder: string; segment: string; steps: GrStep[]; goal: GrEventKind | null; domain: string | null;
  /** When each message goes: at once (left out) or at each person's best time (ts/src/growtime.ts); part of what is approved. */ timing?: "best";
  state: GrState; simulated: string | null; tested: string | null; /** Everyone who built or changed it: none of them approves it. */ hands: string[]; approvedBy: string | null; launched: number | null; closed: number | null; why: string;
}
export interface GrEntry { key: string; campaign: string; pc: number; until: number; state: "active" | "waiting" | "done" | "exited" | "goal"; why: string; at: number; variant: string | null; /** The group each experiment gave this person, by step. */ groups?: Record<number, string>; path: number[]; /** The step a message waits at for its time, and how this person is timed. */ held?: number; timed?: "best" | "now" }
export interface GrSend { id: string; key: string; campaign: string; channel: GrChannel; message: string; at: number; pc: number; test: boolean; variant: string | null; /** It never arrived: no touch for attribution. */ failed?: boolean }
export interface GrLog { at: number; kind: GrLogKind; who: string; campaign: string; key: string; channel: string; why: string }
export interface GrDomain { name: string; state: (typeof GR.domains.states)[number]; records: Record<string, boolean>; at: number }
export interface GrPreview { matched: number; eligible: number; skipped: Partial<Record<GrSkip, number>>; sample: string[] }
export interface GrStepReport { pc: number; kind: string; channel: string | null; reached: number; sent: number; skipped: Partial<Record<GrSkip, number>>; yes: number; no: number; variants: Record<string, number> }
export interface GrSimulation { entered: number; notEntered: Partial<Record<GrSkip, number>>; steps: GrStepReport[]; goal: number; exited: number; written: 0 }
export interface GrGroupResult { group: string; people: number; goal: number; rate: number; /** Rate above the holdout, in basis points; null without a holdout or with too few people. */ lift: number | null }
export interface GrExperiment { pc: number; label: "view"; enough: boolean; groups: GrGroupResult[] }
export interface GrAttribution { model: GrModel; label: "view"; rows: { campaign: string; credit: number }[]; untouched: number; total: number }

/** The message provider (a sandbox here): queues a message and returns its id. A test send is marked so. */
export interface GrOutbox { send(m: { id: string; key: string; channel: GrChannel; to: string; message: string; test: boolean }): void; count: number; /** Is this channel signed where the business is? Left out: every channel (tests and samples). */ ready?(ch: GrChannel): boolean }
/** When a message to this person may go (now or later), and a lower weekly limit for a tired person (ts/src/growtime.ts). */
export interface GrTiming { when(c: GrContact, ch: GrChannel, campaign: GrCampaign, e: GrEntry): number; limit(key: string, ch: GrChannel): number | null; /** The same rules on a copy, for a simulation. */ twin(G: LiveGrow): GrTiming }
/** The email partner's check of a sending domain's records (sandbox). */
export interface GrDomainCheck { check(name: string): Record<string, boolean> }
/** LynkCRM's consent, for contacts kept there (one engine, many doors: LynkCRM owns consent; LynkGrow honours it at once). */
export interface GrCrmConsent { mayMarket(email: string, phone: string, channel: string): boolean | null; withdraw(email: string, phone: string, channel: string, who: string): void; /** The person gave this consent again themselves. */ give?(email: string, phone: string, channel: string, who: string): void }
/** LynkCRM's lead engine: a form or a reply becomes a lead there with its source, campaign and consent. */
export interface GrLeads { capture(c: GrContact, source: string, campaign: string, consents: string[], who: string): GrRes }

export const grOutbox = (): GrOutbox & { sent: { id: string; channel: GrChannel; test: boolean }[] } => {
  const box = { count: 0, sent: [] as { id: string; channel: GrChannel; test: boolean }[], send(m: { id: string; channel: GrChannel; test: boolean }) { box.count++; box.sent.push({ id: m.id, channel: m.channel, test: m.test }); } };
  return box;
};
/** Sandbox domain check: every record is found when the business has added them (the sandbox keeps its own list). */
export const grDomainCheck = (added: Set<string>): GrDomainCheck => ({ check: (name) => Object.fromEntries(GR.domains.records.map((r) => [r, added.has(name)])) });
export const grCrmDoor = (crm: LiveCRM): GrCrmConsent => ({
  mayMarket: (email, phone, channel) => { const c = crm.contactFor(email, phone); return c ? crm.mayContact(c.id, channel, true) : null; },
  withdraw: (email, phone, channel, who) => { const c = crm.contactFor(email, phone); if (c) crm.consent(c.id, channel, false, who); },
  give: (email, phone, channel, who) => { const c = crm.contactFor(email, phone); if (c) crm.consent(c.id, channel, true, who); },
});
export const grLeadsDoor = (leads: LiveLeads): GrLeads => ({
  capture: (c, source, campaign, consents, who) => {
    const r = leads.capture({ name: c.name, email: c.email, phone: c.phone, country: c.country, language: c.language, source, campaign, consents }, who);
    return r.ok ? { ok: true, id: r.id } : { ok: false, why: r.why };
  },
});

const GR_DAY = 1440;
const grMailPrint = (email: string): string => shaHex(sha256(shaUtf8(email.trim().toLowerCase())));
export function grPrint(c: Pick<GrCampaign, "segment" | "steps" | "goal" | "domain" | "timing">): string {
  return shaHex(sha256(shaUtf8(JSON.stringify({ segment: c.segment, steps: c.steps, goal: c.goal, domain: c.domain, ...(c.timing ? { timing: c.timing } : {}) }))));
}
const grCmp = (a: unknown, op: GrOp, b: unknown): boolean => {
  if (op === "in") return Array.isArray(b) && b.includes(a as string);
  if (op === "eq") return a === b; if (op === "ne") return a !== b;
  if (typeof a !== "number" || typeof b !== "number") return false;
  return op === "gt" ? a > b : op === "gte" ? a >= b : op === "lt" ? a < b : a <= b;
};
const grRight = (role: GrRole, right: string): boolean => ((ENTERPRISE.roles.base as unknown as Record<string, Record<string, readonly string[]>>)[role]?.grow ?? []).includes(right);
/** Each contact's address for a channel; in-app needs the app. */
const grAddress = (c: GrContact, ch: GrChannel): string => ch === "email" ? c.email : ch === "text" ? c.phone : c.app ? c.key : "";

export class LiveGrow {
  contacts = new Map<string, GrContact>(); segments: GrSegment[] = []; campaigns: GrCampaign[] = []; entries: GrEntry[] = []; sends: GrSend[] = []; log: GrLog[] = [];
  domains = new Map<string, GrDomain>(); seeds: { name: string; email: string; phone?: string }[] = [];
  suppressed = new Map<string, Map<string, Set<GrSuppression>>>();
  softs = new Map<string, number[]>();
  caps: { per: Record<GrChannel, number>; all: number } = { per: { ...GR.caps.per_channel }, all: GR.caps.all_channels };
  leadsMade = new Set<string>();
  /** Quiet hours, best time and tired people (ts/src/growtime.ts), set by the host. */
  timing: GrTiming | null = null;
  /** Fingerprints of the emails of people deleted at their own request: a later list never brings them back into messages. */
  forgotten = new Set<string>();
  private n = 0; private recent = new Map<string, GrSend[]>();
  constructor(public people: readonly GrPerson[], public business: string, public now: () => number, public outbox: GrOutbox = grOutbox(),
    public domainCheck: GrDomainCheck = grDomainCheck(new Set()), public crm: GrCrmConsent | null = null, public leads: GrLeads | null = null) {}

  private id(p: string): string { this.n++; return `${p}${this.n}`; }
  /** One person may be kept under several records: whoever shares an email address or a phone number is messaged as one. */
  private byAddress = new Map<string, Set<string>>();
  private norm(c: GrContact, ch: GrChannel): string { return ch === "email" ? c.email.trim().toLowerCase() : ch === "text" ? c.phone.replace(/[^+\d]/g, "") : ""; }
  private put(c: GrContact): void {
    const old = this.contacts.get(c.key);
    for (const ch of ["email", "text"] as const) {
      const was = old ? this.norm(old, ch) : "", is = this.norm(c, ch);
      if (was && was !== is) this.byAddress.get(`${ch}|${was}`)?.delete(c.key);
      if (is) { const k = `${ch}|${is}`; (this.byAddress.get(k) ?? this.byAddress.set(k, new Set()).get(k)!).add(c.key); }
    }
    this.contacts.set(c.key, c);
  }
  /** The records that share this one's address on a channel (itself included). */
  private same(key: string, ch: GrChannel | "all"): readonly string[] {
    const c = this.contacts.get(key); if (!c || ch === "in_app") return [key];
    const out = new Set([key]);
    for (const x of ch === "all" ? (["email", "text"] as const) : [ch]) { const a = this.norm(c, x), s = a ? this.byAddress.get(`${x}|${a}`) : undefined; if (s && s.size > 1) for (const k of s) out.add(k); }
    return out.size === 1 ? [key] : [...out];
  }
  private person(who: string): GrPerson | undefined { return this.people.find((p) => p.id === who && p.business === this.business); }
  private may(who: string, right: string, list?: readonly string[]): GrPerson | null {
    const p = this.person(who);
    return p && grRight(p.role, right) && (!list || list.includes(p.role)) ? p : null;
  }
  private note(kind: GrLogKind, who: string, campaign = "", key = "", channel = "", why = ""): void { this.log.push({ at: this.now(), kind, who, campaign, key, channel, why }); }
  campaign = (id: string): GrCampaign | undefined => this.campaigns.find((c) => c.id === id);

  // ---- audience ----------------------------------------------------------------------------------------------------------------
  /** Contacts come in from LynkCRM, a checked file or a form; consent is what each person gave, channel by channel, with its basis. */
  addContacts(rows: readonly (Partial<GrContact> & { key: string; consent?: Record<string, string> })[], who: string): GrRes {
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    let n = 0;
    for (const r of rows) {
      const old = this.contacts.get(r.key);
      const consents: Record<string, GrConsent[]> = old ? old.consents : {};
      this.put({ key: r.key, name: r.name || old?.name || "", email: r.email || old?.email || "", phone: r.phone || old?.phone || "", app: r.app ?? old?.app ?? false,
        country: r.country ?? old?.country ?? "", language: r.language ?? old?.language ?? "", lifecycle: r.lifecycle ?? old?.lifecycle ?? "", industry: r.industry ?? old?.industry ?? "",
        source: r.source ?? old?.source ?? "", score: r.score ?? old?.score ?? 0, consents, events: old?.events ?? [] });
      // a list never speaks for someone who said no: their own no stays the last word until they ask again themselves
      for (const [k, basis] of Object.entries(r.consent ?? {})) {
        const ch = (Object.keys(GR.channels) as GrChannel[]).find((x) => GR.channels[x].consent === k), list = consents[k] ??= [];
        if ((list.length && !list[list.length - 1]!.given) || (ch && ["unsubscribed", "complaint", "do_not_contact"].some((s) => this.suppressions(r.key, ch).has(s as GrSuppression)))) continue;
        list.push({ given: true, basis, at: this.now() });
      }
      n++;
      if (!old && r.email && this.forgotten.has(grMailPrint(r.email))) this.suppress(r.key, "do_not_contact", "all", "system");
    }
    return { ok: true, value: n };
  }
  /** Deletes a person at their own request: details, consents, what they opened and their place in every segment and journey. */
  erase(key: string): boolean {
    const c = this.contacts.get(key); if (!c) return false;
    if (c.email) this.forgotten.add(grMailPrint(c.email));
    this.exitAll(key, "do_not_contact"); this.contacts.delete(key); this.softs.delete(key); this.recent.delete(key); this.suppressed.delete(key);
    for (const s of this.segments) s.keys = s.keys.filter((k) => k !== key);
    return true;
  }
  private suppressions(key: string, ch: GrChannel): Set<GrSuppression> {
    const out = new Set<GrSuppression>();
    for (const k of this.same(key, ch)) { const m = this.suppressed.get(k); if (!m) continue; for (const s of m.get("all") ?? []) out.add(s); for (const s of m.get(ch) ?? []) out.add(s); }
    return out;
  }
  /** A suppression always wins over a segment and is never taken off by an import; channel "all" covers every channel. */
  suppress(key: string, reason: GrSuppression, channel: GrChannel | "all", who: string): GrRes {
    if (who !== "system" && !this.may(who, "prepare")) return { ok: false, why: "rights" };
    let m = this.suppressed.get(key); if (!m) { m = new Map(); this.suppressed.set(key, m); }
    let s = m.get(channel); if (!s) { s = new Set(); m.set(channel, s); }
    s.add(reason);
    if ((GR.journey.exit_always as readonly string[]).includes(reason)) for (const k of this.same(key, channel)) this.exitAll(k, reason);
    return { ok: true };
  }
  private exitAll(key: string, why: string): number {
    let n = 0;
    for (const e of this.byKey.get(key) ?? []) if ((e.state === "active" || e.state === "waiting")) { e.state = "exited"; e.why = why; e.at = this.now(); n++; this.note("exited", "system", e.campaign, key, "", why); }
    return n;
  }
  /** The business can only lower a cap. */
  setCap(channel: GrChannel | "all", n: number, who: string): GrRes {
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    const max = channel === "all" ? GR.caps.all_channels : GR.caps.per_channel[channel];
    if (!Number.isInteger(n) || n < 0 || n > max) return { ok: false, why: "cap_raise" };
    if (channel === "all") this.caps.all = n; else this.caps.per[channel] = n;
    return { ok: true };
  }
  /** May this person approve sending rules (an owner or a manager)? */
  approver(who: string): boolean { return !!this.may(who, "approve", GR.approvers); }
  private consentOk(c: GrContact, ch: GrChannel): boolean {
    const list = c.consents[GR.channels[ch].consent] ?? [], last = list[list.length - 1];
    if (!last || !last.given || last.basis !== GR.consent_basis) return false;
    if (this.crm) { const kept = this.crm.mayMarket(c.email, c.phone, GR.channels[ch].consent); if (kept === false) return false; }
    return true;
  }
  private inWindow(key: string): GrSend[] {
    const from = this.now() - GR.caps.days * GR_DAY, all: GrSend[] = [], who = this.same(key, "all");
    for (const k of who) { const had = this.recent.get(k); if (!had) continue; const list = had.filter((s) => s.at > from); this.recent.set(k, list); if (who.length === 1) return list; all.push(...list); }
    return all;
  }
  /** Why a contact may not get a message on this channel now (the first reason in the register's order), or null. */
  why(key: string, ch: GrChannel): GrSkip | null {
    const c = this.contacts.get(key);
    if (!c) return "no_address";
    const sup = this.suppressions(key, ch);
    for (const s of GR.suppressions) if (sup.has(s)) return s;
    const soft = this.same(key, ch).flatMap((k) => this.softs.get(k) ?? []).filter((t) => t > this.now() - GR.bounces.soft_days * GR_DAY);
    if (ch === "email" && soft.length >= GR.bounces.soft_limit) return "soft_bounces";
    if (!this.consentOk(c, ch)) return "no_consent";
    if (!grAddress(c, ch)) return "no_address";
    const w = this.inWindow(key);
    const own = this.timing?.limit(key, ch) ?? null, cap = own === null ? this.caps.per[ch] : Math.min(own, this.caps.per[ch]);   // it only ever lowers
    if (w.filter((s) => s.channel === ch).length >= cap || w.length >= this.caps.all) return "cap";
    return null;
  }

  // ---- segments ----------------------------------------------------------------------------------------------------------------
  addSegment(name: string, kind: "static" | "dynamic", spec: { keys?: string[]; rules?: GrRule[] }, who: string): GrRes {
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    if (!name.trim()) return { ok: false, why: "name" };
    const rules = spec.rules ?? [];
    if (kind === "dynamic" && (!rules.length || rules.some((r) => !(GR.segment.fields as readonly string[]).includes(r.field) || !(GR.segment.operators as readonly string[]).includes(r.op)))) return { ok: false, why: "rule" };
    const id = this.id("SEG");
    this.segments.push({ id, name: name.trim(), kind, keys: kind === "static" ? [...new Set(spec.keys ?? [])] : [], rules });
    return { ok: true, id };
  }
  private value(c: GrContact, field: string): unknown {
    if (field === "opened" || field === "clicked") return c.events.some((e) => e.kind === field);
    return (c as unknown as Record<string, unknown>)[field];
  }
  /** Who is in a segment now: a static list as kept, a dynamic one by its rules at this moment. */
  members(id: string): string[] {
    const s = this.segments.find((x) => x.id === id);
    if (!s) return [];
    if (s.kind === "static") return s.keys.filter((k) => this.contacts.has(k));
    const out: string[] = [];
    for (const c of this.contacts.values()) if (s.rules.every((r) => grCmp(this.value(c, r.field), r.op, r.value))) out.push(c.key);
    return out;
  }
  /** Who a send to this segment on this channel would reach now, and why the rest would be skipped. Writes nothing. */
  preview(id: string, ch: GrChannel): GrPreview {
    const keys = this.members(id), skipped: Partial<Record<GrSkip, number>> = {}, ok: string[] = [];
    for (const k of keys) { const w = this.why(k, ch); if (w) skipped[w] = (skipped[w] ?? 0) + 1; else ok.push(k); }
    return { matched: keys.length, eligible: ok.length, skipped, sample: ok.slice(0, 5) };
  }

  // ---- sending domains and the test list ---------------------------------------------------------------------------------------
  addDomain(name: string, who: string): GrRes {
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name)) return { ok: false, why: "domain_name" };
    this.domains.set(name, { name, state: "pending", records: {}, at: this.now() });
    this.note("domain", who, "", "", "email", `${name}:pending`);
    return { ok: true, id: name };
  }
  /** The email partner checks SPF, DKIM and DMARC; only a domain with all three may send. */
  verifyDomain(name: string, who: string): GrRes {
    const d = this.domains.get(name);
    if (!d) return { ok: false, why: "missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "rights" };
    d.records = this.domainCheck.check(name); d.at = this.now();
    d.state = GR.domains.records.every((r) => d.records[r]) ? "verified" : "failed";
    this.note("domain", who, "", "", "email", `${name}:${d.state}`);
    return d.state === "verified" ? { ok: true, id: name } : { ok: false, why: "domain_records" };
  }
  setSeeds(list: { name: string; email: string; phone?: string }[], who: string): GrRes {
    if (!this.may(who, "prepare")) return { ok: false, why: "rights" };
    if (list.length > GR.test.max_recipients) return { ok: false, why: "test_many" };
    const customers = { has: (e: string): boolean => !!this.byAddress.get(`email|${e}`)?.size };
    if (list.some((s) => customers.has(s.email.trim().toLowerCase()) || (!!s.phone && !!this.byAddress.get(`text|${s.phone.replace(/[^+\d]/g, "")}`)?.size))) return { ok: false, why: "test_customer" };
    this.seeds = list.map((s) => ({ ...s }));
    return { ok: true, value: list.length };
  }

  // ---- building ----------------------------------------------------------------------------------------------------------------
  stepsProblem(steps: readonly GrStep[], goal: GrEventKind | null): string | null {
    if (!steps.length || steps.length > GR.journey.max_steps) return "steps";
    /** Targets are step places counted from 0; the number of steps means the end. */
    const inRange = (n: number | undefined): boolean => n === undefined || (Number.isInteger(n) && n >= 0 && n <= steps.length);
    let paths = 1;
    for (const [i, s] of steps.entries()) {
      if (!(GR.journey.steps as readonly string[]).includes(s.kind)) return "step_kind";
      if (!inRange(s.to) || (s.to !== undefined && s.to <= i)) return "step_target";
      if (s.kind === "send" && (!s.channel || !(s.channel in GR.channels) || !(s.message ?? "").trim())) return "send";
      if (s.kind === "wait" && (!Number.isInteger(s.days) || s.days! < 1 || s.days! > GR.journey.max_wait_days)) return "wait";
      if (s.kind === "split") {
        if (!s.event && !s.rule) return "split";
        if (s.event && !(GR.journey.events as readonly string[]).includes(s.event)) return "split";
        if (!inRange(s.yes) || !inRange(s.no) || s.yes! <= i || s.no! <= i) return "step_target";
        paths++;
      }
      if (s.kind === "experiment") {
        const v = s.variants ?? [], hold = s.holdout_bp ?? 0;
        if (v.length < 2 || hold < 0 || hold > GR.experiment.holdout_max_bp || hold % 100) return "experiment";
        if (v.some((x) => x.bp < GR.experiment.min_share_bp || x.bp % 100 || !inRange(x.to) || x.to <= i)) return "experiment";
        if (v.reduce((a, x) => a + x.bp, 0) + hold !== 10000) return "experiment_shares";
        paths += v.length;
      }
      if (s.kind === "goal_check" && !goal) return "goal";
    }
    if (paths > GR.journey.max_paths) return "paths";
    return null;
  }
  create(o: { name: string; segment: string; steps: GrStep[]; goal?: GrEventKind | null; domain?: string | null; timing?: "now" | "best" }, who: string): GrRes {
    if (!this.may(who, "prepare", GR.builders)) return { ok: false, why: "rights" };
    if (!o.name.trim()) return { ok: false, why: "name" };
    if (!this.segments.some((s) => s.id === o.segment)) return { ok: false, why: "segment" };
    const goal = o.goal ?? null, bad = this.stepsProblem(o.steps, goal);
    if (bad) return { ok: false, why: bad };
    if (goal && !(GR.journey.events as readonly string[]).includes(goal)) return { ok: false, why: "goal" };
    const id = this.id("CMP");
    this.campaigns.push({ id, business: this.business, name: o.name.trim(), builder: who, segment: o.segment, steps: o.steps.map((s) => ({ ...s })), goal, domain: o.domain ?? null, ...(o.timing === "best" ? { timing: "best" as const } : {}),
      state: "draft", simulated: null, tested: null, hands: [who], approvedBy: null, launched: null, closed: null, why: "" });
    this.note("built", who, id);
    return { ok: true, id };
  }
  /** Only a draft changes; any change needs a new simulation and test. */
  edit(id: string, o: Partial<Pick<GrCampaign, "steps" | "segment" | "goal" | "domain">> & { timing?: "now" | "best" }, who: string): GrRes {
    const c = this.campaign(id);
    if (!c) return { ok: false, why: "missing" };
    if (!this.may(who, "prepare", GR.builders)) return { ok: false, why: "rights" };
    if (c.state !== "draft") return { ok: false, why: "not_draft" };
    const steps = o.steps ?? c.steps, goal = o.goal === undefined ? c.goal : o.goal, bad = this.stepsProblem(steps, goal);
    if (bad) return { ok: false, why: bad };
    if (o.segment && !this.segments.some((s) => s.id === o.segment)) return { ok: false, why: "segment" };
    if (goal && !(GR.journey.events as readonly string[]).includes(goal)) return { ok: false, why: "goal" };
    if (!c.hands.includes(who)) c.hands.push(who);
    c.steps = steps.map((s) => ({ ...s })); c.goal = goal; if (o.segment) c.segment = o.segment; if (o.domain !== undefined) c.domain = o.domain;
    if (o.timing === "best") c.timing = "best"; else if (o.timing === "now") delete c.timing;
    c.simulated = null; c.tested = null;
    this.note("built", who, id);
    return { ok: true, id };
  }
  private domainOk(c: GrCampaign): boolean {
    return !c.steps.some((s) => s.kind === "send" && GR.channels[s.channel!].needs_domain) || (!!c.domain && this.domains.get(c.domain)?.state === "verified");
  }

  // ---- simulation: a copy runs the journey to its end, writing and sending nothing --------------------------------------------
  simulate(id: string, who: string): GrSimulation | GrRes {
    const c = this.campaign(id);
    if (!c) return { ok: false, why: "missing" };
    if (!this.may(who, "view")) return { ok: false, why: "rights" };
    let clock = this.now();
    const twin = new LiveGrow(this.people, this.business, () => clock, { count: 0, send() {} }, this.domainCheck, this.crm, null);
    twin.contacts = new Map([...this.contacts].map(([k, v]) => [k, { ...v, events: [...v.events] }]));
    twin.byAddress = this.byAddress; twin.segments = this.segments; twin.domains = this.domains; twin.caps = { per: { ...this.caps.per }, all: this.caps.all };
    twin.suppressed = new Map([...this.suppressed].map(([k, m]) => [k, new Map([...m].map(([ch, s]) => [ch, new Set(s)]))]));
    twin.softs = new Map([...this.softs].map(([k, v]) => [k, [...v]]));
    twin.recent = new Map([...this.recent].map(([k, v]) => [k, [...v]]));
    const copy: GrCampaign = { ...c, id: "SIM", steps: c.steps.map((s) => ({ ...s })), state: "approved", launched: clock };   // what happened before today never counts as this campaign's goal
    twin.campaigns = [copy];
    if (this.timing) { twin.sends = [...this.sends]; this.timing.twin(twin); }
    const report = twin.start(copy);
    for (let guard = 0; guard < 5000; guard++) {
      let next = Number.MAX_SAFE_INTEGER; for (const e of twin.entries) if (e.state === "waiting" && e.until < next) next = e.until;   // no limit on how many people wait
      if (next === Number.MAX_SAFE_INTEGER) break;
      clock = Math.max(clock, next); twin.tick();
    }
    const done = twin.reports.get("SIM") ?? [];
    c.simulated = grPrint(c);
    this.note("tested", who, id, "", "", "simulated");
    return { entered: report.entered, notEntered: report.notEntered, steps: done, goal: twin.entries.filter((e) => e.state === "goal").length, exited: twin.entries.filter((e) => e.state === "exited").length, written: 0 };
  }
  /** The first message of each send step goes only to the business's own test list, marked as a test; caps and logs of customers untouched. */
  test(id: string, who: string): GrRes {
    const c = this.campaign(id);
    if (!c) return { ok: false, why: "missing" };
    if (!this.may(who, "prepare", GR.builders)) return { ok: false, why: "rights" };
    if (c.state !== "draft" && c.state !== "testing") return { ok: false, why: "not_draft" };
    if (c.simulated !== grPrint(c)) return { ok: false, why: "simulate_first" };
    if (!this.seeds.length) return { ok: false, why: "test_list" };
    if (!this.domainOk(c)) return { ok: false, why: "domain" };
    if (c.steps.some((s) => s.kind === "send" && s.channel === "text") && !this.seeds.some((s) => s.phone)) return { ok: false, why: "test_phone" };
    let n = 0;
    for (const [pc, s] of c.steps.entries()) if (s.kind === "send") for (const seed of this.seeds) {
      if (s.channel === "text" && !seed.phone) continue;   // a text is tested only on a phone
      const sid = this.id("T"); n++;
      this.outbox.send({ id: sid, key: `test:${seed.email}`, channel: s.channel!, to: s.channel === "text" ? seed.phone! : seed.email, message: s.message!, test: true });
      this.keep({ id: sid, key: `test:${seed.email}`, campaign: id, channel: s.channel!, message: s.message!, at: this.now(), pc, test: true, variant: null });
    }
    c.tested = grPrint(c); c.state = "testing";
    this.note("tested", who, id, "", "", `${n}`);
    return { ok: true, value: n };
  }
  submit(id: string, who: string): GrRes {
    const c = this.campaign(id);
    if (!c) return { ok: false, why: "missing" };
    if (!this.may(who, "prepare", GR.builders)) return { ok: false, why: "rights" };
    if (c.state !== "testing" || c.tested !== grPrint(c)) return { ok: false, why: "test_first" };
    c.state = "in_review"; this.note("sent_for_review", who, id);
    return { ok: true };
  }
  approve(id: string, who: string): GrRes {
    const c = this.campaign(id);
    if (!c) return { ok: false, why: "missing" };
    if (!this.may(who, "approve", GR.approvers)) return { ok: false, why: "rights" };
    if (c.state !== "in_review") return { ok: false, why: "not_in_review" };
    if (who === c.builder || c.hands.includes(who)) return { ok: false, why: "own" };
    c.state = "approved"; c.approvedBy = who; this.note("approved", who, id);
    return { ok: true };
  }
  sendBack(id: string, who: string, why: string): GrRes {
    const c = this.campaign(id);
    if (!c) return { ok: false, why: "missing" };
    if (!this.may(who, "approve", GR.approvers)) return { ok: false, why: "rights" };
    if (!why.trim()) return { ok: false, why: "reason" };
    if (c.state !== "in_review" && c.state !== "approved") return { ok: false, why: "not_in_review" };
    c.state = "draft"; c.approvedBy = null; c.tested = null; c.why = why.trim(); this.note("sent_back", who, id, "", "", why.trim());
    return { ok: true };
  }

  // ---- running -----------------------------------------------------------------------------------------------------------------
  reports = new Map<string, GrStepReport[]>();
  private report(c: GrCampaign, pc: number): GrStepReport {
    let r = this.reports.get(c.id); if (!r) { r = c.steps.map((s, i) => ({ pc: i, kind: s.kind, channel: s.channel ?? null, reached: 0, sent: 0, skipped: {}, yes: 0, no: 0, variants: {} })); this.reports.set(c.id, r); }
    return r[pc]!;
  }
  /** Launching enters everyone in the segment who is not shut out for good (do not contact, unsubscribed, complaint, hard bounce on
   *  the first send's channel); everyone else is counted with the reason, and each send still checks consent and caps. */
  launch(id: string, who: string): GrRes & { entered?: number } {
    const c = this.campaign(id);
    if (!c) return { ok: false, why: "missing" };
    if (!this.may(who, "approve", GR.approvers)) return { ok: false, why: "rights" };
    if (c.state !== "approved") return { ok: false, why: "not_approved" };
    if (c.simulated !== grPrint(c) || c.tested !== grPrint(c)) return { ok: false, why: "test_first" };
    if (!this.domainOk(c)) return { ok: false, why: "domain" };
    if (this.outbox.ready && c.steps.some((s) => s.kind === "send" && !this.outbox.ready!(s.channel!))) return { ok: false, why: "channel_off" };
    if (this.members(c.segment).length > GR.limits.max_audience) return { ok: false, why: "audience" };
    c.state = "live"; c.launched = this.now(); this.note("launched", who, id);
    const r = this.start(c);
    return { ok: true, id, entered: r.entered };
  }
  private firstChannel(c: GrCampaign): GrChannel { return (c.steps.find((s) => s.kind === "send")?.channel ?? "email") as GrChannel; }
  private start(c: GrCampaign): { entered: number; notEntered: Partial<Record<GrSkip, number>> } {
    const notEntered: Partial<Record<GrSkip, number>> = {}, ch = this.firstChannel(c);
    let entered = 0; const mine: GrEntry[] = [], seen = new Set<string>();
    for (const key of this.members(c.segment)) {
      const sup = this.suppressions(key, ch), out = GR.journey.exit_always.find((s) => sup.has(s));
      if (out) { notEntered[out] = (notEntered[out] ?? 0) + 1; this.note("skipped", "system", c.id, key, ch, out); continue; }
      const a = this.norm(this.contacts.get(key)!, ch);
      if (a && seen.has(a)) { notEntered.same_person = (notEntered.same_person ?? 0) + 1; this.note("skipped", "system", c.id, key, ch, "same_person"); continue; }
      if (a) seen.add(a);
      const e: GrEntry = { key, campaign: c.id, pc: 0, until: this.now(), state: "active", why: "", at: this.now(), variant: null, path: [] };
      this.entries.push(e); mine.push(e); (this.byKey.get(key) ?? this.byKey.set(key, []).get(key)!).push(e); entered++;
    }
    this.byCampaign.set(c.id, mine);
    this.run(c);
    return { entered, notEntered };
  }
  private slots = new Map<string, number>();
  private tally = new Map<string, { sent: number; hard: number; complaints: number }>();
  private count1(id: string): { sent: number; hard: number; complaints: number } { let t = this.tally.get(id); if (!t) { t = { sent: 0, hard: 0, complaints: 0 }; this.tally.set(id, t); } return t; }
  /** A live campaign pauses itself when its domain loses a record, or when too many messages bounce or are complained about; a person
   *  looks into it and resumes it. */
  private guard(c: GrCampaign): boolean {
    if (c.id === "SIM" || c.state !== "live") return false;
    const d = c.domain && c.steps.some((s) => s.kind === "send" && GR.channels[s.channel!].needs_domain) ? this.domains.get(c.domain) : undefined;
    if (d?.state === "verified" && this.now() - d.at >= GR_DAY) { d.records = this.domainCheck.check(d.name); d.at = this.now(); if (!GR.domains.records.every((r) => d.records[r])) { d.state = "failed"; this.note("domain", "system", c.id, "", "email", `${d.name}:failed`); } }   // looked at again every day
    const t = this.count1(c.id), over = (n: number, bp: number): boolean => t.sent >= GR.guard.min_sent && n * 10000 > t.sent * bp;
    const why = !this.domainOk(c) ? "domain" : over(t.hard, GR.guard.hard_bounce_bp) ? "bounces" : over(t.complaints, GR.guard.complaint_bp) ? "complaints" : "";
    if (!why) return false;
    c.state = "paused"; c.why = `guard_${why}`; this.note("paused", "system", c.id, "", "", c.why); return true;
  }
  private sentTo = new Set<string>();
  private byId = new Map<string, GrSend>();
  private keep(s: GrSend): void { this.sends.push(s); this.byId.set(s.id, s); }
  private byCampaign = new Map<string, GrEntry[]>(); private byKey = new Map<string, GrEntry[]>();
  pause(id: string, who: string): GrRes {
    const c = this.campaign(id);
    if (!c || c.state !== "live") return { ok: false, why: "not_live" };
    if (!this.may(who, "approve", GR.approvers)) return { ok: false, why: "rights" };
    c.state = "paused"; this.note("paused", who, id); return { ok: true };
  }
  resume(id: string, who: string): GrRes {
    const c = this.campaign(id);
    if (!c || c.state !== "paused") return { ok: false, why: "not_paused" };
    if (!this.may(who, "approve", GR.approvers)) return { ok: false, why: "rights" };
    if (!this.domainOk(c)) return { ok: false, why: "domain" };
    c.state = "live"; c.why = ""; this.tally.set(id, { sent: 0, hard: 0, complaints: 0 }); this.note("resumed", who, id); this.run(c); return { ok: true };
  }
  close(id: string, who: string): GrRes & { value?: number } {
    const c = this.campaign(id);
    if (!c || (c.state !== "live" && c.state !== "paused")) return { ok: false, why: "not_live" };
    if (!this.may(who, "approve", GR.approvers)) return { ok: false, why: "rights" };
    let n = 0;
    for (const e of this.byCampaign.get(id) ?? []) if (e.state === "active" || e.state === "waiting") { e.state = "exited"; e.why = "closed"; e.at = this.now(); n++; }
    c.state = "closed"; c.closed = this.now(); this.note("closed", who, id, "", "", `${n}`);
    return { ok: true, value: n };
  }
  /** Moves every entry whose wait is over; returns how many moved. */
  tick(): number {
    let n = 0;
    for (const c of this.campaigns) if (c.state === "live" || (c.id === "SIM" && c.state === "approved")) n += this.run(c);
    return n;
  }
  private run(c: GrCampaign): number {
    if (this.guard(c)) return 0;
    let n = 0;
    for (const e of this.byCampaign.get(c.id) ?? []) {
      if (e.state === "waiting" && e.until <= this.now()) e.state = "active";
      if (e.state !== "active") continue;
      n++; this.advance(c, e);
    }
    return n;
  }
  private reached(c: GrCampaign, e: GrEntry): boolean {
    if (!c.goal) return false;
    return this.same(e.key, "all").some((k) => this.contacts.get(k)!.events.some((x) => x.kind === c.goal && x.at >= (c.launched ?? 0) && (x.kind === "purchased" || !x.campaign || x.campaign === c.id)));   // another campaign's opens are not this one's
  }
  private advance(c: GrCampaign, e: GrEntry): void {
    for (let guard = 0; guard < GR.journey.max_steps * 2; guard++) {
      if (e.pc >= c.steps.length) { e.state = "done"; e.at = this.now(); return; }
      if (this.reached(c, e)) { e.state = "goal"; e.why = c.goal!; e.at = this.now(); this.note("goal", "system", c.id, e.key, "", c.goal!); return; }
      const s = c.steps[e.pc]!, r = this.report(c, e.pc);
      if (e.held !== e.pc) { r.reached++; e.path.push(e.pc); }   // a message that waited for its time is not counted twice
      if (s.kind === "wait") { e.pc = s.to ?? e.pc + 1; e.until = this.now() + s.days! * GR_DAY; e.state = "waiting"; return; }
      if (s.kind === "split") {
        const ct = this.contacts.get(e.key)!;
        const yes = s.event ? ct.events.some((x) => x.kind === s.event && x.campaign === c.id) : grCmp(this.value(ct, s.rule!.field), s.rule!.op, s.rule!.value);
        if (yes) r.yes++; else r.no++;
        e.pc = (yes ? s.yes : s.no)!;
        continue;
      }
      if (s.kind === "experiment") {
        // each experiment counts its own people, spread so that small audiences are shared fairly too (every 100 people exactly)
        const own = `${c.id}|${e.pc}`, slot = this.slots.get(own) ?? 0; this.slots.set(own, slot + 1); const pc = e.pc;
        const at = ((slot * 61) % 100) * 100;
        let edge = s.holdout_bp ?? 0;
        if (at < edge) { e.variant = "holdout"; (e.groups ??= {})[pc] = "holdout"; r.variants.holdout = (r.variants.holdout ?? 0) + 1; e.state = "done"; e.why = "holdout"; return; }
        const v = s.variants!.find((x) => { edge += x.bp; return at < edge; })!;
        e.variant = v.name; (e.groups ??= {})[pc] = v.name; r.variants[v.name] = (r.variants[v.name] ?? 0) + 1; e.pc = v.to;
        continue;
      }
      if (s.kind === "goal_check") { e.pc = s.to ?? e.pc + 1; continue; }
      // send: not in quiet hours, and at the person's best time when the campaign asks for it; everything else is checked again then
      if (this.timing) {
        const at = this.timing.when(this.contacts.get(e.key)!, s.channel!, c, e); e.held = e.pc;
        if (at > this.now()) { e.until = at; e.state = "waiting"; return; }
        delete e.held;
      }
      const ch = s.channel!, addr = this.norm(this.contacts.get(e.key)!, ch), once = addr ? `${c.id}|${e.pc}|${addr}` : "", why = this.why(e.key, ch) ?? (once && this.sentTo.has(once) ? "same_person" as const : null);
      if (why) {
        r.skipped[why] = (r.skipped[why] ?? 0) + 1; this.note("skipped", "system", c.id, e.key, ch, why);
      } else {
        const ct = this.contacts.get(e.key)!, sid = this.id("M"), send: GrSend = { id: sid, key: e.key, campaign: c.id, channel: ch, message: s.message!, at: this.now(), pc: e.pc, test: false, variant: e.variant };
        this.outbox.send({ id: sid, key: e.key, channel: ch, to: grAddress(ct, ch), message: s.message!, test: false });
        this.keep(send); if (once) this.sentTo.add(once); this.count1(c.id).sent++; (this.recent.get(e.key) ?? this.recent.set(e.key, []).get(e.key)!).push(send);
        r.sent++; this.note("sent", "system", c.id, e.key, ch, "");
      }
      e.pc = s.to ?? e.pc + 1;
    }
  }

  // ---- what happens after a send ------------------------------------------------------------------------------------------------
  sendOf(id: string): GrSend | undefined { return this.byId.get(id); }
  /** The message never arrived (the partner gave it up, or it was taken back): it is no touch. */
  undelivered(id: string): void { const s = this.byId.get(id); if (s) s.failed = true; }
  /** An open, click, purchase, reply or form from the provider or the business's own pages. Forms and replies become LynkCRM leads. */
  event(key: string, kind: GrEventKind, campaign: string, who = "system", amount?: number): GrRes {
    const c = this.contacts.get(key);
    if (!c) return { ok: false, why: "missing" };
    if (amount !== undefined && (!Number.isSafeInteger(amount) || amount < 0 || kind !== "purchased")) return { ok: false, why: "amount" };
    c.events.push({ kind, campaign, at: this.now(), ...(amount === undefined ? {} : { amount }) });
    if (kind === "opened" || kind === "clicked") this.note(kind, who, campaign, key);
    if ((kind === "form_sent" || kind === "replied") && this.leads) {
      const once = `${key}|${campaign}`;
      if (!this.leadsMade.has(once)) {
        const cmp = this.campaign(campaign);
        const consents = Object.entries(c.consents).filter(([, l]) => l[l.length - 1]?.given).map(([ch]) => ch);
        const r = this.leads.capture(c, kind === "form_sent" ? "form" : "email", cmp?.name ?? campaign, consents, who);
        if (r.ok) { this.leadsMade.add(once); this.note("lead", who, campaign, key, "", r.id ?? ""); }
        return r;
      }
    }
    return { ok: true };
  }
  /** A hard bounce suppresses email at once; soft bounces only after the register's count within its days. */
  bounce(sendId: string, hard: boolean): GrRes {
    const s = this.sendOf(sendId);
    if (!s) return { ok: false, why: "missing" };
    this.note("bounced", "system", s.campaign, s.key, s.channel, hard ? "hard" : "soft");
    s.failed = true;
    if (hard) { const r = this.suppress(s.key, "hard_bounce", s.channel, "system"), c = this.campaign(s.campaign); this.count1(s.campaign).hard++; if (c && !s.test) this.guard(c); return r; }
    if (s.channel !== "email") return { ok: true, value: 0 };   // a phone out of reach says nothing about the email address
    const list = [...(this.softs.get(s.key) ?? []), this.now()]; this.softs.set(s.key, list);
    return { ok: true, value: list.filter((t) => t > this.now() - GR.bounces.soft_days * GR_DAY).length };
  }
  complaint(sendId: string): GrRes {
    const s = this.sendOf(sendId);
    if (!s) return { ok: false, why: "missing" };
    this.note("complained", "system", s.campaign, s.key, s.channel);
    if (this.crm) { const c = this.contacts.get(s.key)!; for (const ch of Object.values(GR.channels)) this.crm.withdraw(c.email, c.phone, ch.consent, "system"); }
    const r = this.suppress(s.key, "complaint", "all", "system"), cmp = this.campaign(s.campaign); this.count1(s.campaign).complaints++; if (cmp && !s.test) this.guard(cmp); return r;
  }
  /** One click: the channel's consent is withdrawn here and in LynkCRM, and the contact leaves every running journey now. */
  unsubscribe(key: string, channel: GrChannel | "all", campaign = ""): GrRes {
    const c = this.contacts.get(key);
    if (!c) return { ok: false, why: "missing" };
    const chans: GrChannel[] = channel === "all" ? (Object.keys(GR.channels) as GrChannel[]) : [channel];
    for (const ch of chans) {
      for (const k of this.same(key, ch)) if (k !== key) (this.contacts.get(k)!.consents[GR.channels[ch].consent] ??= []).push({ given: false, basis: GR.consent_basis, at: this.now() });
      (c.consents[GR.channels[ch].consent] ??= []).push({ given: false, basis: GR.consent_basis, at: this.now() });
      if (this.crm) this.crm.withdraw(c.email, c.phone, GR.channels[ch].consent, "system");
    }
    this.note("unsubscribed", "system", campaign, key, channel);
    return this.suppress(key, "unsubscribed", channel, "system");
  }

  /** A visitor's own form on the business's landing page (ts/src/growthlive.ts through gwGrowDoor): the person joins the audience with
   *  only the consents they ticked (and, for email, confirmed), basis asked. It needs no staff rights because the person sent it. */
  takeForm(row: { email: string; phone: string; name: string; country: string; language?: string }, consents: readonly string[]): string {
    const e = row.email.trim().toLowerCase(), p = row.phone.replace(/[^+\d]/g, ""), k0 = [...(this.byAddress.get(e ? `email|${e}` : `text|${p}`) ?? [])][0], found = k0 ? this.contacts.get(k0) : undefined;
    const key = found?.key ?? this.id("F");
    const old = found, list: Record<string, GrConsent[]> = old ? old.consents : {};
    for (const ch of consents) (list[ch] ??= []).push({ given: true, basis: GR.consent_basis, at: this.now() });
    this.put({ key, name: row.name || old?.name || "", email: row.email || old?.email || "", phone: row.phone || old?.phone || "", app: old?.app ?? false,
      country: row.country || old?.country || "", language: row.language || old?.language || "", lifecycle: old?.lifecycle || "lead", industry: old?.industry ?? "", source: old?.source || "form",
      score: old?.score ?? 0, consents: list, events: old?.events ?? [] });
    this.backAgain(key, consents);
    return key;
  }
  /** The person themself asked again on the business's own form (an email address once confirmed): what they had unsubscribed from is
   *  open again on that channel only. A complaint, a bounce or do not contact stays, and nobody else can do this. */
  private backAgain(key: string, consents: readonly string[]): void {
    const c = this.contacts.get(key)!, all = Object.keys(GR.channels) as GrChannel[];
    for (const ch of all.filter((x) => consents.includes(GR.channels[x].consent))) for (const k of this.same(key, ch)) {
      const m = this.suppressed.get(k); if (!m) continue; let back = false;
      if (m.get("all")?.delete("unsubscribed")) { back = true; for (const o of all) if (o !== ch) (m.get(o) ?? m.set(o, new Set()).get(o)!).add("unsubscribed"); }
      if (m.get(ch)?.delete("unsubscribed")) back = true;
      if (back) { this.crm?.give?.(c.email, c.phone, GR.channels[ch].consent, "system"); this.note("resubscribed", "system", "", k, ch); }
    }
  }
  /** Whether this person said no on a consent's channel (LynkGrow's own list), for the pages and forms that show their consent. */
  refused(email: string, consent: string): boolean {
    const k = this.keyFor(email), ch = (Object.keys(GR.channels) as GrChannel[]).find((x) => GR.channels[x].consent === consent); if (!k || !ch) return false;
    const s = this.suppressions(k, ch); return s.has("unsubscribed") || s.has("complaint") || s.has("do_not_contact");
  }
  /** The key of the audience contact with this email, if any. */
  keyFor(email: string): string | null { return [...(this.byAddress.get(`email|${email.trim().toLowerCase()}`) ?? [])][0] ?? null; }

  // ---- reading -------------------------------------------------------------------------------------------------------------------
  count(id: string, state: GrEntry["state"]): number { return (this.byCampaign.get(id) ?? []).filter((e) => e.state === state).length; }
  sentBy(id: string, ch?: GrChannel): number { return this.sends.filter((s) => s.campaign === id && !s.test && (!ch || s.channel === ch)).length; }
  logCount(kind: GrLogKind, campaign?: string, why?: string): number { return this.log.filter((l) => l.kind === kind && (!campaign || l.campaign === campaign) && (why === undefined || l.why === why)).length; }
  /** Purchases with their worth, from the events that carried one. */
  purchases(from = 0): { key: string; at: number; amount: number }[] { const out: { key: string; at: number; amount: number }[] = []; for (const c of this.contacts.values()) for (const x of c.events) if (x.kind === "purchased" && x.amount !== undefined && x.at >= from) out.push({ key: c.key, at: x.at, amount: x.amount }); return out; }
  /** What each experiment of a campaign shows about its goal: people and goals by group, each group's rate, and how far above the
   *  holdout it is. A view, never proof, and judged only from the register's number of people in every group. */
  experiments(id: string): GrExperiment[] {
    const c = this.campaign(id); if (!c || !c.goal) return [];
    return c.steps.flatMap((s, pc) => {
      if (s.kind !== "experiment") return [];
      const names = [...(s.variants ?? []).map((v) => v.name), ...(s.holdout_bp ? ["holdout"] : [])], got = new Map(names.map((n) => [n, { people: 0, goal: 0 }]));
      for (const e of this.byCampaign.get(id) ?? []) { const g = got.get(e.groups?.[pc] ?? ""); if (g) { g.people++; if (this.reached(c, e)) g.goal++; } }
      const rate = (g: { people: number; goal: number }): number => (g.people ? Math.floor((g.goal * 20000 + g.people) / (2 * g.people)) : 0), enough = [...got.values()].every((g) => g.people >= GR.experiment.min_people), base = got.get("holdout");
      return [{ pc, label: "view" as const, enough, groups: names.map((group) => { const g = got.get(group)!; return { group, ...g, rate: rate(g), lift: !enough || !base || group === "holdout" ? null : rate(g) - rate(base) }; }) }];
    });
  }
  /** Credit for purchases spread over the messages that reached each buyer in the window. Labelled a view: touches, never proof. */
  attribution(model: GrModel, purchases: readonly { key: string; at: number; amount: number }[]): GrAttribution {
    const credit = new Map<string, number>(), mine = new Map<string, GrSend[]>(); let untouched = 0, total = 0;
    const buyers = new Set(purchases.flatMap((p) => [...this.same(p.key, "all")])); for (const s of this.sends) if (!s.test && buyers.has(s.key)) (mine.get(s.key) ?? mine.set(s.key, []).get(s.key)!).push(s);
    for (const p of purchases) {
      total += p.amount;
      const touches = this.same(p.key, "all").flatMap((k) => mine.get(k) ?? []).filter((s) => !s.failed && s.at <= p.at && s.at > p.at - GR.attribution.window_days * GR_DAY).sort((a, b) => a.at - b.at);
      if (!touches.length) { untouched += p.amount; continue; }
      if (model === "first_touch") credit.set(touches[0]!.campaign, (credit.get(touches[0]!.campaign) ?? 0) + p.amount);
      else if (model === "last_touch") credit.set(touches[touches.length - 1]!.campaign, (credit.get(touches[touches.length - 1]!.campaign) ?? 0) + p.amount);
      else {
        const each = Math.floor(p.amount / touches.length), rest = p.amount - each * touches.length;
        touches.forEach((t, i) => credit.set(t.campaign, (credit.get(t.campaign) ?? 0) + each + (i === touches.length - 1 ? rest : 0)));
      }
    }
    return { model, label: "view", rows: [...credit].map(([campaign, c]) => ({ campaign, credit: c })).sort((a, b) => a.campaign.localeCompare(b.campaign)), untouched, total };
  }
  /** A frozen copy of one person's marketing for LynkCRM's customer view, with where it came from and when. */
  summaryFor(email: string): { from: "lynkgrow"; at: number; sent: number; opened: number; clicked: number; last: number | null; unsubscribed: string[]; active: number } | null {
    const k = this.keyFor(email), c = k ? this.contacts.get(k) : undefined;
    if (!c) return null;
    const mine = this.sends.filter((s) => s.key === c.key && !s.test), subs = this.suppressed.get(c.key);
    return Object.freeze({ from: "lynkgrow" as const, at: this.now(), sent: mine.length, opened: c.events.filter((x) => x.kind === "opened").length, clicked: c.events.filter((x) => x.kind === "clicked").length,
      last: mine.length ? mine[mine.length - 1]!.at : null, unsubscribed: [...(subs ?? new Map())].filter(([, s]) => s.has("unsubscribed")).map(([ch]) => ch),
      active: (this.byKey.get(c.key) ?? []).filter((x) => (x.state === "active" || x.state === "waiting")).length });
  }
}
