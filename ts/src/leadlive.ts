/** LynkCRM's working leads (enterprise step 3c; catalog/requirements.v1.json LEAD-001 to LEAD-004; task CRM-02). Leads come in from
 *  every channel (a form, an event list, a partner, an import and the rest of catalog/crm.v1.json leads.sources) and keep where they
 *  came from, the campaign, the person's language and country and a consent for each channel they ticked. A lead whose email or
 *  phone is already an open lead is joined to it, never kept twice; one that matches a LynkCRM contact is tied to it. Routing tries
 *  the business's rules in their order; the first whose conditions all hold takes the lead and gives it to a person who speaks its
 *  language, knows its product and is below their capacity, by round robin or fewest open leads; when nobody in that rule can take
 *  it, the fallback queue's owner does, so nothing is left without an owner. The first answer is due by the priority's time; a late
 *  lead goes to the rule's manager and the lateness is kept. A simulation shows the rule and person without assigning. Scores are
 *  LynkAssist's suggestions, worked out by a versioned model with their working, and routing never reads them. Converting makes or
 *  joins one account and one contact and carries source, campaign, consent and activities across. LynkGrow captures through the
 *  same engine (one engine, many doors). Leads have no public id: people see each lead's sequential number. */
import { LiveCRM, crmPublicId } from "./crmlive.js";
import type { Result } from "./crmlive.js";
import { normalise } from "./crm.js";
import { CRM } from "./crm.generated.js";

interface LeadRules { sources: string[]; states: string[]; disqualify_reasons: string[]; sla_minutes: Record<string, number> }
interface RouteRules { match: string[]; methods: string[] }
const REG = CRM as unknown as { leads: LeadRules; routing: RouteRules; lead_score: { signals: Record<string, number> }; consent: { channels: string[] } };
export const LEAD_SOURCES = REG.leads.sources;
export const LEAD_DQ = REG.leads.disqualify_reasons;
export const LEAD_SLA = REG.leads.sla_minutes;
export const ROUTE_MATCH = REG.routing.match as readonly ("country" | "territory" | "product" | "language" | "segment")[];
export const ROUTE_METHODS = REG.routing.methods;
export const LEAD_PRIORITIES = Object.keys(LEAD_SLA);

export interface RouteMember { id: string; langs: string[]; products: string[]; capacity: number; away?: boolean }
export interface RouteRule { id: string; name: string; when: Partial<Record<typeof ROUTE_MATCH[number], string[]>>; method: string; members: string[]; manager: string }
export interface Touch { source: string; campaign: string; partner: string; at: string }
export interface Score { version: number; score: number; working: { signal: string; points: number }[]; suggestion: true; at: string }
export interface LeadStep { at: string; who: string; kind: string; to?: string; rule?: string; why?: string }
export interface Lead {
  /** The public id (LOLEAD-), the lead's address; n is only its place in the list. */
  id: string;
  n: number; name: string; company: string; email: string; phone: string; country: string; territory: string; language: string; product: string; segment: string;
  priority: string; touches: Touch[]; consents: { channel: string; given: boolean; at: string }[]; signals: string[]; activities: { at: string; who: string; text: string }[];
  state: string; owner: string | null; rule: string | null; at: string; due: string | null; answered: string | null; late?: { minutes: number; to: string; at: string };
  history: LeadStep[]; scores: Score[]; contact: string | null; converted?: { account: string; contact: string; touches: Touch[]; at: string }; dq?: string;
}
export interface LeadInput {
  name?: string; company?: string; email?: string; phone?: string; country?: string; territory?: string; language?: string; product?: string; segment?: string;
  priority?: string; source?: string; campaign?: string; partner?: string; consents?: string[]; signals?: string[]; note?: string;
}
export interface Pick { rule: string | null; person: string; fallback: boolean; why: string | null }

const ldTwoLetters = /^[A-Z]{2}$/;
const ldEmailLike = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ldDigits = (s: string): string => s.replace(/\D/g, "");
/** Minutes between two ISO times (whole minutes). */
export const minutesBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 6e4);
const addMinutes = (at: string, m: number): string => new Date(Date.parse(at) + m * 6e4).toISOString().replace(/:00\.000Z$/, "Z");

