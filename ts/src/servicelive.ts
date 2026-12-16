/** LynkCRM's customer service at scale (enterprise step 7a, Johnny's CRM-08; requirements SVC-001 to SVC-005 and MOB-001; rules in
 *  catalog/service.v1.json, read through ts/src/service.generated.ts). Cases with category, priority, severity, escalation, root
 *  cause and the reopen policy; routing by skills, language, entitlement, availability, business hours and workload; service levels
 *  timed only in business minutes of the case's calendar, stopped while waiting on the customer or a third party; entitlements;
 *  knowledge with review, versions, audiences and translations; the customer portal; quality reviews; satisfaction through
 *  LynkSurvey; and field visits captured offline with their clash rule. Conversations are LynkChat's (ts/src/inboxlive.ts), handed
 *  in; LynkSurvey is a door (SvSurvey). Times are whole minutes since 1970 (UTC). */
import { SERVICE } from "./service.generated.js";
import type { LiveInbox, InChannel } from "./inboxlive.js";
import { format, luhnDigit } from "./idformat.js";
import { randomBelow } from "./emulator.js";

const SV = SERVICE;
export type SvRole = keyof typeof SV.roles;
export type SvState = (typeof SV.case.states)[number];
export type SvPriority = (typeof SV.case.priorities)[number];
export type SvSeverity = (typeof SV.case.severities)[number];
export type SvLevel = (typeof SV.escalation.levels)[number];
export type SvEntitlement = keyof typeof SV.entitlements.levels;
export type SvCause = (typeof SV.root_cause.causes)[number];
export type SvAudience = (typeof SV.knowledge.audiences)[number];
export interface SvRes { ok: boolean; why?: string; id?: string; value?: number; held?: boolean }

export interface SvCalendar { id: string; offset: number; days: readonly number[]; open: number; close: number; holidays: readonly string[] }
export interface SvCategory { id: string; skills: string[]; rootCause: boolean }
export interface SvAgent { id: string; name: string; role: SvRole; skills: string[]; langs: string[]; entitlements: SvEntitlement[]; online: boolean; calendar: string; team: string; last: number }
export interface SvCustomer { id: string; org: string; entitlement: SvEntitlement; calendar: string }
export interface SvSegment { from: number; to: number | null }
export interface SvCase {
  /** id is the engine's own key, never shown; ref is the LOCASE- support case reference people see (random, with check digit). */
  id: string; ref: string; seq: number; conv: string; customer: string; org: string; channel: InChannel; category: string; priority: SvPriority; severity: SvSeverity; lang: string;
  entitlement: SvEntitlement; outside: boolean; calendar: string; state: SvState; agent: string | null; level: number; queueWhy: string | null;
  opened: number; segments: SvSegment[]; solvedAt: number | null; closedAt: number | null; cause: SvCause | null; causeNote: string;
  linkedTo: string | null; reopened: number; history: { at: number; what: string; by: string; reason?: string }[];
}
export interface SvTargetState { target: number; elapsed: number; state: "running" | "at_risk" | "missed" | "met" | "paused"; due: number | null }
export interface SvVersion { n: number; text: string; by: string; state: "draft" | "in_review" | "published" | "retired"; reviewedBy: string | null; at: number }
export interface SvArticle { id: string; title: string; audience: SvAudience; author: string; versions: SvVersion[]; translations: Record<string, { from: number; text: string; by: string }> }
export interface SvReview { id: string; case: string; reviewer: string; agent: string; scores: Record<string, number>; bp: number; at: number }
export interface SvAnswer { case: string; rating: number; agent: string; team: string; category: string }
export interface SvVisit { id: string; case: string; agent: string; state: (typeof SV.visits.states)[number]; fields: Record<string, string>; fieldBy: Record<string, string>; version: number; fieldVersion: Record<string, number>; seen: Set<string> }
export interface SvClash { id: string; visit: string; field: string; device: string; cloud: string; deviceBy: string; cloudBy: string; settled: boolean }
/** LynkSurvey as the door: the one question after a case is solved, on the case's channel; answers come back through answer(). */
export interface SvSurvey { ask(caseId: string, channel: InChannel, lang: string): string }

const SVC_MIN_DAY = 1440;
const isoDay = (d: number): string => new Date(d * 86_400_000).toISOString().slice(0, 10);
const weekday = (d: number): number => ((d + 3) % 7) + 1;              // 1970-01-01 was a Thursday; 1 is Monday
const halfUp = (num: number, den: number): number => Math.floor((2 * num + den) / (2 * den));

