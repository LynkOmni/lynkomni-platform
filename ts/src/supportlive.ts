/** LynkSupport (build section 6; rules in catalog/support.v1.json, read through ts/src/support.generated.ts). One system for every
 *  desk. LynkAssist answers first and a person is always one tap away; safety, security and fraud go straight to a person. Outside a
 *  desk's hours, or when the person chooses not to wait, the conversation becomes a case with a promised time. Clocks count only the
 *  minutes the desk is open (ts/src/bizcal.ts, shared with LynkCRM and LynkChat). A helper sees a person's data only through a yes that
 *  ends by itself, and never changes a sign-in detail. Times are whole minutes since 1970 (UTC). A refusal's why is a short code. */
import { SUPPORT_RULES } from "./support.generated.js";
import { bizAdd, bizMinutes } from "./bizcal.js";
import type { BizCalendar } from "./bizcal.js";
import { format, luhnDigit } from "./idformat.js";
import { srCanSolve, srChoose, srFreeAt, srFreeTimes, srNeeds, srOrder, srRegion } from "./supportroute.js";
import type { SrBusy, SrHelper, SrOrder, SrStep, SrStops, SrTalk, SrTicket } from "./supportroute.js";

const SR = SUPPORT_RULES;
export type SuLevel = (typeof SR.levels)[number];
export type SuTopic = (typeof SR.topics)[number];
export type SuStep = (typeof SR.steps)[number];
export type SuAsks = (typeof SR.asks)[number];
export type SuDeskId = (typeof SR.desks)[number]["id"];
export type SuScope = (typeof SR.consent.scopes)[number];
export type SuTrack = (typeof SR.tracker)[SuStep];
export type SuIncStep = (typeof SR.incident.steps)[number];
export interface SuRes { ok: boolean; why?: string; id?: string }
export interface SuDesk { id: SuDeskId; topics: readonly string[]; calendar: "office" | "always"; side?: string; asks?: string; services?: readonly string[]; restricted?: boolean }
export interface SuHelper { id: string; desk: SuDeskId; langs: string[]; lead: boolean; online: boolean; last: number;
  /** The most open conversations their lead gave them; the register's limit when absent. */ limit?: number;
  /** In training: answers go out only while their lead is in the conversation. */ learner?: boolean;
  /** What they can solve, wherever they sit; absent: the issues of their own desk. */ skills?: string[]; /** Rights they hold; absent: those of their desk. */ rights?: string[];
  /** The country they work from. */ country?: string; /** Accounts of people they know: never given to them. */ knows?: string[]; /** New or changed issues they practised since the last version. */ refreshed?: string[]; /** The end of today's shift. */ ends?: number; /** Since when their connection is gone. */ lost?: number; /** Resting after a hard ticket until then: nobody new is given to them. */ rests?: number; /** On a short break with this name: nobody new is given to them, their own tickets stay. */ away?: string }
/** A team named by its problem: the system works out where it belongs. */
export interface SuTurn { topic: SuTopic; service?: string; issue?: string }
export type SuPassReason = (typeof SR.desk_team.pass_reasons)[number];
/** A conversation offered to a colleague or a team; whoever has it keeps it until this is accepted. */
export interface SuPass { from: string; to: string | null; desk: SuDeskId; reason: SuPassReason; note: string; at: number; until: number; turn?: SuTurn }
/** A line both sides see: someone passed the conversation on, a shift ended, a lead joined. */
export interface SuLine { kind: "passed" | "shift_end" | "supervisor_joined" | "supervisor_left" | "solved" | "reopened"; who: string; to: string; desk: SuDeskId; at: number }
export interface SuBoard { waiting: number; longest: number; atRisk: string[]; missed: string[]; noOwner: string[]; passing: string[]; helpers: { id: string; online: boolean; open: number; limit: number; hard: number; learner: boolean; away?: string }[]; moves: { case: string; at: number; from: string; to: string; reason: string; note: string }[] }
export interface SuAsk { account: string; topic: SuTopic; side: "internal" | "external"; asks: SuAsks; service: string; level: SuLevel; lang: string; country: string; text: string; at: number;
  /** A known issue of the register. */ issue?: string; /** How much it stops the person. */ stops?: SrStops; /** Helpers a complaint is about: it is closed to them. */ about?: string[];
  /** It can only be solved from this moment on (a partner or a shop that opens then): it is given then, and the promise counts from then. */ ready?: number }
export interface SuMessage { from: "person" | "assist" | "helper" | "note" | "system"; who: string; text: string; at: number; origin: string; /** Covered at the desk because it hurts: still there, opened only on purpose. */ covered?: boolean; /** A file in place of words; the other side sees it after its check. */ file?: SuFile }
/** A ready answer of the team (own: "") or of one helper. {name} and {number} are filled in. */
export interface SuReady { id: string; own: string; desk: SuDeskId; title: string; text: string }
export interface SuFile { id: string; name: string; size: number; state: "checking" | "safe" | "warned" | "held" | "refused" }
export type SuNeed = (typeof SR.routing.needs.list)[number];
/** A colleague, or someone who helps for the person: sees the ticket and writes in it after their own yes. */
export interface SuMate { who: string; as: "colleague" | "for_me"; yes: boolean; at: number }
/** A sample ticket a helper answers to earn a skill, and what the lead said about it. */
export interface SuPractice { id: string; who: string; skill: string; case: string; text: string; answer: string; state: "open" | "sent" | "good" | "again"; /** A new or changed problem: one good answer is enough. */ issue?: string }
export interface SuCase extends SuAsk {
  /** 1 to 5, by the person. */ stars?: number; /** Words they added to it, only if they liked. */ said?: string;
  /** Put aside by the helper who has it, until a morning. */ aside?: { who: string; until: number }; /** Labels of the lead's list. */ labels?: string[]; /** Who follows it, and how many messages they saw. */ follows?: Record<string, number>;
  /** They wrote by email and are not signed in: general help only; sure: the sender was proven (services/support_mail.py). */ mail?: { sure: boolean };
  id: string; /** The number people see (LOCASE-); the id is the engine's own key. */ ref: string; desk: SuDeskId; fast: boolean;
  /** Since when the helper has the ticket open and is in the conversation; before that they are still reading. */ on: number | null; step: SuStep; helper: string | null; messages: SuMessage[]; tried: string[];
  asked: number | null;                  // when a person was asked for: the reply clock starts here
  answered: number | null;               // a person's first answer
  pauses: { from: number; to: number | null }[]; resolved: number | null;
  written: boolean;                      // true: a case with a promised time, not a live wait
  promise: number | null; into: string | null; after: string | null; incident: string | null; raised: boolean;
  pass: SuPass | null; lines: SuLine[]; with: string[];     // offered to someone, the lines both sides see, the leads who joined
  /** The time they chose instead of waiting, and with whom; within: the minutes from then in which the answer is promised. */ time?: { who: string; at: number }; within?: number;
  found: SrStep | null;                  // how the search found the helper
  kept: boolean;                         // the lead has it to the end
  linked: string[]; voice: string | null; task: { until: number } | null;      // other tickets of the same matter; whose helper speaks for this one; work asked of another team
  experts: { who: string; until: number }[]; words: { by: string; until: number; kept: number | null }[];       // who was asked to look, and the helpers' own promises
  money: (typeof SR.routing.money.states)[number] | null; reminded: number; /** The short plan both sides see. */ plan: { text: string; done: number | null }[]; /** Who else may see this ticket and write in it. */ mates: SuMate[]; review: { by: string; good: boolean; why: string; at: number } | null;
  audit: { who: string; what: string; at: number; why: string }[];
}
export interface SuClock { target: number; elapsed: number; state: "running" | "at_risk" | "missed" | "met" | "paused"; due: number | null }
export interface SuPromise { desk: SuDeskId; minutes: number; due: number; open: boolean }
export interface SuPlace { position: number; low: number | null; high: number | null }
export interface SuHandover { question: string; tried: string[]; answers: string[] }
export interface SuConsent { id: string; account: string; case: string; helper: string; scope: SuScope; reason: string; minutes: number; state: "asked" | "given" | "refused" | "ended"; from: number | null; until: number | null }
export interface SuView { id: string; case: string; helper: string; from: number; to: number | null }
export interface SuIncident { id: string; services: string[]; countries: string[]; step: SuIncStep; told: string[] }
export interface SuTell { account: string; lang: string; step: SuIncStep; incident: string }

const suWhole = (n: number): boolean => Number.isInteger(n) && n >= 0;
const SU_DESKS: readonly SuDesk[] = SR.desks;
const suCal = (d: SuDeskId): BizCalendar => { const id = SU_DESKS.find((x) => x.id === d)!.calendar, c = SR.calendars[id]; return { id, ...c }; };
const suFast = (t: SuTopic): boolean => (SR.fast_topics as readonly string[]).includes(t);
export const suFastTopic = suFast;
/** Open at this minute: the next minute is a business minute. */
export const suOpen = (d: SuDeskId, at: number): boolean => bizMinutes(suCal(d), at, at + 1) === 1;
/** The desk of a request: a fast topic, who asks, the Storefront side, a service with its own desk, then the topic. */
export function suDesk(x: Pick<SuAsk, "topic" | "side" | "asks" | "service">): SuDeskId {
  const byTopic = SU_DESKS.find((d) => d.topics.includes(x.topic))!.id;
  if (suFast(x.topic) || x.topic === "complaint") return byTopic;
  const who = SU_DESKS.find((d) => d.asks === x.asks); if (who) return who.id;
  if (x.side === "external") return SU_DESKS.find((d) => d.side === "external")!.id;
  if (x.topic === "general" || x.topic === "technical") { const own = SU_DESKS.find((d) => d.services?.includes(x.service)); if (own) return own.id; }
  return byTopic;
}
const suTargets = (level: SuLevel, fast: boolean): { reply: number; resolve: number } => (fast ? SR.fast_targets : SR.targets[level]);
/** What the person is told before writing: which desk, how many open minutes, and the latest moment of the first answer. */
export function suPromise(x: Pick<SuAsk, "topic" | "side" | "asks" | "service" | "level">, at: number, place?: BizCalendar | null): SuPromise {
  const desk = suDesk(x), minutes = suTargets(x.level, suFast(x.topic)).reply, own = suCal(desk), cal = place && own.id !== "always" ? place : own;
  return { desk, minutes, due: bizAdd(cal, at, minutes), open: bizMinutes(cal, at, at + 1) === 1 };
}
/** The value at a share of a sorted list (nearest rank, whole numbers only). */
export function suRank(sorted: readonly number[], pct: number): number { return sorted[Math.max(0, Math.ceil((sorted.length * pct) / 100) - 1)]!; }
/** Only the facts of the register, in its order; anything else is left out. */
export function suPack(facts: Readonly<Record<string, string | number | boolean>>): { field: string; value: string }[] {
  return SR.diagnostics.fields.filter((f) => facts[f] !== undefined).map((f) => ({ field: f, value: String(facts[f]) }));
}
export const suNever = (action: string): boolean => (SR.never as readonly string[]).includes(action);