export class LiveLeads {
  leads: Lead[] = []; rules: RouteRule[] = []; members: RouteMember[] = []; fallback = ""; models: { version: number; signals: Record<string, number>; by: string; at: string }[];
  private turn = new Map<string, number>();
  constructor(public crm: LiveCRM, public now: () => string) {
    this.models = [{ version: 1, signals: { ...REG.lead_score.signals }, by: "", at: "" }];
  }
  lead = (n: number): Lead | undefined => this.leads.find((l) => l.n === n);
  /** A lead opened by its address (its LOLEAD- public id). */
  byId = (id: string): Lead | undefined => this.leads.find((l) => l.id === id);
  private ids = new Set<string>();
  private open = (l: Lead): boolean => l.state === "new" || l.state === "assigned" || l.state === "working";
  /** Open leads a person holds (for capacity and fewest open). */
  load = (who: string): number => this.leads.filter((l) => this.open(l) && l.owner === who).length;
  private step(l: Lead, who: string, kind: string, extra: Partial<LeadStep> = {}): void { l.history.push({ at: this.now(), who, kind, ...extra }); }

  // ---- routing set-up ----------------------------------------------------------------------------------------------------------
  setMembers(members: readonly RouteMember[]): void { this.members = members.map((m) => ({ ...m, langs: [...m.langs], products: [...m.products] })); }
  /** Saves the rules in this order; each needs a name, a known method, members who exist and a manager. */
  setRules(rules: readonly RouteRule[], fallback: string): Result {
    if (!fallback.trim()) return { ok: false, why: "ld_why_fallback" };
    for (const r of rules) {
      if (!r.name.trim()) return { ok: false, why: "ld_why_rule_name" };
      if (!ROUTE_METHODS.includes(r.method)) return { ok: false, why: "ld_why_method" };
      if (!r.members.length || r.members.some((m) => !this.members.some((x) => x.id === m))) return { ok: false, why: "ld_why_members" };
      if (!r.manager.trim()) return { ok: false, why: "ld_why_manager" };
      if (Object.keys(r.when).some((k) => !(ROUTE_MATCH as readonly string[]).includes(k))) return { ok: false, why: "ld_why_match" };
    }
    this.rules = rules.map((r) => ({ ...r, when: { ...r.when }, members: [...r.members] })); this.fallback = fallback.trim();
    return { ok: true };
  }
  private holds(r: RouteRule, l: Pick0): boolean {
    return ROUTE_MATCH.every((k) => { const want = r.when[k]; return !want || !want.length || want.map(normalise).includes(normalise(l[k])); });
  }
  private able(id: string, l: Pick0): boolean {
    const m = this.members.find((x) => x.id === id);
    return !!m && !m.away && m.langs.map(normalise).includes(normalise(l.language)) && m.products.map(normalise).includes(normalise(l.product)) && this.load(id) < m.capacity;
  }
  /** Which rule and person take a lead; commit moves the round-robin turn (a simulation never does). */
  private pick(l: Pick0, commit: boolean): Pick {
    const r = this.rules.find((x) => this.holds(x, l));
    if (!r) return { rule: null, person: this.fallback, fallback: true, why: "ld_why_no_rule" };
    let person: string | null = null;
    if (r.method === "round_robin") {
      const start = this.turn.get(r.id) ?? -1;
      for (let i = 1; i <= r.members.length; i++) { const k = (start + i) % r.members.length; if (this.able(r.members[k]!, l)) { person = r.members[k]!; if (commit) this.turn.set(r.id, k); break; } }
    } else {
      let best = Infinity;
      for (const id of r.members) if (this.able(id, l) && this.load(id) < best) { best = this.load(id); person = id; }
    }
    return person ? { rule: r.id, person, fallback: false, why: null } : { rule: r.id, person: this.fallback, fallback: true, why: "ld_why_nobody" };
  }
  /** What would happen to a lead like this one now, without assigning anything. */
  simulate(i: LeadInput): Pick { return this.pick(this.shape(i), false); }