/** Business minutes of a calendar in [a, b): only open hours of working days that are not holidays, in the calendar's own clock. */
export function businessMinutes(cal: SvCalendar, a: number, b: number): number {
  if (b <= a) return 0;
  const la = a + cal.offset, lb = b + cal.offset;
  let sum = 0;
  for (let d = Math.floor(la / SVC_MIN_DAY); d <= Math.floor((lb - 1) / SVC_MIN_DAY); d++) {
    if (!cal.days.includes(weekday(d)) || cal.holidays.includes(isoDay(d))) continue;
    const s = Math.max(la, d * SVC_MIN_DAY + cal.open), e = Math.min(lb, d * SVC_MIN_DAY + cal.close);
    if (e > s) sum += e - s;
  }
  return sum;
}
/** The moment (UTC minutes) when `minutes` business minutes have passed after `from`. */
export function addBusiness(cal: SvCalendar, from: number, minutes: number): number {
  let left = minutes, l = from + cal.offset;
  if (left <= 0) return from;
  for (let d = Math.floor(l / SVC_MIN_DAY), guard = 0; guard < 4000; d++, guard++) {
    if (!cal.days.includes(weekday(d)) || cal.holidays.includes(isoDay(d))) continue;
    const s = Math.max(l, d * SVC_MIN_DAY + cal.open), e = d * SVC_MIN_DAY + cal.close;
    if (e <= s) continue;
    if (e - s >= left) return s + left - cal.offset;
    left -= e - s;
  }
  throw new Error("calendar has no open hours");
}
export function sampleCalendar(): SvCalendar { const c = SV.calendars.sample; return { id: c.id, offset: c.offset_minutes, days: [...c.days], open: c.open, close: c.close, holidays: [...c.holidays] }; }

export class LiveService {
  cases: SvCase[] = [];
  agents: SvAgent[] = [];
  customers: SvCustomer[] = [];
  categories: SvCategory[] = [];
  calendars: SvCalendar[] = [sampleCalendar()];
  articles: SvArticle[] = [];
  reviews: SvReview[] = [];
  answers: SvAnswer[] = [];
  asked = new Set<string>();
  visits: SvVisit[] = [];
  clashes: SvClash[] = [];
  avoided = 0;
  private n = 0;
  constructor(readonly inbox: LiveInbox, readonly survey: SvSurvey | null = null) {}
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  private refs = new Set<string>();
  /** A random LOCASE- support case reference from the id registry: random digits with the check digit, never reused. */
  private ref(): string {
    for (;;) {
      const p11 = String(randomBelow(100000)).padStart(5, "0") + String(randomBelow(1000000)).padStart(6, "0");
      const r = format("CASE", p11 + luhnDigit(p11));
      if (!this.refs.has(r)) { this.refs.add(r); return r; }
    }
  }
  /** The reference people see for a case, never its key. */
  refOf(id: string | null): string { return (id && this.case(id)?.ref) || ""; }
  private agent(id: string | null): SvAgent | undefined { return this.agents.find((a) => a.id === id); }
  private may(by: string, roles: readonly SvRole[]): boolean { const a = this.agent(by); return !!a && (a.role === "owner" || roles.includes(a.role)); }
  cal(id: string): SvCalendar { return this.calendars.find((c) => c.id === id) ?? this.calendars[0]!; }
  case(id: string): SvCase | undefined { return this.cases.find((c) => c.id === id); }

  // ---- setup -------------------------------------------------------------------------------------------------------------------
  addAgent(a: Omit<SvAgent, "last">): SvAgent { const x = { ...a, last: 0 }; this.agents.push(x); return x; }
  addCustomer(c: SvCustomer): void { this.customers.push(c); }
  addCategory(c: SvCategory): void { this.categories.push(c); }
  addCalendar(by: string, c: SvCalendar): SvRes {
    if (!this.may(by, ["service_manager"])) return { ok: false, why: "role" };
    if (!(0 <= c.open && c.open < c.close && c.close <= SVC_MIN_DAY) || !c.days.length) return { ok: false, why: "hours" };
    this.calendars = this.calendars.filter((x) => x.id !== c.id).concat(c); return { ok: true, id: c.id };
  }