export class LiveSupport {
  readonly cases: SuCase[] = [];
  readonly consents: SuConsent[] = [];
  readonly views: SuView[] = [];
  readonly incidents: SuIncident[] = [];
  private readonly waits: { desk: SuDeskId; ended: number; minutes: number }[] = [];
  private readonly offered = new Map<string, "offered" | "yes" | "no">();
  private n = 0;
  private readonly refs = new Set<string>();
  /** A random LOCASE- number from the id registry's format, never used twice. */
  private ref(): string {
    for (;;) { const p = Array.from(crypto.getRandomValues(new Uint32Array(11)), (x) => String(Math.floor((x / 4294967296) * 10))).join(""), r = format("CASE", p + luhnDigit(p)); if (!this.refs.has(r)) { this.refs.add(r); return r; } }
  }
  /** What a new version changed in the list of issues: checked before the version goes live, so no ticket meets a removed issue. */
  private book: Map<string, { topic: SuTopic; skill: string; right?: string; service?: string }> | null = null;
  private readonly fresh = new Set<string>();
  /** A new version of the list of issues. Refused when an issue has no team or no skill, or when a removed one is still used by an open ticket. */
  release(x: { add?: { id: string; topic: SuTopic; skill: string; right?: string; service?: string }[]; change?: { id: string; topic?: SuTopic; skill?: string; right?: string }[]; remove?: string[] }): SuRes & { bad?: string[] } {
    const next = new Map(this.book ?? SR.routing.issues.map((i) => [i.id as string, { topic: i.topic as SuTopic, skill: i.skill as string, ...("right" in i ? { right: i.right as string } : {}), ...("service" in i ? { service: i.service as string } : {}) }] as const));
    const bad: string[] = [], fresh: string[] = [];
    for (const i of x.add ?? []) { if (next.has(i.id)) bad.push(i.id); else { const { id, ...rest } = i; next.set(id, rest); fresh.push(id); } }
    for (const i of x.change ?? []) { const old = next.get(i.id); if (!old) bad.push(i.id); else { const { id, ...rest } = i; next.set(id, { ...old, ...rest }); fresh.push(id); } }
    for (const id of x.remove ?? []) if (!next.delete(id)) bad.push(id); else if (this.cases.some((c) => c.issue === id && c.resolved === null && c.step !== "joined")) bad.push(id);
    for (const [id, i] of next) if (!SU_DESKS.some((d) => d.topics.includes(i.topic)) || (i.skill === "" ? i.topic !== "technical" && i.topic !== "general" : !i.skill.trim())) bad.push(id);      // without a skill of its own, the service's team has it
    if (bad.length) return { ok: false, why: "issues", bad: [...new Set(bad)].sort() };
    this.book = next; for (const id of fresh) this.fresh.add(id); return { ok: true };
  }
  /** Is this issue in the list now? */
  known(issue: string): boolean { return this.book ? this.book.has(issue) : SR.routing.issues.some((i) => i.id === issue); }
  private needs(topic: SuTopic, service: string, issue?: string): { skill: string; right: string | null } {
    const i = issue ? this.book?.get(issue) : undefined; return i ? { skill: i.skill || srNeeds(topic, service).skill, right: i.right ?? null } : srNeeds(topic, service, issue);
  }
  /** places: the opening hours of a country, once a regional team works by them; without it the desk's own hours count. */
  constructor(readonly helpers: SuHelper[], private readonly places: (country: string) => BizCalendar | null = () => null) {}
  /** The opening hours that count for this ticket. */
  private cal(c: Pick<SuCase, "desk" | "country">): BizCalendar { const own = suCal(c.desk); return own.id === "always" ? own : this.places(c.country) ?? own; }
  private openNow(c: Pick<SuCase, "desk" | "country">, at: number): boolean { return bizMinutes(this.cal(c), at, at + 1) === 1; }
  /** Is someone at work for this ticket now, by its own hours? */
  openFor(id: string, at: number): boolean { const c = this.find(id); return !!c && this.openNow(c, at); }
  /** "This is the wrong team": the person says so in one tap, once. The team's lead looks at it, and it counts as a wrong turn. */
  wrongTeam(account: string, id: string, at: number): SuRes {
    const c = this.find(id); if (!c || c.account !== account) return { ok: false, why: "unknown" };
    if (c.fast || (c.step !== "waiting" && c.step !== "assigned" && c.step !== "waiting_for_person") || c.audit.some((a) => a.what === "wrong_said")) return { ok: false, why: "step" };
    this.log(c, account, "wrong_said", at); this.log(c, "system", "raised", at, this.leadOf(c)?.id ?? ""); c.raised = true; return { ok: true, id };
  }
  /** The ticket as the routing reads it. */
  private ticket(c: SuCase, turn?: SuTurn): SrTicket { const issue = turn ? turn.issue : c.issue, n = this.needs(turn?.topic ?? c.topic, turn?.service ?? c.service, issue); return { account: c.account, desk: turn ? this.turnDesk(c, turn) : c.desk, skill: n.skill, right: n.right, country: c.country, region: srRegion(c.country), lang: c.lang, hard: this.hard(c), about: c.about ?? [], ...(issue && this.fresh.has(issue) ? { fresh: issue } : {}) }; }
  private turnDesk(c: SuCase, t: SuTurn): SuDeskId { return suDesk({ topic: t.topic, side: c.side, asks: c.asks, service: t.service ?? c.service }); }
  /** Can this helper finish this ticket: the skill, the right, and not closed to them? */
  canSolve(who: string, id: string): boolean { const c = this.find(id), h = this.helper(who); return !!c && !!h && srCanSolve(this.ticket(c), h); }

  find(id: string): SuCase | undefined { return this.cases.find((c) => c.id === id); }
  private helper(id: string): SuHelper | undefined { return this.helpers.find((h) => h.id === id); }
  /** Who may work on a case: its desk's people; a restricted desk is closed to everyone else. */
  private atDesk(who: string, c: SuCase): boolean { return !this.closedTo(who, c) && (this.helper(who)?.desk === c.desk || c.helper === who || c.pass?.to === who); }
  /** Their own ticket, one of someone they know, or a complaint about them. */
  private closedTo(who: string, c: SuCase): boolean { return c.account === who || !!c.about?.includes(who) || !!this.helper(who)?.knows?.includes(c.account); }
  private log(c: SuCase, who: string, what: string, at: number, why = ""): void { c.audit.push({ who, what, at, why }); }

