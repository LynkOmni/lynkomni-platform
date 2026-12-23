/** LynkSupport (build section 6; rules in catalog/support.v1.json, read through ts/src/support.generated.ts). One system for every
 *  desk. LynkAssist answers first and a person is always one tap away; safety, security and fraud go straight to a person. Outside a
 *  desk's hours, or when the person chooses not to wait, the conversation becomes a case with a promised time. Clocks count only the
 *  minutes the desk is open (ts/src/bizcal.ts, shared with LynkCRM and LynkChat). A helper sees a person's data only through a yes that
 *  ends by itself, and never changes a sign-in detail. Times are whole minutes since 1970 (UTC). A refusal's why is a short code. */
import { SUPPORT_RULES } from "./support.generated.js";
import { bizAdd, bizMinutes } from "./bizcal.js";
import type { BizCalendar } from "./bizcal.js";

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
export interface SuHelper { id: string; desk: SuDeskId; langs: string[]; lead: boolean; online: boolean; last: number }
export interface SuAsk { account: string; topic: SuTopic; side: "internal" | "external"; asks: SuAsks; service: string; level: SuLevel; lang: string; country: string; text: string; at: number }
export interface SuMessage { from: "person" | "assist" | "helper" | "note" | "system"; who: string; text: string; at: number; origin: string }
export interface SuCase extends SuAsk {
  id: string; desk: SuDeskId; fast: boolean; step: SuStep; helper: string | null; messages: SuMessage[]; tried: string[];
  asked: number | null;                  // when a person was asked for: the reply clock starts here
  answered: number | null;               // a person's first answer
  pauses: { from: number; to: number | null }[]; resolved: number | null;
  written: boolean;                      // true: a case with a promised time, not a live wait
  promise: number | null; into: string | null; after: string | null; incident: string | null; raised: boolean; audit: { who: string; what: string; at: number; why: string }[];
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
  if (suFast(x.topic)) return byTopic;
  const who = SU_DESKS.find((d) => d.asks === x.asks); if (who) return who.id;
  if (x.side === "external") return SU_DESKS.find((d) => d.side === "external")!.id;
  if (x.topic === "general" || x.topic === "technical") { const own = SU_DESKS.find((d) => d.services?.includes(x.service)); if (own) return own.id; }
  return byTopic;
}
const suTargets = (level: SuLevel, fast: boolean): { reply: number; resolve: number } => (fast ? SR.fast_targets : SR.targets[level]);
/** What the person is told before writing: which desk, how many open minutes, and the latest moment of the first answer. */
export function suPromise(x: Pick<SuAsk, "topic" | "side" | "asks" | "service" | "level">, at: number): SuPromise {
  const desk = suDesk(x), minutes = suTargets(x.level, suFast(x.topic)).reply;
  return { desk, minutes, due: bizAdd(suCal(desk), at, minutes), open: suOpen(desk, at) };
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
  constructor(readonly helpers: SuHelper[]) {}

  find(id: string): SuCase | undefined { return this.cases.find((c) => c.id === id); }
  private helper(id: string): SuHelper | undefined { return this.helpers.find((h) => h.id === id); }
  /** Who may work on a case: its desk's people; a restricted desk is closed to everyone else. */
  private atDesk(who: string, c: SuCase): boolean { return this.helper(who)?.desk === c.desk; }
  private log(c: SuCase, who: string, what: string, at: number, why = ""): void { c.audit.push({ who, what, at, why }); }

  /** The person writes. A fast topic goes straight to a person; anything else is met by LynkAssist first. */
  open(x: SuAsk): SuRes {
    if (x.text.trim() === "") return { ok: false, why: "empty" };
    if (!suWhole(x.at)) return { ok: false, why: "time" };
    if (!(SR.topics as readonly string[]).includes(x.topic)) return { ok: false, why: "topic" };
    if (!(SR.levels as readonly string[]).includes(x.level)) return { ok: false, why: "level" };
    const id = `case${++this.n}`, fast = suFast(x.topic);
    const c: SuCase = { ...x, text: x.text.trim(), id, desk: suDesk(x), fast, step: "assistant", helper: null, messages: [{ from: "person", who: x.account, text: x.text.trim(), at: x.at, origin: id }],
      tried: [], asked: null, answered: null, pauses: [], resolved: null, written: false, promise: null, into: null, after: null, incident: null, raised: false, audit: [] };
    this.cases.push(c); this.log(c, x.account, "opened", x.at);
    if (fast) this.person(id, x.at);
    return { ok: true, id };
  }
  /** LynkAssist's answer, with the article it came from kept as a step already tried. It never stops the reply clock. */
  assistSays(id: string, text: string, article: string, at: number): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (c.step !== "assistant") return { ok: false, why: "step" };
    c.messages.push({ from: "assist", who: "assist", text, at, origin: id }); if (article && !c.tried.includes(article)) c.tried.push(article);
    return { ok: true, id };
  }
  /** LynkAssist's answer was enough. */
  solvedByAssist(id: string, at: number): SuRes { const c = this.find(id); if (!c || c.step !== "assistant") return { ok: false, why: "step" }; c.step = "resolved"; c.resolved = at; this.log(c, c.account, "solved_by_assist", at); return { ok: true, id }; }
  /** Talk to a person: always possible. Closed now: a case with its promised time. */
  person(id: string, at: number): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (c.step !== "assistant") return { ok: false, why: "step" };
    c.step = "waiting"; c.asked = at; c.promise = bizAdd(suCal(c.desk), at, suTargets(c.level, c.fast).reply); c.written = !suOpen(c.desk, at);
    this.log(c, c.account, c.written ? "case_out_of_hours" : "asked_for_a_person", at);
    return { ok: true, id };
  }
  /** Sorts a request nobody has taken yet: its topic (never into or out of the fast lane), its desk and its level. The promise only
   *  ever becomes earlier. False: nothing changed. */
  sort(id: string, x: { topic?: SuTopic; level?: SuLevel }, at: number): boolean {
    const c = this.find(id); if (!c || c.fast || c.helper !== null || (c.step !== "assistant" && c.step !== "waiting")) return false;
    const topic = x.topic && !suFast(x.topic) ? x.topic : c.topic, level = x.level && SR.levels.indexOf(x.level) > SR.levels.indexOf(c.level) ? x.level : c.level;
    if (topic === c.topic && level === c.level) return false;
    c.topic = topic; c.level = level; c.desk = suDesk(c);
    if (c.asked !== null) c.promise = Math.min(c.promise!, bizAdd(suCal(c.desk), c.asked, suTargets(level, false).reply));
    this.log(c, "system", "sorted", at, `${topic} ${level}`); return true;
  }
  /** What goes with the person, so nothing is repeated. */
  handover(id: string): SuHandover | null { const c = this.find(id); return c ? { question: c.text, tried: [...c.tried], answers: c.messages.filter((m) => m.from === "assist").map((m) => m.text) } : null; }
  private order(a: SuCase, b: SuCase): number { return Number(b.fast) - Number(a.fast) || SR.levels.indexOf(b.level) - SR.levels.indexOf(a.level) || a.asked! - b.asked! || this.cases.indexOf(a) - this.cases.indexOf(b); }
  line(desk: SuDeskId): SuCase[] { return this.cases.filter((c) => c.desk === desk && c.step === "waiting").sort((a, b) => this.order(a, b)); }
  /** Place in line and the honest range from the last hour's real waits; null when there were too few to say. */
  place(id: string, at: number): SuPlace | null {
    const c = this.find(id); if (!c || c.step !== "waiting" || c.written) return null;
    const live = this.line(c.desk).filter((x) => !x.written), W = SR.wait;
    const w = this.waits.filter((x) => x.desk === c.desk && x.ended > at - W.window_minutes && x.ended <= at).map((x) => x.minutes).sort((a, b) => a - b);
    const known = w.length >= W.min_waits;
    return { position: live.indexOf(c) + 1, low: known ? suRank(w, W.low_pct) : null, high: known ? suRank(w, W.high_pct) : null };
  }
  /** Message me instead: the same promise and the same place, without waiting on the page. */
  messageMe(id: string, at: number): SuRes { const c = this.find(id); if (!c || c.step !== "waiting") return { ok: false, why: "step" }; if (!c.written) { c.written = true; this.log(c, c.account, "message_me", at); } return { ok: true, id }; }

  private load(h: string): number { return this.cases.filter((c) => c.helper === h && c.step === "assigned").length; }
  /** Gives waiting cases to helpers; returns what was given. A desk outside its hours gives nothing. */
  assign(at: number): { case: string; helper: string }[] {
    const out: { case: string; helper: string }[] = [], A = SR.assignment;
    for (const d of SU_DESKS) {
      if (!suOpen(d.id, at)) continue;
      for (const c of this.line(d.id)) {
        const free = this.helpers.filter((h) => h.desk === d.id && h.online && this.load(h.id) < A.max_open);
        if (free.length === 0) break;
        const before = c.helper ?? [...this.cases].reverse().find((x) => x.account === c.account && x.id !== c.id && x.helper && x.messages.some((m) => m.from === "helper" && m.at > at - A.same_helper_minutes))?.helper;
        const same = free.find((h) => h.id === before), speak = free.filter((h) => h.langs.includes(c.lang));
        const h = same ?? [...(speak.length ? speak : free)].sort((a, b) => this.load(a.id) - this.load(b.id) || a.last - b.last || a.id.localeCompare(b.id))[0]!;
        c.helper = h.id; c.step = "assigned"; h.last = at; if (c.answered === null && !c.written) this.waits.push({ desk: c.desk, ended: at, minutes: at - c.asked! });
        this.log(c, "system", "given", at, h.id); out.push({ case: c.id, helper: h.id });
      }
    }
    return out;
  }
  /** A helper leaves: their open conversations go back in line at their old place. */
  offline(who: string, at: number): string[] {
    const h = this.helper(who); if (!h) return []; h.online = false;
    const back = this.cases.filter((c) => c.helper === who && c.step === "assigned");
    for (const c of back) { c.step = "waiting"; c.helper = null; this.log(c, "system", "back_in_line", at, who); }
    return back.map((c) => c.id);
  }
  /** The helper answers. wait: LynkOmni now waits for the person, so the resolve clock pauses. */
  say(who: string, id: string, text: string, at: number, wait = false): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (c.helper !== who || (c.step !== "assigned" && c.step !== "waiting_for_person")) return { ok: false, why: "not_yours" };
    if (text.trim() === "") return { ok: false, why: "empty" };
    c.messages.push({ from: "helper", who, text: text.trim(), at, origin: id }); if (c.answered === null) c.answered = at;
    if (wait && c.step === "assigned") { c.step = "waiting_for_person"; c.pauses.push({ from: at, to: null }); }
    return { ok: true, id };
  }
  /** A note for the desk only: never shown to the person, never counted as an answer. */
  note(who: string, id: string, text: string, at: number): SuRes { const c = this.find(id); if (!c) return { ok: false, why: "unknown" }; if (!this.atDesk(who, c)) return { ok: false, why: "desk" }; c.messages.push({ from: "note", who, text, at, origin: id }); return { ok: true, id }; }
  private resume(c: SuCase, at: number): void { const p = c.pauses[c.pauses.length - 1]; if (p && p.to === null) p.to = at; }
  /** The person writes again: resumes, reopens within the window with the same helper when free, or opens a new linked case after it. */
  write(id: string, text: string, at: number): SuRes {
    let c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (text.trim() === "") return { ok: false, why: "empty" };
    while (c.step === "joined") c = this.find(c.into!)!;
    if (c.step === "closed" || (c.step === "resolved" && at > c.resolved! + SR.reopen.minutes)) {
      const { account, topic, side, asks, service, level, lang, country } = c, r = this.open({ account, topic, side, asks, service, level, lang, country, text, at });
      if (r.ok) { const next = this.find(r.id!)!; next.after = c.id; if (next.step === "assistant") this.person(next.id, at); }
      return r;
    }
    c.messages.push({ from: "person", who: c.account, text: text.trim(), at, origin: c.id });
    if (c.step === "waiting_for_person") { this.resume(c, at); if (c.helper && this.helper(c.helper)?.online) c.step = "assigned"; else { c.step = "waiting"; c.written = true; } }
    else if (c.step === "resolved") {
      this.log(c, c.account, "reopened", at); c.pauses.push({ from: c.resolved!, to: at }); c.resolved = null;
      if (c.asked === null) { c.step = "assistant"; this.person(c.id, at); }        // LynkAssist's answer was not enough after all
      else { const h = c.helper ? this.helper(c.helper) : undefined; if (h?.online) c.step = "assigned"; else { c.step = "waiting"; c.written = true; } }
    }
    return { ok: true, id: c.id };
  }
  resolve(who: string, id: string, at: number): SuRes {
    const c = this.find(id); if (!c) return { ok: false, why: "unknown" };
    if (c.helper !== who || (c.step !== "assigned" && c.step !== "waiting_for_person")) return { ok: false, why: "not_yours" };
    if (c.answered === null) return { ok: false, why: "no_answer" };
    this.finish(c, who, at); return { ok: true, id };
  }
  private finish(c: SuCase, who: string, at: number): void { this.resume(c, at); c.step = "resolved"; c.resolved = at; this.log(c, who, "resolved", at); this.endConsents(c.id, at); }
  /** Closes what was resolved longer ago than the reopening window. */
  closeOld(at: number): string[] { const old = this.cases.filter((c) => c.step === "resolved" && at > c.resolved! + SR.reopen.minutes); for (const c of old) { c.step = "closed"; this.log(c, "system", "closed", at); } return old.map((c) => c.id); }

  /** The reply and resolve clocks in the minutes the desk is open. Null while only LynkAssist is answering. */
  clocks(id: string, at: number): { reply: SuClock; resolve: SuClock } | null {
    const c = this.find(id); if (!c || c.asked === null || c.step === "joined") return null;
    const cal = suCal(c.desk), T = suTargets(c.level, c.fast), risk = (e: number, t: number): boolean => e * 10_000 >= t * SR.clocks.at_risk_bp;
    const rEnd = c.answered ?? c.resolved, r = bizMinutes(cal, c.asked, rEnd ?? at), due = bizAdd(cal, c.asked, T.reply);
    const reply: SuClock = { target: T.reply, elapsed: r, due: rEnd === null ? Math.min(due, c.promise ?? due) : null, state: rEnd !== null ? (r <= T.reply ? "met" : "missed") : r > T.reply ? "missed" : risk(r, T.reply) ? "at_risk" : "running" };
    const end = c.resolved ?? at; let v = bizMinutes(cal, c.asked, end); for (const p of c.pauses) if (p.from < end) v -= bizMinutes(cal, Math.max(p.from, c.asked), Math.min(p.to ?? end, end));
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
      c.raised = true; const lead = this.helpers.find((h) => h.lead && h.desk === c.desk)?.id ?? null; this.log(c, "system", "raised", at, lead ?? ""); out.push({ case: c.id, lead });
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

  /** What the person sees of their own case: their step, their messages, never a note. */
  forPerson(account: string, id: string): { id: string; step: SuTrack; promise: number | null; messages: SuMessage[] } | null {
    let c = this.find(id); if (!c || c.account !== account) return null;
    while (c.step === "joined") c = this.find(c.into!)!;
    return { id: c.id, step: SR.tracker[c.step], promise: c.answered === null && c.resolved === null ? c.promise : null, messages: c.messages.filter((m) => m.from !== "note") };
  }
  /** What a helper sees: only cases of their own desk. */
  forHelper(who: string, id: string): SuCase | null { const c = this.find(id); return c && this.atDesk(who, c) ? c : null; }
}