  // ---- cases ---------------------------------------------------------------------------------------------------------------------
  /** A case from a conversation in LynkChat's inbox. The severity sets the lowest priority. */
  open(o: { conv: string; category: string; priority: SvPriority; severity: SvSeverity; lang?: string; at: number }): SvRes {
    const cv = this.inbox.conv(o.conv); if (!cv) return { ok: false, why: "conversation" };
    const cust = this.customers.find((c) => c.id === cv.customer); if (!cust) return { ok: false, why: "customer" };
    if (!this.categories.some((c) => c.id === o.category)) return { ok: false, why: "category" };
    const order = SV.case.priorities as readonly string[];
    const floor = SV.case.severity_floor[o.severity];
    const priority = (order.indexOf(o.priority) < order.indexOf(floor) ? floor : o.priority) as SvPriority;
    const ent = SV.entitlements.levels[cust.entitlement];
    const id = this.id("case");
    const c: SvCase = { id, ref: this.ref(), seq: this.n, conv: o.conv, customer: cust.id, org: cust.org, channel: cv.channel, category: o.category, priority, severity: o.severity, lang: o.lang ?? cv.lang,
      entitlement: cust.entitlement, outside: !(ent.channels as readonly string[]).includes(cv.channel), calendar: cust.calendar, state: "new", agent: null, level: 0, queueWhy: null,
      opened: o.at, segments: [{ from: o.at, to: null }], solvedAt: null, closedAt: null, cause: null, causeNote: "", linkedTo: null, reopened: 0, history: [{ at: o.at, what: "opened", by: "customer" }] };
    this.cases.push(c);
    this.route(id, o.at);
    return { ok: true, id };
  }
  /** Routing in the register's order; never by a customer's value. */
  route(caseId: string, at: number): SvRes {
    const c = this.case(caseId); if (!c) return { ok: false, why: "case" };
    const need = this.categories.find((x) => x.id === c.category)?.skills ?? [];
    let pool = this.agents.filter((a) => a.role === "agent" || a.role === "lead");
    const steps: [string, (a: SvAgent) => boolean][] = [
      ["skills", (a) => need.every((s) => a.skills.includes(s))],
      ["language", (a) => a.langs.includes(c.lang)],
      ["entitlement", (a) => a.entitlements.includes(c.entitlement)],
      ["availability", (a) => a.online],
      ["business_hours", (a) => businessMinutes(this.cal(a.calendar), at, at + 1) === 1],
      ["workload", (a) => this.openFor(a.id) < SV.routing.max_open],
    ];
    for (const [why, keep] of steps) { const next = pool.filter(keep); if (!next.length) { c.queueWhy = why; c.agent = null; return { ok: false, why }; } pool = next; }
    pool.sort((x, y) => this.openFor(x.id) - this.openFor(y.id) || x.last - y.last || (x.id < y.id ? -1 : 1));
    const pick = pool[0]!;
    c.agent = pick.id; c.queueWhy = null; pick.last = at; if (c.state === "new") c.state = "open";
    this.inbox.assign(c.conv, pick.id);
    c.history.push({ at, what: "assigned", by: "routing" });
    return { ok: true, id: pick.id };
  }
  /** Queued cases, oldest first, try routing again (when someone comes online, back into hours or frees a place). */
  routeQueue(at: number): number {
    let n = 0;
    for (const c of [...this.cases].sort((x, y) => x.opened - y.opened || x.seq - y.seq)) if (!c.agent && c.state !== "solved" && c.state !== "closed" && this.route(c.id, at).ok) n++;
    return n;
  }
  openFor(agent: string): number { return this.cases.filter((c) => c.agent === agent && c.state !== "solved" && c.state !== "closed").length; }
  /** A person reassigns (a lead, the service manager or the owner). */
  reassign(caseId: string, to: string, by: string, at: number): SvRes {
    const c = this.case(caseId); if (!c) return { ok: false, why: "case" };
    if (!this.may(by, ["lead", "service_manager"])) return { ok: false, why: "role" };
    if (!this.agent(to)) return { ok: false, why: "agent" };
    c.agent = to; c.queueWhy = null; this.inbox.assign(c.conv, to); c.history.push({ at, what: "reassigned", by }); return { ok: true };
  }
  /** Moves between open and the two waiting states; waiting stops the clock. */
  setState(caseId: string, state: "open" | "waiting_on_customer" | "waiting_on_third_party", by: string, at: number): SvRes {
    const c = this.case(caseId); if (!c) return { ok: false, why: "case" };
    if (c.state === "solved" || c.state === "closed") return { ok: false, why: "solved" };
    const pausing = (SV.case.pauses as readonly string[]).includes(state), wasPaused = (SV.case.pauses as readonly string[]).includes(c.state);
    const seg = c.segments[c.segments.length - 1]!;
    if (pausing && !wasPaused && seg.to === null) seg.to = at;
    if (!pausing && wasPaused) c.segments.push({ from: at, to: null });
    c.state = state; c.history.push({ at, what: state, by }); return { ok: true };
  }
  /** The organisation answers (public) or writes a note, through LynkChat's inbox (collision guard there). */
  answer(caseId: string, by: string, kind: "public" | "note", text: string, at: number, confirm = false): SvRes {
    const c = this.case(caseId); if (!c) return { ok: false, why: "case" };
    const r = this.inbox.write(c.conv, by, kind, text, at, confirm); if (!r.ok) return r;
    if (kind === "public" && c.state === "new") c.state = "open";
    return { ok: true, id: r.id };
  }
  /** The customer writes on any channel or the portal: a waiting case starts again; a solved one reopens within the policy, otherwise a new linked case opens. */
  customerWrites(caseId: string, text: string, at: number): SvRes {
    const c = this.case(caseId); if (!c) return { ok: false, why: "case" };
    if (c.state === "closed" || (c.state === "solved" && at - (c.solvedAt ?? at) > SV.case.reopen_days * SVC_MIN_DAY)) {
      const r = this.inbox.open(c.channel, c.customer, c.org, c.lang, "", at); if (!r.ok) return r;
      this.inbox.fromCustomer(r.id!, text, at);
      const n = this.open({ conv: r.id!, category: c.category, priority: c.priority, severity: c.severity, lang: c.lang, at });
      if (n.ok) this.case(n.id!)!.linkedTo = c.id;
      return n;
    }
    this.inbox.fromCustomer(c.conv, text, at);
    if (c.state === "solved") { c.state = "open"; c.solvedAt = null; c.reopened += 1; c.segments.push({ from: at, to: null }); c.history.push({ at, what: "reopened", by: "customer" }); }
    else if ((SV.case.pauses as readonly string[]).includes(c.state)) this.setState(c.id, "open", "customer", at);
    return { ok: true, id: c.id };
  }
  /** Solved, with a root cause where the category asks for one ("other" needs words); the satisfaction question goes out through LynkSurvey. */
  solve(caseId: string, by: string, at: number, cause?: SvCause, note = ""): SvRes {
    const c = this.case(caseId); if (!c) return { ok: false, why: "case" };
    if (c.state === "solved" || c.state === "closed") return { ok: false, why: "solved" };
    const cat = this.categories.find((x) => x.id === c.category);
    if (cat?.rootCause && !cause) return { ok: false, why: "root_cause" };
    if (cause && !(SV.root_cause.causes as readonly string[]).includes(cause)) return { ok: false, why: "root_cause" };
    if (cause === "other" && !note.trim()) return { ok: false, why: "root_cause_note" };
    const seg = c.segments[c.segments.length - 1]!; if (seg.to === null) seg.to = at;
    c.state = "solved"; c.solvedAt = at; c.cause = cause ?? null; c.causeNote = note; c.history.push({ at, what: "solved", by });
    if (this.survey && !this.asked.has(c.id)) { this.survey.ask(c.id, c.channel, c.lang); this.asked.add(c.id); }
    return { ok: true };
  }
  /** A person escalates with a reason; nothing goes back down by itself. */
  escalate(caseId: string, by: string, reason: string, at: number): SvRes {
    const c = this.case(caseId); if (!c) return { ok: false, why: "case" };
    if (!reason.trim()) return { ok: false, why: "reason" };
    if (c.level >= SV.escalation.levels.length - 1) return { ok: false, why: "top" };
    c.level += 1; c.history.push({ at, what: `escalated_${SV.escalation.levels[c.level]}`, by, reason }); return { ok: true, value: c.level };
  }