  // ---- capture -----------------------------------------------------------------------------------------------------------------
  private shape(i: LeadInput): Pick0 {
    return { country: (i.country ?? "").trim().toUpperCase(), territory: (i.territory ?? "").trim(), product: (i.product ?? "").trim(), language: (i.language ?? "").trim(), segment: (i.segment ?? "").trim() };
  }
  problem(i: LeadInput): string | null {
    if (!(i.name ?? "").trim() && !(i.company ?? "").trim()) return "ld_why_name";
    const e = (i.email ?? "").trim();
    if (e && !ldEmailLike.test(e)) return "ld_why_email";
    if (!e && ldDigits(i.phone ?? "").length < 6) return "ld_why_reach";
    if (!LEAD_SOURCES.includes(i.source ?? "")) return "ld_why_source";
    if (i.source === "partner" && !(i.partner ?? "").trim()) return "ld_why_partner";
    if (!ldTwoLetters.test((i.country ?? "").trim().toUpperCase())) return "crl_why_country";
    if (!(i.language ?? "").trim()) return "ld_why_language";
    if (i.priority && !LEAD_PRIORITIES.includes(i.priority)) return "ld_why_priority";
    if ((i.consents ?? []).some((c) => !REG.consent.channels.includes(c))) return "ld_why_consent";
    return null;
  }
  private sameAs(i: LeadInput): Lead | undefined {
    const e = normalise(i.email ?? ""), p = ldDigits(i.phone ?? "");
    return this.leads.find((l) => this.open(l) && ((e && normalise(l.email) === e) || (p.length >= 6 && ldDigits(l.phone) === p)));
  }
  /** A lead from any channel. Consent is only what the person ticked; an open lead with the same email or phone is joined, not doubled. */
  capture(i: LeadInput, who: string): Result & { joined?: boolean } {
    const why = this.problem(i);
    if (why) return { ok: false, why };
    const at = this.now(), touch: Touch = { source: i.source!, campaign: (i.campaign ?? "").trim(), partner: (i.partner ?? "").trim(), at };
    const consents = (i.consents ?? []).map((channel) => ({ channel, given: true, at }));
    const same = this.sameAs(i);
    if (same) {
      same.touches.push(touch); same.consents.push(...consents); same.signals.push(...(i.signals ?? []));
      if (i.note?.trim()) same.activities.push({ at, who, text: i.note.trim() });
      this.step(same, who, "joined", { why: touch.source });
      return { ok: true, id: String(same.n), joined: true };
    }
    const s = this.shape(i), c = this.crm.contactFor(i.email ?? "", i.phone ?? "");
    const l: Lead = { id: crmPublicId("LEAD", this.ids), n: this.leads.length + 1, name: (i.name ?? "").trim(), company: (i.company ?? "").trim(), email: (i.email ?? "").trim(), phone: (i.phone ?? "").trim(), ...s,
      priority: i.priority ?? "normal", touches: [touch], consents, signals: [...(i.signals ?? [])], activities: i.note?.trim() ? [{ at, who, text: i.note.trim() }] : [],
      state: "new", owner: null, rule: null, at, due: null, answered: null, history: [], scores: [], contact: c?.id ?? null };
    this.leads.push(l);
    this.step(l, who, "captured", { why: touch.source });
    this.assign(l, "system");
    return { ok: true, id: String(l.n) };
  }
  private assign(l: Lead, who: string): void {
    const p = this.pick(l, true);
    l.owner = p.person; l.rule = p.rule; l.state = "assigned"; l.due = addMinutes(this.now(), LEAD_SLA[l.priority]!);
    this.step(l, who, p.fallback ? "fallback" : "assigned", { to: p.person, ...(p.rule ? { rule: p.rule } : {}), ...(p.why ? { why: p.why } : {}) });
  }

  // ---- working a lead ----------------------------------------------------------------------------------------------------------
  /** The first answer stops the clock; only the lead's owner gives it. */
  answer(n: number, who: string, text = ""): Result {
    const l = this.lead(n);
    if (!l || !this.open(l)) return { ok: false, why: "crl_why_missing" };
    if (l.owner !== who) return { ok: false, why: "ld_why_not_owner" };
    if (!l.answered) {
      l.answered = this.now(); l.state = "working"; this.step(l, who, "answered");
      if (!l.late && l.due && Date.parse(l.answered) > Date.parse(l.due)) l.late = { minutes: minutesBetween(l.due, l.answered), to: who, at: l.answered };   // answered late: kept, nobody else told
    }
    if (text.trim()) l.activities.push({ at: this.now(), who, text: text.trim() });
    return { ok: true, id: String(n) };
  }
  /** Leads past their time without a first answer go to the rule's manager (or stay with the fallback owner); each is counted once. */
  tick(): number {
    const now = this.now(); let k = 0;
    for (const l of this.leads) {
      if (!this.open(l) || l.answered || l.late || !l.due || Date.parse(now) <= Date.parse(l.due)) continue;
      const to = this.rules.find((r) => r.id === l.rule)?.manager ?? this.fallback;
      l.late = { minutes: minutesBetween(l.due, now), to, at: now }; l.owner = to; k++;
      this.step(l, "system", "late", { to, why: String(l.late.minutes) });
    }
    return k;
  }
  /** Hands a lead to another person (kept in its history). */
  reassign(n: number, to: string, who: string): Result {
    const l = this.lead(n);
    if (!l || !this.open(l)) return { ok: false, why: "crl_why_missing" };
    if (!this.members.some((m) => m.id === to) && to !== this.fallback) return { ok: false, why: "ld_why_members" };
    l.owner = to; this.step(l, who, "handed", { to });
    return { ok: true, id: String(n) };
  }
  disqualify(n: number, reason: string, who: string): Result {
    const l = this.lead(n);
    if (!l || !this.open(l)) return { ok: false, why: "crl_why_missing" };
    if (!LEAD_DQ.includes(reason)) return { ok: false, why: "ld_why_reason" };
    l.state = "disqualified"; l.dq = reason; this.step(l, who, "disqualified", { why: reason });
    return { ok: true, id: String(n) };
  }