  /** The person writes. A fast topic goes straight to a person; anything else is met by LynkAssist first. */
  open(x: SuAsk): SuRes {
    if (x.text.trim() === "") return { ok: false, why: "empty" };
    if (!suWhole(x.at)) return { ok: false, why: "time" };
    if (!(SR.topics as readonly string[]).includes(x.topic)) return { ok: false, why: "topic" };
    if (!(SR.levels as readonly string[]).includes(x.level)) return { ok: false, why: "level" };
    if (x.issue && !this.known(x.issue)) return { ok: false, why: "issue" };
    const id = `case${++this.n}`, fast = suFast(x.topic);
    const c: SuCase = { ...x, text: x.text.trim(), id, ref: this.ref(), on: null, desk: suDesk(x), fast, step: "assistant", helper: null, messages: [{ from: "person", who: x.account, text: x.text.trim(), at: x.at, origin: id }],
      tried: [], asked: null, answered: null, pauses: [], resolved: null, written: false, promise: null, into: null, after: null, incident: null, raised: false, pass: null, lines: [], with: [], found: null, kept: false, linked: [], voice: null, task: null, experts: [], words: [], money: null, reminded: 0, plan: [], mates: [], review: null, audit: [] };
    this.cases.push(c); this.log(c, x.account, "opened", x.at);
    if (fast) this.person(id, x.at);
    return { ok: true, id };
  }
  /** LynkAssist's answer, with the article it came from kept as a step already tried. It never stops the reply clock. */
  assistSays(id: string, text: string, article: string, at: number): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (c.step !== "assistant") return { ok: false, why: "step" };
    if (this.moneyClaim(c, text)) return { ok: false, why: "money_not_confirmed" };
    c.messages.push({ from: "assist", who: "assist", text, at, origin: id }); if (article && !c.tried.includes(article)) c.tried.push(article);
    return { ok: true, id };
  }
  /** LynkAssist's answer was enough. */
  solvedByAssist(id: string, at: number): SuRes { const c = this.find(id); if (!c || c.step !== "assistant") return { ok: false, why: "step" }; c.step = "resolved"; c.resolved = at; this.log(c, c.account, "solved_by_assist", at); return { ok: true, id }; }
  /** Talk to a person: always possible. Closed now: a case with its promised time. */
  person(id: string, at: number): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (c.step !== "assistant") return { ok: false, why: "step" };
    c.step = "waiting"; c.asked = at; c.promise = bizAdd(this.cal(c), Math.max(at, c.ready ?? at), suTargets(c.level, c.fast).reply); c.written = !this.openNow(c, at);
    this.log(c, c.account, c.written ? "case_out_of_hours" : "asked_for_a_person", at);
    return { ok: true, id };
  }
  /** Sorts a request nobody has taken yet: its topic (never into or out of the fast lane), its desk and its level. The promise only
   *  ever becomes earlier. False: nothing changed. */
  sort(id: string, x: { topic?: SuTopic; level?: SuLevel }, at: number): boolean {
    const c = this.find(id); if (!c || c.fast || c.helper !== null || (c.step !== "assistant" && c.step !== "waiting")) return false;
    const topic = x.topic && !suFast(x.topic) ? x.topic : c.topic, level = x.level && SR.levels.indexOf(x.level) > SR.levels.indexOf(c.level) ? x.level : c.level;
    if (topic === c.topic && level === c.level) return false;
    c.topic = topic; c.level = level; c.desk = suDesk(c); if (!this.mayShare(c)) c.mates = [];
    if (c.asked !== null) c.promise = Math.min(c.promise!, bizAdd(this.cal(c), c.asked, suTargets(level, false).reply));
    this.log(c, "system", "sorted", at, `${topic} ${level}`); return true;
  }
  /** What goes with the person, so nothing is repeated. */
  handover(id: string): SuHandover | null { const c = this.find(id); return c ? { question: c.text, tried: [...c.tried], answers: c.messages.filter((m) => m.from === "assist").map((m) => m.text) } : null; }
  /** The line of a desk: urgent, a promise about to be missed, the level, how much it stops the person, who asked first. */
  line(desk: SuDeskId, at?: number): SuCase[] {
    const key = (c: SuCase, n: number): SrOrder => {
      const word = c.words.find((w) => w.kept === null), soon = at !== undefined && !!word && word.until - at <= SR.routing.word_risk_minutes;
      const k = at === undefined || c.answered !== null ? "" : this.clocksOf(c, at)!.reply.state, risk = soon || k === "at_risk" || k === "missed";
      return { fast: c.fast, risk, promise: soon ? Math.min(word!.until, c.answered === null ? c.promise! : word!.until) : c.promise ?? 0, level: c.level, stops: c.stops, asked: c.asked!, n };
    };
    return this.cases.map((c, n) => ({ c, n })).filter(({ c }) => c.desk === desk && c.step === "waiting").map(({ c, n }) => ({ c, k: key(c, n) })).sort((a, b) => srOrder(a.k, b.k)).map((x) => x.c);
  }
  /** Place in line and the honest range from the last hour's real waits; null when there were too few to say. */
  place(id: string, at: number): SuPlace | null {
    const c = this.find(id); if (!c || c.step !== "waiting" || c.written) return null;
    const live = this.line(c.desk, at).filter((x) => !x.written), W = SR.wait;
    const w = this.waits.filter((x) => x.desk === c.desk && x.ended > at - W.window_minutes && x.ended <= at).map((x) => x.minutes).sort((a, b) => a - b);
    const known = w.length >= W.min_waits;
    return { position: live.indexOf(c) + 1, low: known ? suRank(w, W.low_pct) : null, high: known ? suRank(w, W.high_pct) : null };
  }
  /** Message me instead: the same promise and the same place, without waiting on the page. */
  messageMe(id: string, at: number): SuRes { const c = this.find(id); if (!c || c.step !== "waiting") return { ok: false, why: "step" }; if (!c.written) { c.written = true; this.log(c, c.account, "message_me", at); } return { ok: true, id }; }

  // ---- a time the person chose instead of waiting (SUPPORT 14.5): the ticket is ready at that minute, and then goes to that helper first
  /** Not come yet: the ticket waits for its minute, not in the line. */
  later(id: string, at: number): boolean { const c = this.find(id); return !!c?.time && c.step === "waiting" && at < c.time.at; }
  private canTalk(c: SuCase): string[] { const t = this.ticket(c), can = this.helpers.filter((h) => h.desk === c.desk && !h.learner && !this.closedTo(h.id, c) && srCanSolve(t, h)), same = can.filter((h) => h.langs.some((x) => x.split("-")[0] === c.lang.split("-")[0])); return (same.length ? same : can).map((h) => h.id); }
  private talks(but: string): SrTalk[] { return this.cases.flatMap((c) => (c.time && c.step === "waiting" && c.id !== but ? [{ who: c.time.who, at: c.time.at }] : [])); }
  /** The free times of those who can solve it. Urgent matters are helped now and never put off. */
  freeTimes(id: string, at: number, busy: readonly SrBusy[] = []): number[] { const c = this.find(id); return !c || c.step !== "waiting" || c.fast || c.answered !== null ? [] : srFreeTimes(this.cal(c), at, this.canTalk(c), this.talks(id), busy); }
  chooseTime(id: string, start: number, at: number, busy: readonly SrBusy[] = []): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" }; if (c.step !== "waiting" || c.fast) return { ok: false, why: "step" }; if (!this.freeTimes(id, at, busy).includes(start)) return { ok: false, why: "time" };
    const talks = this.talks(id), n = (w: string): number => (this.helper(w)!.online ? 0 : 1e6) + talks.filter((x) => x.who === w).length, who = this.canTalk(c).filter((w) => srFreeAt(w, start, talks, busy)).reduce((a, b) => (n(b) < n(a) ? b : a));
    c.time = { who, at: start }; c.ready = start; c.written = true; c.raised = false; c.within = SR.routing.choose_time.minutes; c.promise = start + c.within; this.log(c, c.account, "time_chosen", at); return { ok: true, id };
  }
  /** Back in the line at the old place; the promise counts from now. */
  giveBackTime(id: string, at: number): SuRes {
    const c = this.find(id); if (!c || !this.later(id, at)) return { ok: false, why: "step" }; delete c.time; delete c.within; c.ready = at; c.written = !this.openNow(c, at); c.promise = bizAdd(this.cal(c), at, suTargets(c.level, c.fast).reply); this.log(c, c.account, "time_given_back", at); return { ok: true, id };
  }

  /** The most open conversations this helper takes: never above the register's limit. */
  private room(h: SuHelper): number { return Math.min(h.limit ?? SR.assignment.max_open, SR.assignment.max_open) - this.load(h.id); }
  /** A hard request: the fast lane, a higher level, or one that came back. */
  hard(c: SuCase): boolean { return c.fast || (SR.desk_team.hard.levels as readonly string[]).includes(c.level) || c.after !== null || c.audit.some((a) => a.what === "reopened"); }
  /** How many hard ones someone was given in the last days. */
  hardLately(who: string, at: number): number { return this.cases.filter((c) => this.hard(c) && c.audit.some((a) => a.what === "given" && a.why === who && a.at > at - SR.desk_team.hard.days * 1440 && a.at <= at)).length; }
  private load(h: string): number { return this.cases.filter((c) => c.helper === h && c.step === "assigned").length; }
  /** Gives waiting tickets to the people who can solve them; returns what was given; how each was found stays on the ticket (found). Closed hours give nothing. */
  assign(at: number): { case: string; helper: string }[] {
    const out: { case: string; helper: string }[] = [], A = SR.assignment, load = new Map<string, number>(), last = new Map<string, string>();
    for (const c of this.cases) {
      if (c.helper && c.step === "assigned") load.set(c.helper, (load.get(c.helper) ?? 0) + 1);
      if (c.helper && c.messages.some((m) => m.from === "helper" && m.at > at - A.same_helper_minutes)) last.set(c.account, c.helper);
    }
    const today = Math.floor(at / 1440), room = (h: SuHelper): number => Math.min(h.limit ?? A.max_open, A.max_open) - (load.get(h.id) ?? 0);
    for (const c of this.cases) {                                                      // a chosen time has come: its helper first, whatever else they have
      if (!c.time || c.step !== "waiting" || at < c.time.at) continue; const h = this.helper(c.time.who); delete c.time; if (!h || !h.online || h.lost !== undefined || this.closedTo(h.id, c)) continue;
      c.helper = h.id; c.step = "assigned"; c.on = null; h.last = at; load.set(h.id, (load.get(h.id) ?? 0) + 1); this.log(c, "system", "given", at, h.id); out.push({ case: c.id, helper: h.id });
    }
    for (const d of SU_DESKS) {
      const line = this.line(d.id, at); if (line.length === 0) continue;
      for (const c of line) {
        if (!this.openNow(c, at) || (c.ready !== undefined && at < c.ready)) continue;
        const free = (h: SuHelper): boolean => h.online && !h.away && h.lost === undefined && (h.rests === undefined || at >= h.rests) && room(h) > 0 && (c.fast || c.stops === "question" || h.ends === undefined || h.ends - at > SR.routing.shift_end_minutes);
        const t: SrTicket = { ...this.ticket(c), before: c.helper ?? last.get(c.account) };
        const as = (h: SuHelper): SrHelper => ({ id: h.id, desk: h.desk, langs: h.langs, load: load.get(h.id) ?? 0, last: h.last, ...(t.hard ? { hard: this.hardLately(h.id, at) } : {}), ...(h.country ? { country: h.country, region: srRegion(h.country) } : {}), ...(h.skills ? { skills: h.skills } : {}), ...(h.rights ? { rights: h.rights } : {}), ...(h.knows ? { knows: h.knows } : {}), ...(h.refreshed ? { refreshed: h.refreshed } : {}), ...(this.fair(h, today) ? { wins_bp: this.winsBp(h.id, t.skill) } : {}) });
        let got = srChoose(t, this.helpers.filter((h) => h.desk === d.id && free(h)).map(as));
        if (!got.helper) {                                                            // a quieter desk helps only when a promise is at risk, and only with the skill
          const other = (SR.desk_team.overflow as Readonly<Record<string, readonly string[]>>)[d.id] ?? [], k = c.fast ? "" : this.clocksOf(c, at)!.reply.state;
          if (k === "at_risk" || k === "missed") got = srChoose(t, this.helpers.filter((h) => other.includes(h.desk) && !h.learner && free(h) && !this.line(h.desk).length).map(as));
          if (!got.helper) continue;
        }
        const h = this.helper(got.helper)!; c.helper = h.id; c.step = "assigned"; c.on = null; c.found = got.step; h.last = at; this.gave.set(`${today}|${h.id}`, (this.gave.get(`${today}|${h.id}`) ?? 0) + 1); load.set(h.id, (load.get(h.id) ?? 0) + 1);
        if (c.answered === null && !c.written) this.waits.push({ desk: c.desk, ended: at, minutes: at - c.asked! });
        this.log(c, "system", "given", at, h.id); out.push({ case: c.id, helper: h.id });
      }
    }
    return out;
  }
  // Who solves this kind of issue best is preferred among those equally free (SUPPORT 15.21): only from enough solved tickets, only until
  // they had their fair share of the day, and never shown to the person or used to judge anyone.
  private readonly gave = new Map<string, number>();
  private readonly wins = new Map<string, { n: number; first: number }>();
  private readonly won = new Map<string, { k: string; first: boolean }>();
  /** It came back: it was not solved the first time after all. */
  private unwon(id: string): void { const x = this.won.get(id), w = x && this.wins.get(x.k); if (x && w) { w.n--; if (x.first) w.first--; this.won.delete(id); } }
  /** How often this helper solved this skill's tickets alone, in shares of ten thousand; 0 until there are enough to say. */
  winsBp(who: string, skill: string): number { const w = this.wins.get(`${who}|${skill}`); return w && w.n >= SR.routing.best.min_solved ? Math.floor((w.first * 10_000) / w.n) : 0; }
  private fair(h: SuHelper, day: number): boolean {
    const team = this.helpers.filter((x) => x.desk === h.desk && x.online), all = team.reduce((n, x) => n + (this.gave.get(`${day}|${x.id}`) ?? 0), 0);
    return (this.gave.get(`${day}|${h.id}`) ?? 0) * team.length * 10_000 <= (all + team.length) * SR.routing.best.share_bp;
  }
  /** The helper has the ticket open and has read it: from now the person sees them as online. */
  opened(who: string, id: string, at: number): boolean { const c = this.find(id); if (!c || c.helper !== who || c.step !== "assigned" || c.on !== null) return false; c.on = at; return true; }
  /** A connection is gone: the helper keeps their tickets for the register's grace, so a short break moves nothing. */
  dropped(who: string, at: number): void { const h = this.helper(who); if (h && h.online && h.lost === undefined) h.lost = at; }
  /** Back in time: nothing moved. False when the grace was over and lostNow already gave the tickets back. */
  back(who: string): boolean { const h = this.helper(who); if (!h || h.lost === undefined) return false; delete h.lost; return h.online; }
  /** Those who did not come back in time leave the line; their tickets go to the front of it at their old place. */
  lostNow(at: number): string[] { return this.helpers.filter((h) => h.lost !== undefined && at - h.lost > SR.routing.grace_minutes).flatMap((h) => { delete h.lost; return this.offline(h.id, at); }); }
  /** A helper leaves: their open conversations go back in line at their old place. */
  offline(who: string, at: number): string[] {
    const h = this.helper(who); if (!h) return []; h.online = false; delete h.away;
    const back = this.cases.filter((c) => c.helper === who && c.step === "assigned");
    for (const c of this.cases) if (c.pass?.to === who) this.passBack(c, at, "offline");
    for (const c of back) { c.step = "waiting"; c.helper = null; c.on = null; c.pass = null; this.log(c, "system", "back_in_line", at, who); }
    return back.map((c) => c.id);
  }
  /** The helper answers. wait: LynkOmni now waits for the person, so the resolve clock pauses. */
  say(who: string, id: string, text: string, at: number, wait = false): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if ((c.helper !== who && !c.with.includes(who)) || (c.step !== "assigned" && c.step !== "waiting_for_person")) return { ok: false, why: "not_yours" };
    if (text.trim() === "") return { ok: false, why: "empty" };
    if (this.helper(who)?.learner && c.with.length === 0) return { ok: false, why: "learner" };
    if (this.moneyClaim(c, text)) return { ok: false, why: "money_not_confirmed" };
    const word = c.words.find((w) => w.kept === null); if (word) word.kept = at;
    if (c.voice) { const v = this.find(c.voice); if (v) v.messages.push({ from: "note", who, text: text.trim(), at, origin: id }); }      // one helper speaks to the person
    c.messages.push({ from: "helper", who, text: text.trim(), at, origin: id }); if (c.answered === null) c.answered = at;
    if (c.helper === who && c.on === null) c.on = at;
    if (wait && c.step === "assigned") { c.step = "waiting_for_person"; c.pauses.push({ from: at, to: null }); }
    return { ok: true, id };
  }
  /** A file from the person, someone on the ticket, or its helper. The same file twice is one. A helper's file is an answer only once the person can see it. */
  attach(who: string, id: string, file: { id: string; name: string; size: number }, at: number): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" }; if (c.messages.some((m) => m.file?.id === file.id)) return { ok: true, id: c.id }; if (!file.name.trim() || !(file.size > 0)) return { ok: false, why: "empty" };
    const helper = c.helper === who || c.with.includes(who), f: SuFile = { id: file.id, name: file.name.trim().slice(0, 120), size: file.size, state: "checking" };
    if (helper) { if (!["assigned", "waiting_for_person"].includes(c.step)) return { ok: false, why: "not_yours" }; if (this.helper(who)?.learner && c.with.length === 0) return { ok: false, why: "learner" }; c.messages.push({ from: "helper", who, text: "", at, origin: id, file: f }); return { ok: true, id }; }
    const r = this.write(id, f.name, at, who); if (!r.ok) return r; const now = this.find(r.id!)!, m = now.messages.filter((x) => x.from === "person").at(-1)!; m.text = ""; m.file = f; if (now.text === "") now.text = f.name; return r;
  }
  /** What the check, or a lead who did not send it, said about a file. */
  fileChecked(id: string, file: string, state: Exclude<SuFile["state"], "checking">, at: number, by = ""): SuRes {
    const c = this.find(id), m = c?.messages.find((x) => x.file?.id === file); if (!c || !m) return { ok: false, why: "unknown" };
    if (by && (m.file!.state !== "held" || m.who === by || !this.helper(by)?.lead)) return { ok: false, why: "not_yours" };
    m.file!.state = state; if (m.from === "helper" && c.answered === null && (state === "safe" || state === "warned")) { c.answered = at; if (c.on === null) c.on = at; } return { ok: true, id };
  }
  /** How the help was, from the person alone and only if they like: one tap, changed as long as the ticket can be opened again. Never after the fast lane. */
  rate(account: string, id: string, stars: number, at: number): SuRes {
    const c = this.find(id); if (!c || c.account !== account) return { ok: false, why: "not_yours" }; if (c.step !== "resolved" || c.fast || at > c.resolved! + SR.reopen.minutes) return { ok: false, why: "closed" };
    if (!(SR.automations.rating.stars as readonly number[]).includes(stars)) return { ok: false, why: "stars" }; c.stars = stars; return { ok: true, id };
  }
  /** A few words with the rating, only if the person likes; no words take them away. */
  rateSay(account: string, id: string, text: string, at: number): SuRes {
    const c = this.find(id); if (!c || c.account !== account) return { ok: false, why: "not_yours" }; if (c.stars === undefined || c.step !== "resolved" || at > c.resolved! + SR.reopen.minutes) return { ok: false, why: "closed" };
    const x = [...text.trim()].slice(0, SR.desk_team.by_hand.words_max).join(""); if (x) c.said = x; else delete c.said; return { ok: true, id };
  }
  /** The words of ratings for a lead: never whose they are, the newest first. */
  ratedWords(lead: string): { stars: number; text: string }[] { const h = this.helper(lead); return h?.lead ? this.cases.filter((c) => c.said && c.stars !== undefined && c.desk === h.desk).sort((a, b) => b.resolved! - a.resolved!).slice(0, 20).map((c) => ({ stars: c.stars!, text: c.said! })) : []; }
  /** Nothing but thanks, in the ticket's language or in English. A question mark always counts as something else. */
  onlyThanks(text: string, lang: string): boolean {
    if (/[?\u061f\uff1f]/.test(text)) return false; const plain = (s: string): string => ` ${s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `, W = SR.automations.thanks.words as Readonly<Record<string, readonly string[]>>;
    let x = plain(text), hit = false; for (const w of [...(W[lang] ?? W[lang.split("-")[0]!] ?? []), ...W["en"]!].map(plain).sort((a, b) => b.length - a.length)) while (x.includes(w)) { x = x.replace(w, "  "); hit = true; } return hit && !x.trim();
  }
  /** Tickets that came and that were solved, day by day, for a lead: numbers only. */
  days(lead: string, n: number, at: number): { day: number; came: number; solved: number }[] {
    const h = this.helper(lead); if (!h?.lead) return []; const today = Math.floor(at / 1440), mine = this.cases.filter((c) => c.desk === h.desk && c.asked !== null && c.step !== "joined");
    return Array.from({ length: n }, (_, i) => today - n + 1 + i).map((day) => ({ day, came: mine.filter((c) => Math.floor(c.asked! / 1440) === day).length, solved: mine.filter((c) => c.resolved !== null && Math.floor(c.resolved / 1440) === day).length }));
  }
  // ---- by hand at the desk (SUPPORT, 2026-12-30) ----
  readonly answers: SuReady[] = [];
  readonly labels: { desk: SuDeskId; name: string }[] = [];
  private made = 0;
  /** A ready answer: the team's from a lead, or one's own. Checked like an answer when it is sent. */
  addReady(who: string, title: string, text: string, team: boolean): SuRes {
    const h = this.helper(who), B = SR.desk_team.by_hand; if (!h || (team && !h.lead)) return { ok: false, why: "lead" }; if (!title.trim()) return { ok: false, why: "title" }; if (!text.trim() || text.length > B.ready_text) return { ok: false, why: "text" };
    const own = team ? "" : who, all = this.answers.filter((r) => r.own === own && r.desk === h.desk); if (all.length >= (team ? B.ready_max : B.ready_own_max)) return { ok: false, why: "full" };
    const name = [...title.trim()].slice(0, B.name_max).join(""), same = all.find((r) => r.title === name); if (same) { same.text = text.trim(); return { ok: true, id: same.id }; }
    const id = `r${++this.made}`; this.answers.push({ id, own, desk: h.desk, title: name, text: text.trim() }); return { ok: true, id };
  }
  dropReady(who: string, id: string): boolean { const h = this.helper(who), i = this.answers.findIndex((r) => r.id === id && r.desk === h?.desk && (r.own === who || (r.own === "" && !!h?.lead))); if (i < 0) return false; this.answers.splice(i, 1); return true; }
  readyOf(who: string): SuReady[] { const h = this.helper(who); return h ? this.answers.filter((r) => r.desk === h.desk && (r.own === "" || r.own === who)) : []; }
  /** Put aside until a moment, or taken back (0). The promised time still counts, and the person's next message brings it back. */
  setAside(who: string, id: string, until: number, at: number): SuRes {
    const c = this.find(id); if (!c || c.helper !== who || (c.step !== "assigned" && c.step !== "waiting_for_person")) return { ok: false, why: "not_yours" }; if (until === 0) { delete c.aside; return { ok: true, id }; }
    if (c.answered === null) return { ok: false, why: "no_answer" }; if (c.fast) return { ok: false, why: "fast" }; if (!suWhole(until) || until <= at || until - at > SR.desk_team.by_hand.aside_days * 1440) return { ok: false, why: "time" };
    c.aside = { who, until }; return { ok: true, id };
  }
  /** Aside now, for the helper who has it. */
  isAside(c: SuCase, at: number): boolean { return !!c.aside && c.aside.who === c.helper && at < c.aside.until; }
  addLabel(who: string, name: string): SuRes {
    const h = this.helper(who), B = SR.desk_team.by_hand, x = [...name.trim()].slice(0, B.name_max).join(""); if (!h?.lead) return { ok: false, why: "lead" }; if (!x) return { ok: false, why: "title" };
    const all = this.labelsOf(who); if (all.some((l) => l.toLowerCase() === x.toLowerCase())) return { ok: true }; if (all.length >= B.labels_max) return { ok: false, why: "full" }; this.labels.push({ desk: h.desk, name: x }); return { ok: true };
  }
  /** Taken from the list and from every ticket of the desk. */
  dropLabel(who: string, name: string): boolean { const h = this.helper(who), i = this.labels.findIndex((l) => l.name === name && l.desk === h?.desk); if (!h?.lead || i < 0) return false; this.labels.splice(i, 1); for (const c of this.cases) if (c.desk === h.desk && c.labels) c.labels = c.labels.filter((x) => x !== name); return true; }
  labelsOf(who: string): string[] { const d = this.helper(who)?.desk; return this.labels.filter((l) => l.desk === d).map((l) => l.name); }
  label(who: string, id: string, name: string): SuRes {
    const c = this.forHelper(who, id); if (!c || !this.labelsOf(who).includes(name)) return { ok: false, why: "unknown" }; const now = c.labels ?? [];
    if (now.includes(name)) c.labels = now.filter((x) => x !== name); else if (now.length >= SR.desk_team.by_hand.labels_each) return { ok: false, why: "full" }; else c.labels = [...now, name]; return { ok: true, id };
  }
  /** Following a ticket this helper may open anyway; never one that is closed to them. */
  follow(who: string, id: string): boolean { const c = this.forHelper(who, id); if (!c) return false; const f = (c.follows ??= {}); if (f[who] === undefined) f[who] = c.messages.length; else delete f[who]; return true; }
  followed(who: string): { c: SuCase; news: boolean }[] { return this.cases.filter((c) => c.follows?.[who] !== undefined && c.step !== "closed" && c.step !== "joined" && this.atDesk(who, c)).map((c) => ({ c, news: c.messages.length > c.follows![who]! })); }
  sawIt(who: string, id: string): void { const c = this.find(id); if (c?.follows?.[who] !== undefined) c.follows[who] = c.messages.length; }
  /** Solved tickets of the same desk about the same thing, with the answer that solved them: the same problem first, then the most words in common. */
  alike(who: string, id: string): { ref: string; text: string; answer: string }[] {
    const c = this.forHelper(who, id); if (!c || c.fast) return []; const words = (x: string): Set<string> => new Set(x.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => [...w].length > 3)), mine = words(c.text);
    return this.cases.flatMap((x) => { const last = x.messages.filter((m) => m.from === "helper" && !m.file).at(-1); if (x.id === c.id || x.desk !== c.desk || x.resolved === null || x.fast || !last || !this.atDesk(who, x)) return [];
      const n = (c.issue && x.issue === c.issue ? 100 : 0) + [...words(x.text)].filter((w) => mine.has(w)).length; return n < 2 ? [] : [{ n, at: x.resolved, r: { ref: x.ref, text: x.text, answer: last.text } }]; }).sort((a, b) => b.n - a.n || b.at - a.at).slice(0, 3).map((x) => x.r);
  }
  /** All ratings together, the average times 100; nothing below 5 answers, and never by helper. */
  rated(): { n: number; average100: number } | null { const v = this.cases.flatMap((c) => (c.stars === undefined ? [] : [c.stars])); return v.length < SR.automations.rating.hide_below ? null : { n: v.length, average100: Math.floor((v.reduce((s, x) => s + x, 0) * 200 + v.length) / (2 * v.length)) }; }
  /** Solved by the person themself: the helper does not have to press it. */
  thanks(account: string, id: string, at: number): SuRes { const c = this.find(id); if (!c || c.account !== account) return { ok: false, why: "not_yours" }; if (c.step !== "assigned" && c.step !== "waiting_for_person") return { ok: false, why: "closed" }; return this.resolve(c.helper!, id, at); }
  /** A note for the desk only: never shown to the person, never counted as an answer. */
  note(who: string, id: string, text: string, at: number): SuRes { const c = this.find(id); if (!c) return { ok: false, why: "unknown" }; if (!this.atDesk(who, c)) return { ok: false, why: "desk" }; c.messages.push({ from: "note", who, text, at, origin: id }); return { ok: true, id }; }
  private resume(c: SuCase, at: number): void { const p = c.pauses[c.pauses.length - 1]; if (p && p.to === null) p.to = at; }
  /** The person writes again: resumes, reopens within the window with the same helper when free, or opens a new linked case after it. */
  write(id: string, text: string, at: number, by = ""): SuRes {
    let c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    const mate = by !== "" && by !== c.account; if (mate && !this.isMate(c, by)) return { ok: false, why: "not_yours" };
    if (text.trim() === "") return { ok: false, why: "empty" };
    while (c.step === "joined") c = this.find(c.into!)!;
    if (c.step === "closed" || (c.step === "resolved" && at > c.resolved! + SR.reopen.minutes)) {
      if (mate) return { ok: false, why: "closed" };                                              // only the person opens a new one
      const { account, topic, side, asks, service, level, lang, country } = c, r = this.open({ account, topic, side, asks, service, level, lang, country, text, at });
      if (r.ok) { const next = this.find(r.id!)!; next.after = c.id; if (next.step === "assistant") this.person(next.id, at); }
      return r;
    }
    const only = c.step === "resolved" && c.asked !== null && this.onlyThanks(text, c.lang);
    delete c.aside; c.messages.push({ from: "person", who: mate ? by : c.account, text: text.trim(), at, origin: c.id });
    if (c.step === "waiting_for_person") { this.resume(c, at); if (c.helper && this.helper(c.helper)?.online) c.step = "assigned"; else { c.step = "waiting"; c.written = true; } }
    else if (only) this.log(c, c.account, "thanked", at);
    else if (c.step === "resolved") {
      this.unwon(c.id); this.log(c, c.account, "reopened", at); c.pauses.push({ from: c.resolved!, to: at }); c.resolved = null; c.lines.push({ kind: "reopened", who: c.account, to: "", desk: c.desk, at });
      if (c.asked === null) { c.step = "assistant"; this.person(c.id, at); }        // LynkAssist's answer was not enough after all
      else { const h = c.helper ? this.helper(c.helper) : undefined; if (h?.online) c.step = "assigned"; else { c.step = "waiting"; c.written = true; } }
    }
    return { ok: true, id: c.id };
  }
  resolve(who: string, id: string, at: number): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (c.helper !== who || (c.step !== "assigned" && c.step !== "waiting_for_person")) return { ok: false, why: "not_yours" };
    if (c.answered === null) return { ok: false, why: "no_answer" };
    if (this.cases.some((x) => x.voice === id && x.resolved === null && x.step !== "joined")) return { ok: false, why: "linked_open" };
    this.finish(c, who, at); return { ok: true, id };
  }
  private finish(c: SuCase, who: string, at: number): void { this.resume(c, at); c.step = "resolved"; c.resolved = at; c.pass = null; c.with = []; c.experts = []; if (c.helper === who) { const k = `${who}|${this.ticket(c).skill}`, w = this.wins.get(k) ?? { n: 0, first: 0 }, first = !c.kept && this.passes(c) === 0 && !c.audit.some((a) => a.what === "back_in_line" || a.what === "reopened"); w.n++; if (first) w.first++; this.wins.set(k, w); this.won.set(c.id, { k, first }); }
    c.lines.push({ kind: "solved", who, to: "", desk: c.desk, at }); this.log(c, who, "resolved", at); this.endConsents(c.id, at); }
  /** Closes what was resolved longer ago than the reopening window. */
  closeOld(at: number): string[] { const old = this.cases.filter((c) => c.step === "resolved" && at > c.resolved! + SR.reopen.minutes); for (const c of old) { c.step = "closed"; this.log(c, "system", "closed", at); } return old.map((c) => c.id); }

  /** The reply and resolve clocks in the minutes the desk is open. Null while only LynkAssist is answering. */
  clocks(id: string, at: number): { reply: SuClock; resolve: SuClock } | null {
    const c = this.find(id); return c ? this.clocksOf(c, at) : null;
  }
  private clocksOf(c: SuCase, at: number): { reply: SuClock; resolve: SuClock } | null {
    if (c.asked === null || c.step === "joined") return null;
    const cal = this.cal(c), set = suTargets(c.level, c.fast), T = c.within === undefined ? set : { ...set, reply: c.within }, from = Math.max(c.asked, c.ready ?? c.asked), risk = (e: number, t: number): boolean => e * 10_000 >= t * SR.clocks.at_risk_bp;
    const rEnd = c.answered ?? c.resolved, r = bizMinutes(cal, from, Math.max(from, rEnd ?? at)), due = bizAdd(cal, from, T.reply);
    const reply: SuClock = { target: T.reply, elapsed: r, due: rEnd === null ? Math.min(due, c.promise ?? due) : null, state: rEnd !== null ? (r <= T.reply ? "met" : "missed") : r > T.reply ? "missed" : risk(r, T.reply) ? "at_risk" : "running" };
    const end = c.resolved ?? at; let v = bizMinutes(cal, from, Math.max(from, end)); for (const p of c.pauses) if (p.from < end && (p.to ?? end) > from) v -= bizMinutes(cal, Math.max(p.from, from), Math.min(p.to ?? end, end));
    const paused = c.step === "waiting_for_person";
    const resolve: SuClock = { target: T.resolve, elapsed: v, due: c.resolved !== null || paused || v > T.resolve ? null : bizAdd(cal, at, T.resolve - v), state: v > T.resolve ? "missed" : c.resolved !== null ? "met" : paused ? "paused" : risk(v, T.resolve) ? "at_risk" : "running" };
    return { reply, resolve };
  }
  /** Cases whose reply is at risk or missed, each raised once to the desk's lead before the promise is broken. */
  raise(at: number): { case: string; lead: string | null }[] {
    const out: { case: string; lead: string | null }[] = [];
    for (const c of this.cases) {
      if (c.raised || c.answered !== null || (c.step !== "waiting" && c.step !== "assigned")) continue;
      const k = this.clocks(c.id, at)!.reply; if (k.state !== "at_risk" && k.state !== "missed") continue;
      c.raised = true; const lead = this.leadOf(c)?.id ?? null; this.log(c, "system", "raised", at, lead ?? ""); out.push({ case: c.id, lead });
    }
    return out;
  }

  // ---- passing on, shifts and the lead's board (build section 12; support.v1.json desk_team) ------------------------------------
  private lead(who: string, c: SuCase): boolean { const h = this.helper(who); return !!h?.lead && h.desk === c.desk && !this.closedTo(who, c); }
  private leadOf(c: SuCase, not = ""): SuHelper | undefined { const l = this.helpers.filter((h) => h.lead && h.desk === c.desk && h.id !== not && !this.closedTo(h.id, c)); return l.find((h) => h.online) ?? l[0]; }
  /** How often it was passed on; the end of a shift does not count. */
  passes(c: SuCase): number { return c.audit.filter((a) => a.what === "passed" && a.why.split("|")[1] !== "shift_end").length; }
  /** Who could take this conversation now: colleagues who are on with room, and the desks it may go to. */
  passTo(id: string): { helpers: string[]; desks: SuDeskId[] } {
    const c = this.find(id); if (!c) return { helpers: [], desks: [] };
    return { helpers: this.helpers.filter((h) => h.desk === c.desk && h.id !== c.helper && h.online && !h.away && h.lost === undefined && this.room(h) > 0 && srCanSolve(this.ticket(c), h)).map((h) => h.id), desks: SU_DESKS.filter((d) => d.id !== c.desk && (c.topic === "complaint" ? false : c.fast ? d.restricted && d.id !== "complaints" : true)).map((d) => d.id) };
  }
  /** Offers the ticket to a colleague or a team, always with a reason and a note. Nothing moves until it is accepted. A team is named by
   *  its problem (turn), so the system says where it belongs. One pass only: after it the team's lead takes the ticket (toLead). */
  pass(who: string, id: string, to: { helper?: string; desk?: SuDeskId; turn?: SuTurn }, reason: string, note: string, at: number): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (c.helper !== who || (c.step !== "assigned" && c.step !== "waiting_for_person")) return { ok: false, why: "not_yours" };
    if (c.pass) return { ok: false, why: "passing" };
    if (c.kept || this.passes(c) >= SR.routing.passes) return { ok: false, why: "lead" };
    if (to.turn) { const n = this.needs(to.turn.topic, to.turn.service ?? c.service, to.turn.issue), now = this.ticket(c); to = { ...to, desk: this.turnDesk(c, to.turn) }; if (to.desk === c.desk && n.skill === now.skill) return { ok: false, why: "same" }; }
    const can = this.passTo(id); if (to.turn && to.desk === c.desk ? false : to.helper ? !can.helpers.includes(to.helper) : !to.desk || !can.desks.includes(to.desk)) return { ok: false, why: "to" };
    if (!(SR.desk_team.pass_reasons as readonly string[]).includes(reason)) return { ok: false, why: "reason" };
    if (note.trim() === "") return { ok: false, why: "note" };
    c.pass = { from: who, to: to.helper ?? null, desk: to.helper ? c.desk : to.desk!, reason: reason as SuPassReason, note: note.trim(), at, until: at + SR.desk_team.accept_minutes, ...(to.turn ? { turn: to.turn } : {}) };
    this.log(c, who, "pass_asked", at, to.helper ?? to.desk!); return { ok: true, id };
  }
  /** A second pass is never made: the lead of the team takes the ticket and keeps it to the end. */
  toLead(who: string, id: string, note: string, at: number): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (c.helper !== who || (c.step !== "assigned" && c.step !== "waiting_for_person")) return { ok: false, why: "not_yours" };
    if (note.trim() === "") return { ok: false, why: "note" };
    const l = this.leadOf(c, who); if (!l) return { ok: false, why: "no_lead" };
    if (c.pass) this.passBack(c, at, "lead"); c.messages.push({ from: "note", who, text: note.trim(), at, origin: id }); this.endConsents(id, at);
    c.helper = l.id; c.on = null; c.kept = true; c.with = []; l.last = at; c.lines.push({ kind: "passed", who, to: l.id, desk: c.desk, at }); this.log(c, who, "lead_keeps", at, l.id); return { ok: true, id: l.id };
  }
  private passBack(c: SuCase, at: number, why: string): void { const p = c.pass!; c.pass = null; this.log(c, p.from, "pass_back", at, why); }
  /** What is offered to this helper now, oldest first: to them by name, or to their team. */
  offeredTo(who: string, at: number): SuCase[] { const h = this.helper(who); return !h ? [] : this.cases.filter((c) => c.pass && at < c.pass.until && c.pass.from !== who && !this.closedTo(who, c) && (c.pass.to === who || (c.pass.to === null && c.pass.desk === h.desk && (!c.pass.turn || srCanSolve(this.ticket(c, c.pass.turn), h))))).sort((a, b) => a.pass!.at - b.pass!.at); }
  /** The receiver accepts: only now is it theirs. The note stays for the team and both sides see the line. */
  accept(who: string, id: string, at: number): SuRes {
    const c = this.find(id), h = this.helper(who); if (!c || !h || !this.offeredTo(who, at).includes(c)) return { ok: false, why: "unknown" };
    if (!h.online || this.room(h) <= 0) return { ok: false, why: "full" };
    const p = c.pass!; c.messages.push({ from: "note", who: p.from, text: p.note, at, origin: id }); this.endConsents(id, at);
    if (p.turn) { this.log(c, p.from, "wrong_route", at, [c.topic, c.service, c.issue ?? "", p.turn.topic, p.turn.service ?? c.service, p.turn.issue ?? ""].join("|")); c.topic = p.turn.topic; c.service = p.turn.service ?? c.service; c.issue = p.turn.issue; }
    c.helper = who; c.desk = p.desk; c.pass = null; h.last = at; c.with = [];
    c.lines.push({ kind: "passed", who: p.from, to: who, desk: p.desk, at }); this.log(c, p.from, "passed", at, `${who}|${p.reason}|${p.note}`); return { ok: true, id };
  }
  /** The receiver says no, or the one who offered it takes it back. */
  decline(who: string, id: string, at: number): SuRes { const c = this.find(id); if (!c?.pass || (c.pass.from !== who && !this.offeredTo(who, at).includes(c))) return { ok: false, why: "unknown" }; this.passBack(c, at, c.pass.from === who ? "taken_back" : "declined"); return { ok: true, id }; }
  /** Offers nobody accepted in time come back to the one who still has the conversation. */
  passLate(at: number): string[] { const late = this.cases.filter((c) => c.pass && at >= c.pass.until); for (const c of late) this.passBack(c, at, "no_answer"); return late.map((c) => c.id); }
  /** The end of a shift: every open conversation needs its note first. Each goes to the least busy colleague of the desk who is on, best
   *  one who speaks the language; with nobody free it waits in line at its old place and nothing is claimed. */
  endShift(who: string, notes: Readonly<Record<string, string>>, at: number): SuRes & { needs?: string[]; given?: { case: string; to: string | null }[] } {
    const h = this.helper(who); if (!h) return { ok: false, why: "unknown" };
    const mine = this.cases.filter((c) => c.helper === who && (c.step === "assigned" || c.step === "waiting_for_person")), needs = mine.filter((c) => !notes[c.id]?.trim()).map((c) => c.id);
    if (needs.length) return { ok: false, why: "note", needs };
    h.online = false; const given: { case: string; to: string | null }[] = [];
    for (const c of this.cases) if (c.pass?.to === who) this.passBack(c, at, "offline");
    for (const c of mine) {
      const free = this.helpers.filter((x) => x.desk === c.desk && x.online && x.lost === undefined && this.room(x) > 0 && srCanSolve(this.ticket(c), x)), speak = free.filter((x) => x.langs.includes(c.lang));
      const next = [...(speak.length ? speak : free)].sort((a, b) => this.load(a.id) - this.load(b.id) || a.last - b.last || a.id.localeCompare(b.id))[0];
      c.pass = null; c.messages.push({ from: "note", who, text: notes[c.id]!.trim(), at, origin: c.id }); this.endConsents(c.id, at);
      if (next) { c.helper = next.id; next.last = at; c.with = []; c.lines.push({ kind: "shift_end", who, to: next.id, desk: c.desk, at }); this.log(c, who, "passed", at, `${next.id}|shift_end|${notes[c.id]!.trim()}`); }
      else if (c.step === "assigned") { c.helper = null; c.step = "waiting"; this.log(c, "system", "back_in_line", at, who); }
      given.push({ case: c.id, to: next?.id ?? null });
    }
    return { ok: true, given };
  }
  /** A lead joins a conversation of their desk: both sides see it at once, and the lead stays until it ends. */
  joinIn(who: string, id: string, at: number): SuRes {
    const c = this.find(id); if (!c || !this.lead(who, c)) return { ok: false, why: "desk" };
    if (c.helper === who || c.with.includes(who) || (c.step !== "assigned" && c.step !== "waiting_for_person")) return { ok: false, why: "step" };
    c.with.push(who); c.lines.push({ kind: "supervisor_joined", who, to: "", desk: c.desk, at }); this.log(c, who, "lead_joined", at); return { ok: true, id };
  }
  /** A lead leaves while the helper stays: both sides see it. A learner's lead stays. */
  leaveOut(who: string, id: string, at: number): SuRes {
    const c = this.find(id); if (!c || !c.with.includes(who)) return { ok: false, why: "step" };
    if (c.helper && this.helper(c.helper)?.learner) return { ok: false, why: "learner" };
    c.with = c.with.filter((x) => x !== who); c.lines.push({ kind: "supervisor_left", who, to: c.helper ?? "", desk: c.desk, at }); this.log(c, who, "lead_left", at); return { ok: true, id };
  }
  /** A lead sets how many conversations someone of their desk takes at once, and whether they are in training. */
  setHelper(who: string, helper: string, x: { limit?: number; learner?: boolean }): SuRes {
    const l = this.helper(who), h = this.helper(helper); if (!l?.lead || !h || h.desk !== l.desk) return { ok: false, why: "desk" };
    if (x.limit !== undefined && (!Number.isInteger(x.limit) || x.limit < 1 || x.limit > SR.assignment.max_open)) return { ok: false, why: "limit" };
    if (x.learner && h.lead) return { ok: false, why: "lead" };
    if (x.limit !== undefined) h.limit = x.limit; if (x.learner !== undefined) h.learner = x.learner; return { ok: true };
  }
  /** Requests that wait with nobody on them for longer than the register allows, counted in the minutes the desk is open. */
  noOwner(at: number): string[] { const A = SR.desk_team.no_owner_minutes; return this.cases.filter((c) => c.step === "waiting" && !c.helper && bizMinutes(this.cal(c), c.asked!, at) >= (c.fast ? A.fast : A.other)).map((c) => c.id); }
  /** The lead's board: their own desk only. */
  board(who: string, at: number): SuBoard | null {
    const l = this.helper(who); if (!l?.lead) return null;
    const mine = this.cases.filter((c) => c.desk === l.desk && !this.closedTo(who, c)), wait = this.line(l.desk, at).filter((c) => !this.closedTo(who, c)), alone = this.noOwner(at), late = (s: SuClock["state"]): string[] => mine.filter((c) => c.answered === null && (c.step === "waiting" || c.step === "assigned") && this.clocks(c.id, at)!.reply.state === s).map((c) => c.id);
    const ours = (x: string): boolean => this.helper(x)?.desk === l.desk;
    // what was passed from or to this desk; the note only while the conversation is still here
    const moves = this.cases.flatMap((c) => c.audit.filter((a) => a.what === "passed" && (ours(a.who) || ours(a.why.split("|")[0]!))).map((a) => { const [to = "", reason = "", ...n] = a.why.split("|"); return { case: c.id, at: a.at, from: a.who, to, reason, note: c.desk === l.desk ? n.join("|") : "" }; })).sort((a, b) => b.at - a.at);
    return { waiting: wait.length, longest: wait.reduce((m, c) => Math.max(m, bizMinutes(this.cal(c), c.asked!, at)), 0), atRisk: late("at_risk"), missed: late("missed"), noOwner: alone.filter((id) => mine.some((c) => c.id === id)), passing: mine.filter((c) => c.pass).map((c) => c.id),
      helpers: this.helpers.filter((h) => h.desk === l.desk).map((h) => ({ id: h.id, online: h.online, open: this.load(h.id), limit: Math.min(h.limit ?? SR.assignment.max_open, SR.assignment.max_open), hard: this.hardLately(h.id, at), learner: !!h.learner, ...(h.online && h.away ? { away: h.away } : {}) })), moves };
  }
  /** People needed for each hour of a day (minutes from its midnight), from the same weekday of the last weeks. Always an estimate; null
   *  while the desk is younger than min_weeks. */
  forecast(who: string, day: number): { hour: number; asked: number; people: number }[] | null {
    const l = this.helper(who), F = SR.desk_team.forecast; if (!l?.lead) return null;
    const all = this.cases.filter((c) => c.desk === l.desk && c.asked !== null), first = all.reduce((m, c) => Math.min(m, c.asked!), day), weeks = Math.min(F.weeks, Math.floor((day - first + 1439) / 10080));
    if (weeks < F.min_weeks) return null;
    const out: { hour: number; asked: number; people: number }[] = [];
    for (let hour = 0; hour < 24; hour++) {
      if (!suOpen(l.desk, day + hour * 60)) continue;
      let n = 0; for (let w = 1; w <= weeks; w++) { const from = day - w * 10080 + hour * 60; n += all.filter((c) => c.asked! >= from && c.asked! < from + 60).length; }
      out.push({ hour, asked: n, people: n === 0 ? 0 : Math.ceil((n * F.minutes_each * 10_000) / (weeks * 60 * F.full_bp)) });
    }
    return out;
  }

  /** Two open cases of the same person become one: both histories stay, the earlier promise counts. */
  join(who: string, keep: string, gone: string, why: string, at: number): SuRes {
    const k = this.find(keep), g = this.find(gone); if (!k || !g || keep === gone) return { ok: false, why: "unknown" };
    if (!this.atDesk(who, k) || !this.atDesk(who, g)) return { ok: false, why: "desk" };
    if (k.account !== g.account) return { ok: false, why: "person" };
    if (why.trim() === "") return { ok: false, why: "reason" };
    const open = (c: SuCase): boolean => c.step === "waiting" || c.step === "assigned" || c.step === "waiting_for_person"; if (!open(k) || !open(g)) return { ok: false, why: "step" };
    k.messages = [...k.messages, ...g.messages.map((m) => ({ ...m }))].sort((a, b) => a.at - b.at); for (const t of g.tried) if (!k.tried.includes(t)) k.tried.push(t);
    k.promise = Math.min(k.promise!, g.promise!); k.asked = Math.min(k.asked!, g.asked!);
    if (g.answered !== null) k.answered = k.answered === null ? g.answered : Math.min(k.answered, g.answered);
    g.step = "joined"; g.into = keep; g.helper = null; this.log(k, who, "joined", at, why.trim()); this.log(g, who, "joined_into", at, keep); this.endConsents(gone, at);
    return { ok: true, id: keep };
  }

  /** Only an incident a person confirmed on LynkStatus is brought here. Empty countries: everywhere. */
  incident(id: string, services: string[], countries: string[], confirmed: boolean): SuRes { if (!confirmed) return { ok: false, why: "not_confirmed" }; if (this.incidents.some((i) => i.id === id)) return { ok: false, why: "known" }; this.incidents.push({ id, services: [...services], countries: [...countries], step: "investigating", told: [] }); return { ok: true, id }; }
  /** Cases that look like this incident: same service and country, still open, not the fast lane. A person links them. */
  looksLike(id: string): string[] { const i = this.incidents.find((x) => x.id === id); return !i || i.step === "resolved" ? [] : this.cases.filter((c) => !c.fast && c.incident === null && ["waiting", "assigned", "waiting_for_person"].includes(c.step) && i.services.includes(c.service) && (i.countries.length === 0 || i.countries.includes(c.country))).map((c) => c.id); }
  link(who: string, id: string, incident: string, at: number): SuRes { const c = this.find(id); if (!c) return { ok: false, why: "unknown" }; if (!this.atDesk(who, c)) return { ok: false, why: "desk" }; if (!this.looksLike(incident).includes(id)) return { ok: false, why: "not_this_incident" }; c.incident = incident; this.log(c, who, "linked", at, incident); return { ok: true, id }; }
  /** The incident moved: one message per person per step, in their language. The last step also resolves the linked cases. */
  incidentStep(incident: string, step: SuIncStep, at: number): SuTell[] {
    const i = this.incidents.find((x) => x.id === incident); if (!i || i.step === "resolved" || SR.incident.steps.indexOf(step) < SR.incident.steps.indexOf(i.step)) return [];
    i.step = step; const out: SuTell[] = [];
    for (const c of this.cases) {
      if (c.incident !== incident || c.step === "joined") continue;
      const key = `${c.account}|${step}`; if (!i.told.includes(key)) { i.told.push(key); out.push({ account: c.account, lang: c.lang, step, incident }); }
      if (step === "resolved" && c.resolved === null) this.finish(c, "system", at);
    }
    return out;
  }

  /** The helper of the case asks to see something, with a reason; nothing opens until the person says yes. */
  askConsent(who: string, id: string, scope: SuScope, minutes: number, reason: string): SuRes {
    const c = this.find(id); if (!c || c.helper !== who) return { ok: false, why: "not_yours" };
    if (reason.trim() === "") return { ok: false, why: "reason" };
    if (!(SR.consent.minutes as readonly number[]).includes(minutes) || (scope === "screen" && minutes > SR.screen.max_minutes)) return { ok: false, why: "minutes" };
    const cid = `yes${++this.n}`; this.consents.push({ id: cid, account: c.account, case: id, helper: who, scope, reason: reason.trim(), minutes, state: "asked", from: null, until: null }); return { ok: true, id: cid };
  }
  /** Only the person answers, about their own case. */
  answerConsent(account: string, id: string, yes: boolean, at: number): SuRes { const k = this.consents.find((x) => x.id === id); if (!k || k.account !== account) return { ok: false, why: "unknown" }; if (k.state !== "asked") return { ok: false, why: "step" }; k.state = yes ? "given" : "refused"; if (yes) { k.from = at; k.until = at + k.minutes; } return { ok: true, id }; }
  endConsent(account: string, id: string, at: number): SuRes { const k = this.consents.find((x) => x.id === id); if (!k || k.account !== account) return { ok: false, why: "unknown" }; if (k.state !== "given") return { ok: false, why: "step" }; this.stop(k, at); return { ok: true, id }; }
  private stop(k: SuConsent, at: number): void { k.state = "ended"; k.until = Math.min(k.until!, at); if (k.scope === "screen") for (const v of this.views) if (v.case === k.case && v.to === null) v.to = at; }
  private endConsents(id: string, at: number): void { for (const k of this.consents) if (k.case === id) { if (k.state === "given") this.stop(k, at); else if (k.state === "asked") k.state = "ended"; } }
  /** May this helper see this now? Only with a yes for this case, this scope and this helper that has not ended. */
  maySee(who: string, id: string, scope: SuScope, at: number): boolean { const c = this.find(id); return !!c && c.helper === who && this.consents.some((k) => k.case === id && k.helper === who && k.scope === scope && k.state === "given" && k.from! <= at && at < k.until!); }
  /** Everything a person ever agreed to, newest first, for their account page. */
  consentsOf(account: string): SuConsent[] { return this.consents.filter((k) => k.account === account).reverse(); }
  /** A viewing uses up its yes: the next one asks again. */
  startView(who: string, id: string, at: number): SuRes { if (!this.maySee(who, id, "screen", at)) return { ok: false, why: "consent" }; if (this.views.some((v) => v.case === id)) { const k = [...this.consents].reverse().find((x) => x.case === id && x.scope === "screen" && x.state === "given")!; if (this.views.some((v) => v.case === id && v.from >= k.from!)) return { ok: false, why: "ask_again" }; } const vid = `view${++this.n}`; this.views.push({ id: vid, case: id, helper: who, from: at, to: null }); return { ok: true, id: vid }; }
  /** Does the helper see this screen now? Never a protected one. */
  sees(view: string, screen: string, at: number): boolean { const v = this.views.find((x) => x.id === view); return !!v && v.to === null && !(SR.screen.never as readonly string[]).includes(screen) && this.maySee(v.helper, v.case, "screen", at); }
  /** Either side ends the viewing. */
  endView(who: string, view: string, at: number): SuRes { const v = this.views.find((x) => x.id === view), c = v && this.find(v.case); if (!v || !c || v.to !== null) return { ok: false, why: "unknown" }; if (who !== v.helper && who !== c.account) return { ok: false, why: "not_yours" }; v.to = at; return { ok: true, id: view }; }

  /** Help offered first, once per record. False: already offered or not a known problem. */
  offer(account: string, kind: string, record: string): boolean { const k = `${account}|${kind}|${record}`; if (!(SR.help_first.kinds as readonly string[]).includes(kind) || this.offered.has(k)) return false; this.offered.set(k, "offered"); return true; }
  answerOffer(account: string, kind: string, record: string, yes: boolean): SuRes { const k = `${account}|${kind}|${record}`; if (this.offered.get(k) !== "offered") return { ok: false, why: "unknown" }; this.offered.set(k, yes ? "yes" : "no"); return { ok: true }; }

  /** The helper's short plan for this ticket, in plain words; the person sees it move. At most six steps, and never a word that money is on its way too early. */
  planStep(who: string, id: string, text: string, at: number): SuRes { const c = this.find(id); if (!c || c.helper !== who) return { ok: false, why: "not_yours" }; if (text.trim() === "") return { ok: false, why: "empty" }; if (c.plan.length >= 6) return { ok: false, why: "full" }; if (this.moneyClaim(c, text)) return { ok: false, why: "money_not_confirmed" }; c.plan.push({ text: text.trim(), done: null }); this.log(c, who, "plan", at); return { ok: true, id }; }
  planDone(who: string, id: string, n: number, at: number): SuRes { const c = this.find(id), s = c?.plan[n]; if (!c || !s || c.helper !== who) return { ok: false, why: "not_yours" }; if (s.done !== null) return { ok: false, why: "step" }; s.done = at; return { ok: true, id }; }
  /** What the person sees of their own case: their step, their messages, never a note. */
  forPerson(account: string, id: string): { id: string; step: SuTrack; promise: number | null; messages: SuMessage[] } | null {
    let c = this.find(id); if (!c || (c.account !== account && !this.isMate(c, account))) return null;
    while (c.step === "joined") c = this.find(c.into!)!;
    if (c.task) return null;                                                          // work between teams is never the person's
    return { id: c.id, step: SR.tracker[c.step], promise: c.answered === null && c.resolved === null ? c.promise : null, messages: c.messages.filter((m) => m.from !== "note") };
  }
  // ---- what helps the person, who else is on the ticket, earned skills and a rest (SUPPORT 14.13 to 14.18) ----------------------------
  private readonly helps = new Map<string, SuNeed[]>();
  /** Kept only with the person's yes; an empty list or a no takes it away. */
  setNeeds(account: string, list: readonly string[], yes: boolean): SuNeed[] { const ok = SR.routing.needs.list.filter((x) => list.includes(x)); if (yes && ok.length) this.helps.set(account, [...ok]); else this.helps.delete(account); return this.needsOf(account); }
  needsOf(account: string): SuNeed[] { return [...(this.helps.get(account) ?? [])]; }
  isMate(c: SuCase, who: string): boolean { return c.mates.some((m) => m.who === who && m.yes); }
  /** May someone else be on this ticket? Never on a personal, safety or security one. */
  mayShare(c: SuCase): boolean { return !c.fast && !(SR.routing.with_you.never as readonly string[]).includes(c.topic); }
  /** The person invites; the answer is the same whether or not such a username exists. */
  invite(account: string, id: string, who: string, as: SuMate["as"], at: number): SuRes {
    const c = this.find(id), w = who.trim().replace(/^@/, "").toLowerCase(); if (!c || c.account !== account) return { ok: false, why: "not_yours" }; if (!this.mayShare(c)) return { ok: false, why: "personal" };
    if (w === "" || w === account) return { ok: false, why: "empty" }; if (c.mates.some((m) => m.who === w)) return { ok: true, id }; if (c.mates.length >= SR.routing.with_you.max) return { ok: false, why: "full" };
    c.mates.push({ who: w, as, yes: false, at }); this.log(c, account, "invited", at); return { ok: true, id };
  }
  invitedTo(who: string): SuCase[] { return this.cases.filter((c) => c.mates.some((m) => m.who === who && !m.yes)); }
  answerInvite(who: string, id: string, yes: boolean, at: number): SuRes { const c = this.find(id), m = c?.mates.find((x) => x.who === who && !x.yes); if (!c || !m) return { ok: false, why: "unknown" }; if (yes) m.yes = true; else c.mates = c.mates.filter((x) => x !== m); this.log(c, who, yes ? "mate_in" : "mate_no", at); return { ok: true, id }; }
  /** The person ends it, or the one who was added leaves: at once. */
  letGo(by: string, id: string, who: string, at: number): SuRes { const c = this.find(id); if (!c || (by !== c.account && by !== who) || !c.mates.some((m) => m.who === who)) return { ok: false, why: "not_yours" }; c.mates = c.mates.filter((m) => m.who !== who); this.log(c, by, "mate_out", at); return { ok: true, id }; }

  readonly practice: SuPractice[] = [];
  /** A sample made from a well-solved ticket of this skill the helper never touched; blank takes out everything personal. */
  sample(who: string, skill: string, blank: (text: string) => string): SuRes {
    const h = this.helper(who); if (!h) return { ok: false, why: "unknown" }; if (h.skills === undefined || h.skills.includes(skill)) return { ok: false, why: "has" };
    const open = this.practice.find((p) => p.who === who && p.skill === skill && p.state === "open"); if (open) return { ok: true, id: open.id };
    const c = this.cases.find((x) => x.review?.good && !x.fast && x.topic !== "complaint" && this.ticket(x).skill === skill && !this.closedTo(who, x) && !x.messages.some((m) => m.who === who) && !this.practice.some((p) => p.who === who && p.case === x.id)); if (!c) return { ok: false, why: "none" };
    const id = `p${this.practice.length + 1}`; this.practice.push({ id, who, skill, case: c.id, text: blank(c.text), answer: "", state: "open" }); return { ok: true, id };
  }
  sendSample(who: string, id: string, answer: string): SuRes { const p = this.practice.find((x) => x.id === id); if (!p || p.who !== who) return { ok: false, why: "not_yours" }; if (p.state !== "open") return { ok: false, why: "step" }; if (answer.trim() === "") return { ok: false, why: "empty" }; p.answer = answer.trim(); p.state = "sent"; return { ok: true, id }; }
  // ---- a new or changed problem: nobody gets its tickets before one good practice answer on a sample the lead wrote ----
  private readonly briefs = new Map<string, string>();
  private freshDesk(issue: string): SuDeskId | undefined { const i = this.book?.get(issue); return i && this.fresh.has(issue) ? SU_DESKS.find((d) => d.topics.includes(i.topic))?.id : undefined; }
  /** New or changed problems of this person's team that they have not practised, and whether a sample waits. */
  freshFor(who: string): { issue: string; sample: boolean }[] {
    const h = this.helper(who); return !h ? [] : [...this.fresh].filter((i) => this.freshDesk(i) === h.desk && !h.refreshed?.includes(i) && (h.skills === undefined || h.skills.includes(this.needs(this.book!.get(i)!.topic, this.book!.get(i)!.service ?? "", i).skill))).map((issue) => ({ issue, sample: this.briefs.has(issue) }));
  }
  /** The team's lead writes the sample; whoever explains a problem to the team knows it. */
  writeSample(lead: string, issue: string, text: string): SuRes { const l = this.helper(lead); if (!l?.lead || this.freshDesk(issue) !== l.desk) return { ok: false, why: "desk" }; if (text.trim() === "") return { ok: false, why: "empty" }; this.briefs.set(issue, text.trim()); if (!l.refreshed?.includes(issue)) l.refreshed = [...(l.refreshed ?? []), issue]; return { ok: true }; }
  sampleFresh(who: string, issue: string): SuRes {
    if (!this.freshFor(who).some((x) => x.issue === issue)) return { ok: false, why: "has" }; const text = this.briefs.get(issue); if (!text) return { ok: false, why: "none" };
    const now = this.practice.find((p) => p.who === who && p.issue === issue && (p.state === "open" || p.state === "sent")); if (now) return { ok: true, id: now.id };
    const id = `p${this.practice.length + 1}`; this.practice.push({ id, who, skill: "", case: "", text, answer: "", state: "open", issue }); return { ok: true, id };
  }
  goodSamples(who: string, skill: string): number { return this.practice.filter((p) => p.who === who && p.skill === skill && p.state === "good").length; }
  /** A lead of the helper's desk reads it, never their own; enough good ones and the skill is theirs. */
  judge(lead: string, id: string, good: boolean): SuRes & { won?: boolean } {
    const p = this.practice.find((x) => x.id === id), l = this.helper(lead), h = p && this.helper(p.who); if (!p || !h || !l?.lead || l.id === h.id || l.desk !== h.desk) return { ok: false, why: "desk" }; if (p.state !== "sent") return { ok: false, why: "step" };
    p.state = good ? "good" : "again"; if (p.issue) { if (good) h.refreshed = [...(h.refreshed ?? []), p.issue]; return { ok: true, id, won: good }; } const won = good && this.goodSamples(h.id, p.skill) >= SR.routing.practice.good; if (won && !h.skills!.includes(p.skill)) h.skills = [...h.skills!, p.skill]; return { ok: true, id, won };
  }

  /** Covers a message that hurts: it stays in the ticket and the lead sees that it happened. */
  cover(who: string, id: string, n: number, at: number): SuRes { const c = this.find(id), m = c?.messages[n]; if (!c || !m || (c.helper !== who && !c.with.includes(who))) return { ok: false, why: "not_yours" }; if (m.from !== "person") return { ok: false, why: "step" }; if (!m.covered) { m.covered = true; this.log(c, who, "covered", at); } return { ok: true, id }; }
  /** Covered messages of the last day at this lead's desk: who may need them. */
  rough(lead: string, at: number): SuCase[] { const l = this.helper(lead); return !l?.lead ? [] : this.cases.filter((c) => c.desk === l.desk && !this.closedTo(lead, c) && c.audit.some((a) => a.what === "covered" && a.at > at - 1440)); }
  private readonly rested = new Map<string, number[]>();
  mayRest(who: string, at: number): boolean {
    const h = this.helper(who), Q = SR.routing.rest; if (!h?.online || (h.rests !== undefined && at < h.rests) || (this.rested.get(who) ?? []).filter((x) => x > at - 1440).length >= Q.a_day) return false; const last = (this.rested.get(who) ?? []).at(-1) ?? -1;
    return this.cases.some((c) => c.audit.some((a) => a.who === who && a.at > at - Q.within && a.at > last && (a.what === "covered" || (a.what === "resolved" && this.hard(c)))));
  }
  rest(who: string, at: number): SuRes { if (!this.mayRest(who, at)) return { ok: false, why: "step" }; this.helper(who)!.rests = at + SR.routing.rest.minutes; this.rested.set(who, [...(this.rested.get(who) ?? []), at]); return { ok: true }; }
  ready(who: string): void { delete this.helper(who)?.rests; }
  /** A short break by its name, or "" to be back. Nothing of it is kept. */
  takeBreak(who: string, name: string): boolean { const h = this.helper(who); if (!h?.online || (name && !(SR.routing.breaks.list as readonly string[]).includes(name))) return false; if (name) h.away = name; else delete h.away; return true; }
  /** What a helper sees: only cases of their own desk. */
  forHelper(who: string, id: string): SuCase | null { const c = this.find(id); return c && this.atDesk(who, c) ? c : null; }

  // ---- several problems, work for other teams, experts, promises, silence, money and what was learned (SUPPORT, 2026-12-25) ----------
  private child(c: SuCase, x: SuTurn & { text: string }, at: number): SuCase | null {
    const r = this.open({ account: c.account, side: "internal", asks: "business", level: c.level, lang: c.lang, country: c.country, topic: x.topic, service: x.service ?? c.service, text: x.text, at, ...(x.issue ? { issue: x.issue } : {}), ...(c.stops ? { stops: c.stops } : {}) });
    if (!r.ok) return null; const k = this.find(r.id!)!;
    k.asks = c.asks; k.side = c.side; k.linked.push(c.id); c.linked.push(k.id); return k;                                     // its team came from the problem alone, never from who asks
  }
  /** One message with several problems: each becomes its own linked ticket with its right team. An urgent one leaves for the fast lane at
   *  once; for the others the helper of this ticket is the one who speaks to the person. */
  split(who: string, id: string, parts: (SuTurn & { text: string })[], at: number): SuRes & { made?: string[] } {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (who !== "assist" && c.helper !== who) return { ok: false, why: "not_yours" };
    if (parts.length === 0 || parts.some((p) => p.text.trim() === "" || !(SR.topics as readonly string[]).includes(p.topic))) return { ok: false, why: "empty" };
    const made = parts.map((p) => { const k = this.child(c, p, at)!; if (!k.fast) { k.voice = id; this.person(k.id, at); } return k.id; });
    this.log(c, who, "split", at, made.join(" ")); return { ok: true, id, made };
  }
  /** Asks another team for one thing, with its own time, while the ticket stays with its helper. The person never sees it. */
  sideTask(who: string, id: string, x: SuTurn & { text: string }, minutes: number, at: number): SuRes {
    const c = this.find(id); if (!c || c.helper !== who) return { ok: false, why: "not_yours" };
    if (x.text.trim() === "" || !Number.isInteger(minutes) || minutes < 1) return { ok: false, why: "empty" };
    if (suFast(x.topic) || x.topic === "complaint") return { ok: false, why: "to" };
    const k = this.child(c, x, at)!; k.voice = id; this.person(k.id, at); k.task = { until: bizAdd(this.cal(k), at, minutes) }; k.promise = Math.min(k.promise!, k.task.until); this.log(c, who, "side_task", at, k.id); return { ok: true, id: k.id };
  }
  /** Someone of another desk looks at this ticket for a set time. The ticket never changes hands by it. */
  askExpert(who: string, id: string, expert: string, minutes: number, at: number): SuRes {
    const c = this.find(id), h = this.helper(expert); if (!c || c.helper !== who) return { ok: false, why: "not_yours" };
    if (!h || h.desk === c.desk || this.closedTo(expert, c) || SU_DESKS.find((d) => d.id === c.desk)?.restricted) return { ok: false, why: "to" };
    if (!(SR.routing.expert_minutes as readonly number[]).includes(minutes)) return { ok: false, why: "minutes" };
    c.experts = [...c.experts.filter((e) => e.who !== expert), { who: expert, until: at + minutes }]; this.log(c, who, "expert", at, expert); return { ok: true, id };
  }
  /** What an expert sees while asked: the matter and what was said, without who the person is and without the desk's notes. */
  expertView(who: string, id: string, at: number): { topic: SuTopic; service: string; issue: string; messages: { from: SuMessage["from"]; text: string; at: number }[] } | null {
    const c = this.find(id); if (!c?.experts.some((e) => e.who === who && at < e.until)) return null;
    return { topic: c.topic, service: c.service, issue: c.issue ?? "", messages: c.messages.filter((m) => m.from !== "note").map(({ from, text, at: t }) => ({ from, text, at: t })) };
  }
  expertSays(who: string, id: string, text: string, at: number): SuRes { const c = this.find(id); if (!this.expertView(who, id, at) || text.trim() === "") return { ok: false, why: "unknown" }; c!.messages.push({ from: "note", who, text: text.trim(), at, origin: id }); return { ok: true, id }; }
  /** The helper's own promise ("I will answer you by 15:00"). It stays with the ticket, whoever has it. */
  giveWord(who: string, id: string, until: number, at: number): SuRes { const c = this.find(id); if (!c || c.helper !== who) return { ok: false, why: "not_yours" }; if (!Number.isInteger(until) || until <= at) return { ok: false, why: "time" }; if (c.words.some((w) => w.kept === null)) return { ok: false, why: "promised" }; c.words.push({ by: who, until, kept: null }); this.log(c, who, "word", at, String(until)); return { ok: true, id }; }
  /** Someone is ill or away with promises to keep: each such ticket goes to a colleague who can solve it, at once. */
  coverFor(who: string, at: number): { case: string; to: string | null }[] {
    this.offline(who, at); const mine = this.cases.filter((c) => c.words.some((w) => w.by === who && w.kept === null) && (c.step === "waiting" || c.step === "waiting_for_person")); for (const c of mine) if (c.step === "waiting_for_person") { this.resume(c, at); c.step = "waiting"; c.helper = null; }
    this.assign(at); return mine.map((c) => ({ case: c.id, to: c.helper }));
  }
  /** The person was asked something and is silent: reminders, then solved with a kind note. Money, complaints and urgent ones go to a person. */
  silent(at: number): { case: string; what: "remind" | "solved" | "lead" }[] {
    const I = SR.routing.idle, out: { case: string; what: "remind" | "solved" | "lead" }[] = [];
    for (const c of this.cases) {
      if (c.step !== "waiting_for_person") continue;
      const days = Math.floor((at - c.pauses[c.pauses.length - 1]!.from) / 1440), slow = this.needsOf(c.account).includes("more_time") ? SR.routing.needs.slower : 1, due = I.remind_days.filter((d) => days >= d * slow).length;
      if (days >= I.solve_days * slow) { if ((I.never as readonly string[]).includes(c.topic)) { if (c.reminded <= I.remind_days.length) { c.reminded = I.remind_days.length + 1; out.push({ case: c.id, what: "lead" }); } } else { this.finish(c, "system", at); out.push({ case: c.id, what: "solved" }); } }
      else if (due > c.reminded) { c.reminded = due; out.push({ case: c.id, what: "remind" }); }
    }
    return out;
  }
  /** A refund is asked for by the helper; every later state is the payment partner's own answer. */
  askRefund(who: string, id: string, at: number): SuRes { const c = this.find(id); if (!c || c.helper !== who) return { ok: false, why: "not_yours" }; if (c.money) return { ok: false, why: "step" }; c.money = "asked"; this.log(c, who, "refund_asked", at); return { ok: true, id }; }
  partnerSays(id: string, state: "sent_to_partner" | "confirmed" | "refused", at: number): SuRes { const c = this.find(id); if (!c?.money || c.money === "confirmed" || c.money === "refused") return { ok: false, why: "step" }; c.money = state; this.log(c, "partner", "refund", at, state); return { ok: true, id }; }
  /** Words that say money is on its way before the partner confirmed it. The refund's own state is always shown beside the ticket. */
  private moneyClaim(c: SuCase, text: string): boolean { if (!c.money || c.money === "confirmed") return false; const t = text.toLowerCase(), P = SR.routing.money.phrases as Readonly<Record<string, readonly string[]>>; return [...(P[c.lang] ?? []), ...P["en"]!].some((p) => t.includes(p)); }
  /** Solved tickets of these days: how many the first team and the first person solved, in shares of ten thousand, for each topic and service. */
  firstTime(from: number, to: number, by: "topic" | "service" | "country" | "lang" = "topic"): { key: string; solved: number; first_team_bp: number; first_person_bp: number }[] {
    const g = new Map<string, { n: number; team: number; one: number }>();
    for (const c of this.cases) {
      if (c.resolved === null || c.resolved < from || c.resolved >= to || c.task || c.asked === null) continue;
      const moved = this.passes(c) > 0, team = c.audit.some((a) => a.what === "wrong_route") || (moved && c.lines.some((l) => l.kind === "passed" && this.helper(l.who)?.desk !== l.desk)), again = moved || c.kept || c.audit.some((a) => a.what === "reopened" || a.what === "back_in_line");
      const k = c[by], x = g.get(k) ?? { n: 0, team: 0, one: 0 }; x.n++; if (!team) x.team++; if (!again) x.one++; g.set(k, x);
    }
    return [...g].map(([key, x]) => ({ key, solved: x.n, first_team_bp: Math.floor((x.team * 10_000) / x.n), first_person_bp: Math.floor((x.one * 10_000) / x.n) })).sort((a, b) => (a.key < b.key ? -1 : 1));
  }
  /** What went to a wrong team first, for the lead who corrects the list of issues: from, to and how often. */
  wrongTurns(from: number): { from: string; to: string; n: number }[] {
    const m = new Map<string, number>(); for (const c of this.cases) for (const a of c.audit) if (a.what === "wrong_route" && a.at >= from) m.set(a.why, (m.get(a.why) ?? 0) + 1);
    return [...m].map(([k, n]) => { const p = k.split("|"); return { from: p.slice(0, 3).join(" ").trim(), to: p.slice(3).join(" ").trim(), n }; }).sort((a, b) => b.n - a.n || (a.from < b.from ? -1 : 1));
  }
  /** Solved tickets a lead reads this week: one in every review_one_in of the desk, never one they answered themselves. */
  toReview(who: string, at: number): string[] {
    const l = this.helper(who); if (!l?.lead) return [];
    return this.cases.filter((c) => c.desk === l.desk && c.resolved !== null && c.resolved > at - 10_080 && c.asked !== null && !this.closedTo(who, c)).filter((_, i) => i % SR.routing.review_one_in === 0).filter((c) => c.review === null && !c.messages.some((m) => m.from === "helper" && m.who === who)).map((c) => c.id);
  }
  review(who: string, id: string, good: boolean, why: string, at: number): SuRes { const c = this.find(id); if (!c || !this.lead(who, c)) return { ok: false, why: "desk" }; if (c.messages.some((m) => m.from === "helper" && m.who === who)) return { ok: false, why: "own" }; if (c.resolved === null || c.review) return { ok: false, why: "step" }; if (why.trim() === "") return { ok: false, why: "reason" }; c.review = { by: who, good, why: why.trim(), at }; return { ok: true, id }; }
}