  // ---- service levels ------------------------------------------------------------------------------------------------------------
  target(c: SvCase, which: "first" | "resolve"): number { return halfUp(SV.sla.targets[c.priority][which] * SV.entitlements.levels[c.entitlement].scale_bp, 10000); }
  /** Business minutes the clock has run up to `until` (segments only: waiting and solved time never count). */
  elapsed(c: SvCase, until: number): number {
    const cal = this.cal(c.calendar);
    return c.segments.reduce((s, g) => s + businessMinutes(cal, g.from, Math.min(g.to ?? until, until)), 0);
  }
  sla(caseId: string, which: "first" | "resolve", now: number): SvTargetState {
    const c = this.case(caseId)!, target = this.target(c, which);
    const doneAt = which === "first" ? this.inbox.firstAnswer(c.conv) : c.solvedAt;
    const until = doneAt ?? now, elapsed = this.elapsed(c, until);
    if (doneAt !== null) return { target, elapsed, state: elapsed <= target ? "met" : "missed", due: null };
    if (elapsed > target) return { target, elapsed, state: "missed", due: null };
    const paused = (SV.case.pauses as readonly string[]).includes(c.state);
    const due = paused ? null : addBusiness(this.cal(c.calendar), now, target - elapsed);
    return { target, elapsed, state: paused ? "paused" : elapsed * 10000 >= target * SV.sla.at_risk_bp ? "at_risk" : "running", due };
  }
  /** The regular run: escalates at risk and missed cases one way only, and closes solved cases after close_after_days. */
  tick(now: number): { escalated: number; closed: number } {
    let escalated = 0, closed = 0;
    for (const c of this.cases) {
      if (c.state === "solved" && c.solvedAt !== null && now - c.solvedAt >= SV.case.close_after_days * SVC_MIN_DAY) { c.state = "closed"; c.closedAt = now; c.history.push({ at: now, what: "closed", by: "rule" }); closed++; continue; }
      if (c.state === "solved" || c.state === "closed") continue;
      const worst = (["first", "resolve"] as const).map((w) => this.sla(c.id, w, now).state);
      const want = worst.includes("missed") ? 2 : worst.includes("at_risk") ? 1 : 0;
      if (want > c.level) { c.level = want; c.history.push({ at: now, what: `escalated_${SV.escalation.levels[want]}`, by: "rule", reason: want === 2 ? "missed" : "at_risk" }); escalated++; }
    }
    return { escalated, closed };
  }