  // ---- scores: LynkAssist's suggestions, never a decision ----------------------------------------------------------------------
  model = (): { version: number; signals: Record<string, number> } => this.models[this.models.length - 1]!;
  /** A new model version; scores already given keep the version they were worked out with. */
  setModel(signals: Record<string, number>, by: string): number {
    if (Object.values(signals).some((v) => !Number.isInteger(v))) return 0;
    const version = this.model().version + 1; this.models.push({ version, signals: { ...signals }, by, at: this.now() });
    return version;
  }
  score(n: number): Score | null {
    const l = this.lead(n);
    if (!l) return null;
    const m = this.model(), working = l.signals.filter((s) => s in m.signals).map((signal) => ({ signal, points: m.signals[signal]! }));
    const sum = working.reduce((a, w) => a + w.points, 0), s: Score = { version: m.version, score: Math.max(0, Math.min(100, sum)), working, suggestion: true, at: this.now() };
    l.scores.push(s);
    return s;
  }
  signal(n: number, s: string): void { const l = this.lead(n); if (l) l.signals.push(s); }

  // ---- conversion --------------------------------------------------------------------------------------------------------------
  /** Makes or joins one account and one contact; source, campaign, consent and every activity go with them. Never twice. */
  convert(n: number, who: string): Result & { account?: string; contact?: string; made?: { account: boolean; contact: boolean } } {
    const l = this.lead(n);
    if (!l) return { ok: false, why: "crl_why_missing" };
    if (l.converted) return { ok: false, why: "ld_why_converted" };
    if (!this.open(l)) return { ok: false, why: "ld_why_closed" };
    const companyName = l.company || l.name;
    let acc = this.crm.accountNamed(companyName, l.country)?.id, madeA = false, madeC = false;
    if (!acc) { const r = this.crm.addAccount({ name: companyName, country: l.country, territory: l.territory, owner: l.owner ?? who, team: [l.owner ?? who] }, who); if (!r.ok) return r; acc = r.id!; madeA = true; }
    let con = (l.contact ? this.crm.contact(l.contact) : undefined)?.id ?? this.crm.contactFor(l.email, l.phone)?.id;
    if (!con) {
      const r = this.crm.addContact({ name: l.name || companyName, email: l.email, phone: l.phone, accounts: [{ account: acc, role: "" }], lang: l.language }, who);
      if (!r.ok) return r; con = r.id!; madeC = true;
    } else this.crm.link(con, acc, "", who);
    for (const c of l.consents) this.crm.consent(con, c.channel, c.given, who);
    for (const t of l.touches) this.crm.record(who, "lead_source", con, { field: t.source, to: [t.campaign, t.partner].filter(Boolean).join(" · ") });
    for (const a of l.activities) this.crm.record(a.who, "lead_activity", con, { to: a.text });
    this.crm.record(who, "converted_from_lead", con, { from: String(l.n) });
    l.converted = { account: acc, contact: con, touches: l.touches.map((t) => ({ ...t })), at: this.now() }; l.state = "converted";
    this.step(l, who, "converted", { to: con });
    return { ok: true, id: String(n), account: acc, contact: con, made: { account: madeA, contact: madeC } };
  }
}
interface Pick0 { country: string; territory: string; product: string; language: string; segment: string }