  // ---- knowledge -----------------------------------------------------------------------------------------------------------------
  draftArticle(by: string, title: string, audience: SvAudience, text: string, at: number): SvRes {
    if (!this.may(by, ["knowledge_editor", "agent", "lead"])) return { ok: false, why: "role" };
    if (!title.trim() || !text.trim()) return { ok: false, why: "empty" };
    const id = this.id("kb"); this.articles.push({ id, title, audience, author: by, versions: [{ n: 1, text, by, state: "draft", reviewedBy: null, at }], translations: {} }); return { ok: true, id };
  }
  article(id: string): SvArticle | undefined { return this.articles.find((a) => a.id === id); }
  published(a: SvArticle): SvVersion | undefined { return [...a.versions].reverse().find((v) => v.state === "published"); }
  /** A new version of a published article (the published version never changes). */
  revise(id: string, by: string, text: string, at: number): SvRes {
    const a = this.article(id); if (!a) return { ok: false, why: "article" };
    if (a.versions.some((v) => v.state === "draft" || v.state === "in_review")) return { ok: false, why: "open_version" };
    const n = a.versions.length + 1; a.versions.push({ n, text, by, state: "draft", reviewedBy: null, at }); return { ok: true, value: n };
  }
  submit(id: string, by: string): SvRes { const a = this.article(id), v = a?.versions.find((x) => x.state === "draft"); if (!a || !v) return { ok: false, why: "draft" }; if (v.by !== by) return { ok: false, why: "author" }; v.state = "in_review"; return { ok: true }; }
  /** A knowledge editor other than the version's writer publishes it; the one before is retired. */
  approve(id: string, by: string, at: number): SvRes {
    const a = this.article(id), v = a?.versions.find((x) => x.state === "in_review"); if (!a || !v) return { ok: false, why: "in_review" };
    if (!this.may(by, ["knowledge_editor"])) return { ok: false, why: "role" };
    if (v.by === by) return { ok: false, why: "own_work" };
    for (const o of a.versions) if (o.state === "published") o.state = "retired";
    v.state = "published"; v.reviewedBy = by; v.at = at; return { ok: true, value: v.n };
  }
  translate(id: string, lang: string, text: string, by: string): SvRes {
    const a = this.article(id), p = a && this.published(a); if (!a || !p) return { ok: false, why: "published" };
    a.translations[lang] = { from: p.n, text, by }; return { ok: true };
  }
  /** Translations made from an older version than the one published now. */
  outOfDate(id: string): string[] { const a = this.article(id), p = a && this.published(a); if (!a || !p) return []; return Object.entries(a.translations).filter(([, t]) => t.from < p.n).map(([l]) => l).sort(); }
  /** The portal's articles: public for anyone, customers only when signed in, never internal. */
  portalArticles(signedIn: boolean): SvArticle[] { return this.articles.filter((a) => this.published(a) && (a.audience === "public" || (a.audience === "customers" && signedIn))); }

  // ---- portal ----------------------------------------------------------------------------------------------------------------------
  /** A customer's own organisation's cases with their public messages only. */
  portalCases(org: string): { case: SvCase; messages: ReturnType<LiveInbox["customerView"]> }[] { return this.cases.filter((c) => c.org === org).map((c) => ({ case: c, messages: this.inbox.customerView(c.conv) })); }
  /** The customer says an article answered them: counted as a case avoided only then. */
  avoidedByArticle(articleId: string): SvRes { if (!this.article(articleId)) return { ok: false, why: "article" }; this.avoided += 1; return { ok: true, value: this.avoided }; }
  /** The customer solves their own case from the portal. */
  customerSolves(caseId: string, org: string, at: number): SvRes { const c = this.case(caseId); if (!c || c.org !== org) return { ok: false, why: "case" }; return this.solve(caseId, "customer", at, c.cause ?? undefined); }

  // ---- quality and satisfaction --------------------------------------------------------------------------------------------------
  /** A review by someone who did not answer the case: each criterion 0 to scale, the weighted share in basis points. */
  review(caseId: string, reviewer: string, scores: Record<string, number>, at: number): SvRes {
    const c = this.case(caseId); if (!c || !c.agent) return { ok: false, why: "case" };
    if (!this.may(reviewer, ["qa_reviewer", "lead"])) return { ok: false, why: "role" };
    const answered = new Set(this.inbox.staffView(c.conv).filter((m) => !m.fromCustomer).map((m) => m.author));
    if (reviewer === c.agent || answered.has(reviewer)) return { ok: false, why: "own_work" };
    const crit = SV.qa.criteria as Record<string, number>;
    if (Object.keys(scores).sort().join() !== Object.keys(crit).sort().join() || Object.values(scores).some((s) => !Number.isInteger(s) || s < 0 || s > SV.qa.scale)) return { ok: false, why: "scores" };
    const bp = halfUp(Object.entries(crit).reduce((s, [k, w]) => s + w * scores[k]!, 0), SV.qa.scale);
    const id = this.id("qa"); this.reviews.push({ id, case: caseId, reviewer, agent: c.agent, scores, bp, at }); return { ok: true, id, value: bp };
  }
  /** The satisfaction answer LynkSurvey hands back (1 to scale; never required). */
  rate(caseId: string, rating: number): SvRes {
    const c = this.case(caseId); if (!c || !this.asked.has(caseId)) return { ok: false, why: "not_asked" };
    if (!Number.isInteger(rating) || rating < 1 || rating > SV.csat.scale) return { ok: false, why: "rating" };
    if (this.answers.some((a) => a.case === caseId)) return { ok: false, why: "answered" };
    this.answers.push({ case: caseId, rating, agent: c.agent ?? "", team: this.agent(c.agent)?.team ?? "", category: c.category }); return { ok: true };
  }
  /** Results by agent, team or category: the count and the average times 100; a group below min_answers is hidden. */
  satisfaction(by: "agent" | "team" | "category"): { group: string; count: number; avg100: number | null; hidden: boolean }[] {
    const groups = new Map<string, number[]>();
    for (const a of this.answers) { const k = a[by]; groups.set(k, [...(groups.get(k) ?? []), a.rating]); }
    return [...groups.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([group, r]) => r.length < SV.csat.min_answers
      ? { group, count: r.length, avg100: null, hidden: true } : { group, count: r.length, avg100: halfUp(r.reduce((s, x) => s + x, 0) * 100, r.length), hidden: false });
  }

  // ---- field visits (offline) ----------------------------------------------------------------------------------------------------
  planVisit(caseId: string, agent: string, fields: Record<string, string>): SvRes {
    const c = this.case(caseId); if (!c) return { ok: false, why: "case" };
    const id = this.id("visit"), fv: Record<string, number> = {}, fb: Record<string, string> = {};
    for (const k of Object.keys(fields)) { fv[k] = 0; fb[k] = "cloud"; }
    this.visits.push({ id, case: caseId, agent, state: "planned", fields: { ...fields }, fieldBy: fb, version: 0, fieldVersion: fv, seen: new Set() }); return { ok: true, id };
  }
  /** A change made in the cloud (by someone in the office). */
  cloudEdit(visitId: string, by: string, changes: Record<string, string>): SvRes {
    const v = this.visits.find((x) => x.id === visitId); if (!v) return { ok: false, why: "visit" };
    v.version += 1; for (const [k, val] of Object.entries(changes)) { v.fields[k] = val; v.fieldVersion[k] = v.version; v.fieldBy[k] = by; } return { ok: true, value: v.version };
  }
  /** A sealed record from the device, sent when a link exists: joins once by device and sequence number; a field the cloud also changed since the device's copy becomes a clash. */
  sync(visitId: string, rec: { device: string; seq: number; by: string; base: number; changes: Record<string, string>; state?: SvVisit["state"] }): { ok: boolean; why?: string; joined: string[]; clashes: string[] } {
    const v = this.visits.find((x) => x.id === visitId); if (!v) return { ok: false, why: "visit", joined: [], clashes: [] };
    const key = `${rec.device}:${rec.seq}`; if (v.seen.has(key)) return { ok: true, why: "repeat", joined: [], clashes: [] };
    v.seen.add(key);
    const joined: string[] = [], clashes: string[] = [];
    for (const [k, val] of Object.entries(rec.changes)) {
      if ((v.fieldVersion[k] ?? 0) > rec.base && v.fields[k] !== val) { this.clashes.push({ id: this.id("clash"), visit: v.id, field: k, device: val, cloud: v.fields[k] ?? "", deviceBy: rec.by, cloudBy: v.fieldBy[k] ?? "", settled: false }); clashes.push(k); continue; }
      v.fields[k] = val; v.fieldBy[k] = rec.by; joined.push(k);
    }
    if (rec.state) v.state = rec.state;
    v.version += 1; for (const k of joined) v.fieldVersion[k] = v.version;
    return { ok: true, joined, clashes };
  }
  /** A lead who made neither change settles a clash. */
  settle(clashId: string, by: string, keep: "device" | "cloud"): SvRes {
    const x = this.clashes.find((c) => c.id === clashId); if (!x || x.settled) return { ok: false, why: "clash" };
    if (!this.may(by, ["lead", "service_manager"])) return { ok: false, why: "role" };
    if (by === x.deviceBy || by === x.cloudBy) return { ok: false, why: "own_work" };
    const v = this.visits.find((y) => y.id === x.visit)!;
    if (keep === "device") { v.fields[x.field] = x.device; v.fieldBy[x.field] = x.deviceBy; v.version += 1; v.fieldVersion[x.field] = v.version; }
    x.settled = true; return { ok: true };
  }

  // ---- reports -------------------------------------------------------------------------------------------------------------------
  report(now: number): { byState: Record<string, number>; first: { met: number; missed: number; running: number }; resolve: { met: number; missed: number; running: number }; causes: Record<string, number>; queued: number; outside: number } {
    const byState: Record<string, number> = {}, causes: Record<string, number> = {};
    const first = { met: 0, missed: 0, running: 0 }, resolve = { met: 0, missed: 0, running: 0 };
    let queued = 0, outside = 0;
    for (const c of this.cases) {
      byState[c.state] = (byState[c.state] ?? 0) + 1;
      if (c.cause) causes[c.cause] = (causes[c.cause] ?? 0) + 1;
      if (!c.agent && c.state !== "closed") queued++;
      if (c.outside) outside++;
      for (const [w, box] of [["first", first], ["resolve", resolve]] as const) { const s = this.sla(c.id, w, now).state; if (s === "met") box.met++; else if (s === "missed") box.missed++; else box.running++; }
    }
    return { byState, first, resolve, causes, queued, outside };
  }
}
