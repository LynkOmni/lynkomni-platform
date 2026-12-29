/** LynkStatus (build section 6; rules in catalog/status.v1.json, read through ts/src/status.generated.ts). Whether LynkOmni is running
 *  normally, per service, per country and per partner slot. An incident is shown only after a person confirms it: a health signal only
 *  suggests. Every update is dated. Planned work is announced ahead and counted apart; its start and end are written by a person, never
 *  by the clock alone. History and the share of minutes are worked from the incidents themselves, in whole numbers. Followers are told
 *  by bell, push or email, never by text or call. Times are whole minutes since 1970 (UTC); a day is 1440 of them. A refusal's why is a
 *  short code; the page's words for the public ones are stu_why_<code>. */
import { STATUS, STATUS_SERVICES } from "./status.generated.js";

export type StState = (typeof STATUS.states)[number];
export type StStep = "suggested" | "dismissed" | (typeof STATUS.steps)[number];
export type StKind = (typeof STATUS.kinds)[number];
export type StRole = keyof typeof STATUS.roles;
export type StRight = "suggest" | "confirm" | "update" | "plan" | "review";
export type StChannel = (typeof STATUS.follow.channels)[number];
export interface StRes { ok: boolean; why?: string; id?: string }
export interface StScope { services: string[]; countries: string[]; partner: string }
export interface StSpan { state: StState; from: number; to: number | null }
export interface StUpdate { step: StStep; at: number; by: string; state: StState }
export interface StReview { at: number; by: string; cause: string; effect: string; done: string; changes: string }
export interface StIncident extends StScope { id: string; kind: StKind; step: StStep; from: number; to: number | null; by: string; confirmedBy: string | null; spans: StSpan[]; updates: StUpdate[]; review: StReview | null }
export interface StPlanned { id: string; services: string[]; countries: string[]; from: number; to: number; announced: number; urgent: string; by: string; begun: number | null; ended: number | null }
export interface StFollow { account: string; scope: (typeof STATUS.follow.scopes)[number]; id: string; channel: StChannel; since?: number }
/** One message to send through the message register (incident_notice); what: the step, or announced, reminder, begun, ended, what_happened. */
export interface StNotice { account: string; channel: StChannel; message: "incident_notice"; about: string; what: string; at: number }
export interface StDay { day: number; known: boolean; state: StState; minutes: number; lost: number }
export interface StHistory { days: StDay[]; minutes: number; lost: number; shareBp: number | null }
export interface StLine { service: string; state: StState; kind: StKind | null; works: readonly string[] }

const STL_DAY = STATUS.history.day_minutes;
const stWhole = (n: number): boolean => Number.isInteger(n) && n >= 0;
const stRank = (s: StState): number => STATUS.rank[s];
export const stWorst = (a: StState, b: StState): StState => (stRank(b) > stRank(a) ? b : a);
/** Basis points as a percentage in text, from whole numbers only: 9995 is "99.95". */
export const stPercent = (bp: number): string => `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, "0")}`;
/** What still works: by the partner slot where the register says so (only a partner that does not answer), else by the kind. */
export const stWorks = (kind: StKind, partner = ""): readonly string[] => (kind === "partner_down" ? (STATUS.works_partner as Readonly<Record<string, readonly string[]>>)[partner] : undefined) ?? STATUS.works[kind];

export class LiveStatus {
  readonly incidents: StIncident[] = [];
  readonly planned: StPlanned[] = [];
  readonly follows: StFollow[] = [];
  private n = 0; private readonly sent = new Set<string>();
  /** staff: who holds which role (a health signal is listed with the role "signal"); since: the minute the record began. */
  constructor(private readonly staff: Readonly<Record<string, StRole>>, readonly since: number) {}

  can(who: string, right: StRight): boolean { const r = this.staff[who]; return r !== undefined && (STATUS.roles[r] as readonly string[]).includes(right); }
  private known(services: readonly string[]): boolean { return services.length > 0 && new Set(services).size === services.length && services.every((s) => STATUS_SERVICES.some((x) => x.id === s)); }
  private find(id: string): StIncident | undefined { return this.incidents.find((i) => i.id === id); }

  /** A person or a health signal says something may be wrong. Nothing is shown until a person confirms. */
  suggest(who: string, x: StScope & { kind: StKind; state: StState; at: number }): StRes {
    if (!this.can(who, "suggest")) return { ok: false, why: "role" };
    if (!(STATUS.kinds as readonly string[]).includes(x.kind)) return { ok: false, why: "kind" };
    if (!(STATUS.states as readonly string[]).includes(x.state) || x.state === "normal" || x.state === "planned_work") return { ok: false, why: "state" };
    if (!this.known(x.services)) return { ok: false, why: "services" };
    if (x.partner !== "" && !(STATUS.partner_names.slots as readonly string[]).includes(x.partner)) return { ok: false, why: "partner" };
    if (!stWhole(x.at) || x.at < this.since) return { ok: false, why: "time" };
    const id = `inc${++this.n}`;
    this.incidents.push({ id, kind: x.kind, services: [...x.services], countries: [...x.countries], partner: x.partner, step: "suggested", from: x.at, to: null, by: who, confirmedBy: null,
      spans: [{ state: x.state, from: x.at, to: null }], updates: [{ step: "suggested", at: x.at, by: who, state: x.state }], review: null });
    return { ok: true, id };
  }
  private move(who: string, id: string, step: StStep, at: number, right: StRight, state?: StState): StRes {
    const i = this.find(id);
    if (!this.can(who, right)) return { ok: false, why: "role" };
    if (!i) return { ok: false, why: "missing" };
    if (!(STATUS.moves[i.step] as readonly string[]).includes(step)) return { ok: false, why: "move" };
    const last = i.updates[i.updates.length - 1]!, span = i.spans[i.spans.length - 1]!;
    if (!stWhole(at) || at < last.at) return { ok: false, why: "time" };
    const next = state ?? span.state;
    if (next === "normal" || next === "planned_work" || !(STATUS.states as readonly string[]).includes(next)) return { ok: false, why: "state" };
    if (step === "resolved" || step === "dismissed") { span.to = at; i.to = at; }
    else if (next !== span.state) { span.to = at; i.spans.push({ state: next, from: at, to: null }); }
    if (i.step === "suggested" && step === "investigating") i.confirmedBy = who;
    i.step = step; i.updates.push({ step, at, by: who, state: next });
    return { ok: true, id };
  }
  /** Only a person with the right confirms: from then on the incident is public, from the minute the trouble began. */
  confirm(who: string, id: string, at: number): StRes { return this.find(id)?.step === "suggested" ? this.move(who, id, "investigating", at, "confirm") : { ok: false, why: this.find(id) ? "move" : "missing" }; }
  dismiss(who: string, id: string, at: number): StRes { return this.move(who, id, "dismissed", at, "confirm"); }
  /** A dated update: the next step, and the state if it changed (down to slow while it is watched, say). */
  update(who: string, id: string, step: (typeof STATUS.steps)[number], at: number, state?: StState): StRes { return this.find(id)?.step === "suggested" ? { ok: false, why: "move" } : this.move(who, id, step, at, "update", state); }
  private shown(i: StIncident): boolean { return i.confirmedBy !== null; }

  /** Planned work: announced ahead, never longer than the register's longest; urgent work only with its reason. */
  plan(who: string, x: { services: string[]; countries: string[]; from: number; to: number; urgent?: string }, now: number): StRes {
    if (!this.can(who, "plan")) return { ok: false, why: "role" };
    if (!this.known(x.services)) return { ok: false, why: "services" };
    if (![x.from, x.to, now].every(stWhole) || x.from <= now) return { ok: false, why: "time" };
    if (x.to <= x.from || x.to - x.from > STATUS.planned.max_minutes) return { ok: false, why: "length" };
    const urgent = (x.urgent ?? "").trim();
    if (x.from - now < STATUS.planned.notice_minutes && urgent === "") return { ok: false, why: "notice" };
    const id = `pw${++this.n}`;
    this.planned.push({ id, services: [...x.services], countries: [...x.countries], from: x.from, to: x.to, announced: now, urgent: x.from - now < STATUS.planned.notice_minutes ? urgent : "", by: who, begun: null, ended: null });
    return { ok: true, id };
  }
  begin(who: string, id: string, at: number): StRes {
    const p = this.planned.find((y) => y.id === id);
    if (!this.can(who, "plan")) return { ok: false, why: "role" };
    if (!p) return { ok: false, why: "missing" };
    if (p.begun !== null || !stWhole(at) || at < p.announced) return { ok: false, why: "move" };
    p.begun = at; return { ok: true, id };
  }
  finish(who: string, id: string, at: number): StRes {
    const p = this.planned.find((y) => y.id === id);
    if (!this.can(who, "plan")) return { ok: false, why: "role" };
    if (!p) return { ok: false, why: "missing" };
    if (p.begun === null || p.ended !== null || !stWhole(at) || at < p.begun) return { ok: false, why: "move" };
    p.ended = at; return { ok: true, id };
  }
  /** Reminder due: the work has not begun and its start is within the reminder time. */
  remindDue(at: number): StPlanned[] { return this.planned.filter((p) => p.begun === null && p.from > at && p.from - at <= STATUS.planned.remind_minutes); }
  plannedState(p: StPlanned, at: number): "soon" | "in_progress" | "running_late" | "done" { return p.ended !== null && p.ended <= at ? "done" : p.begun !== null && p.begun <= at ? (at > p.to ? "running_late" : "in_progress") : "soon"; }

  private covers(x: { services: readonly string[]; countries: readonly string[] }, service: string, country: string): boolean {
    return x.services.includes(service) && (x.countries.length === 0 || country === "" || x.countries.includes(country));
  }
  /** One service in one country at one minute: the worst confirmed incident touching it, or planned work that has begun. */
  stateOf(service: string, country: string, at: number): StState {
    let s: StState = "normal";
    for (const i of this.incidents) if (this.shown(i) && this.covers(i, service, country)) for (const sp of i.spans) if (sp.from <= at && (sp.to === null || at < sp.to)) s = stWorst(s, sp.state);
    for (const p of this.planned) if (this.covers(p, service, country) && p.begun !== null && p.begun <= at && (p.ended === null || at < p.ended)) s = stWorst(s, "planned_work");
    return s;
  }
  overall(country: string, at: number): StState { return STATUS_SERVICES.reduce<StState>((s, x) => stWorst(s, this.stateOf(x.id, country, at)), "normal"); }
  /** Confirmed incidents a reader in this country sees now: open ones, and those resolved in the last day. */
  open(country: string, at: number): StIncident[] {
    return this.incidents.filter((i) => this.shown(i) && i.step !== "dismissed" && i.from <= at && (i.countries.length === 0 || country === "" || i.countries.includes(country)) && (i.to === null || at - i.to < STL_DAY))
      .sort((a, b) => b.from - a.from);
  }
  upcoming(country: string, at: number): StPlanned[] {
    return this.planned.filter((p) => p.announced <= at && (p.countries.length === 0 || country === "" || p.countries.includes(country)) && (p.ended === null || at - p.ended < STL_DAY)).sort((a, b) => a.from - b.from);
  }

  /** One day of one service in one country, counted up to a minute: its worst state and the minutes lost (in basis-point minutes). */
  day(service: string, country: string, day: number, upTo: number): StDay {
    const a = Math.max(day * STL_DAY, this.since), b = Math.min((day + 1) * STL_DAY, upTo);
    if (b <= a) return { day, known: false, state: "normal", minutes: 0, lost: 0 };
    const cuts = new Set<number>([a, b]);
    const live: { state: StState; from: number; to: number }[] = [];
    for (const i of this.incidents) if (this.shown(i) && this.covers(i, service, country)) for (const sp of i.spans) {
      const f = Math.max(sp.from, a), t = Math.min(sp.to ?? b, b);
      if (t > f) { live.push({ state: sp.state, from: f, to: t }); cuts.add(f); cuts.add(t); }
    }
    for (const p of this.planned) if (this.covers(p, service, country) && p.begun !== null) {
      const f = Math.max(p.begun, a), t = Math.min(p.ended ?? b, b);
      if (t > f) { live.push({ state: "planned_work", from: f, to: t }); cuts.add(f); cuts.add(t); }
    }
    const at = [...cuts].sort((x, y) => x - y);
    let state: StState = "normal", lost = 0;
    for (let k = 0; k + 1 < at.length; k += 1) {
      const f = at[k]!, t = at[k + 1]!;
      let worst: StState = "normal";
      for (const l of live) if (l.from <= f && f < l.to) worst = stWorst(worst, l.state);
      state = stWorst(state, worst); lost += (t - f) * STATUS.lost_bp[worst];
    }
    return { day, known: true, state, minutes: b - a, lost };
  }
  /** The last 90 days ending today, and the share of minutes kept, floor((minutes x 10000 - lost) / minutes), over the days with a record. */
  history(service: string, country: string, upTo: number): StHistory {
    const today = Math.floor(upTo / STL_DAY), days: StDay[] = [];
    for (let d = today - STATUS.history.days + 1; d <= today; d += 1) days.push(this.day(service, country, d, upTo));
    const minutes = days.reduce((s, d) => s + d.minutes, 0), lost = days.reduce((s, d) => s + d.lost, 0);
    return { days, minutes, lost, shareBp: minutes === 0 ? null : Math.floor((minutes * 10000 - lost) / minutes) };
  }

  /** Tell me about this: a service, a country or one incident, by a free way only. */
  follow(account: string, scope: StFollow["scope"], id: string, channel: string, since = 0): StRes {
    if (!(STATUS.follow.channels as readonly string[]).includes(channel)) return { ok: false, why: "channel" };
    if (!(STATUS.follow.scopes as readonly string[]).includes(scope) || id === "") return { ok: false, why: "missing" };
    if (scope === "service" && !this.known([id])) return { ok: false, why: "missing" };
    if (scope === "incident" && !this.incidents.some((i) => i.id === id && this.shown(i))) return { ok: false, why: "missing" };
    const mine = this.follows.filter((f) => f.account === account);
    if (mine.some((f) => f.scope === scope && f.id === id)) return { ok: false, why: "twice" };
    if (mine.length >= STATUS.follow.max_per_account) return { ok: false, why: "many" };
    this.follows.push({ account, scope, id, channel: channel as StChannel, since });
    return { ok: true };
  }
  unfollow(account: string, scope: StFollow["scope"], id: string): boolean {
    const k = this.follows.findIndex((f) => f.account === account && f.scope === scope && f.id === id);
    if (k < 0) return false;
    this.follows.splice(k, 1); return true;
  }
  isFollowing(account: string, scope: StFollow["scope"], id: string): boolean { return this.follows.some((f) => f.account === account && f.scope === scope && f.id === id); }
  /** Who is told of an incident's updates, each account once with the way of its first matching choice. Nobody for an unconfirmed one. */
  toldOf(id: string): { account: string; channel: StChannel }[] {
    const i = this.find(id);
    return !i || !this.shown(i) ? [] : this.followersOf(i, Infinity);
  }
  /** Each account that follows this, once, with the way of its first matching choice; only those who followed by that minute. */
  private followersOf(x: { id: string; services: readonly string[]; countries: readonly string[] }, by: number): { account: string; channel: StChannel }[] {
    const out = new Map<string, StChannel>();
    for (const f of this.follows) {
      const hit = (f.since ?? 0) <= by && (f.scope === "incident" ? f.id === x.id : f.scope === "service" ? x.services.includes(f.id) : x.countries.length === 0 || x.countries.includes(f.id));
      if (hit && !out.has(f.account)) out.set(f.account, f.channel);
    }
    return [...out].map(([account, channel]) => ({ account, channel }));
  }
  /** What is still to be told by a minute, each thing once per account: every dated step of a confirmed incident, What happened, and
   *  planned work announced, a day ahead, begun and ended. Someone who followed later is not sent what came before. */
  notices(at: number): StNotice[] {
    const out: StNotice[] = [];
    const tell = (x: { id: string; services: readonly string[]; countries: readonly string[] }, what: string, when: number, mark = what): void => {
      if (when > at) return;
      for (const f of this.followersOf(x, when)) { const k = `${f.account}|${x.id}|${mark}`; if (!this.sent.has(k)) { this.sent.add(k); out.push({ ...f, message: "incident_notice", about: x.id, what, at: when }); } }
    };
    for (const i of this.incidents) if (this.shown(i)) {
      i.updates.forEach((u, k) => { if (u.step !== "suggested" && u.step !== "dismissed") tell(i, u.step, u.at, `${k}`); });
      if (i.review) tell(i, "what_happened", i.review.at);
    }
    for (const p of this.planned) {
      tell(p, "announced", p.announced);
      if (p.begun === null && this.remindDue(at).includes(p) && p.from - p.announced > STATUS.planned.remind_minutes) tell(p, "reminder", p.from - STATUS.planned.remind_minutes);
      if (p.begun !== null) tell(p, "begun", p.begun);
      if (p.ended !== null) tell(p, "ended", p.ended);
    }
    return out;
  }

  /** Minutes an incident spent in a major state. */
  majorMinutes(i: StIncident, upTo: number): number { return i.spans.reduce((s, sp) => s + ((STATUS.review.major_states as readonly string[]).includes(sp.state) ? Math.max(0, (sp.to ?? upTo) - sp.from) : 0), 0); }
  /** Resolved major incidents still without What happened, with the minute it is due. */
  reviewDue(at: number): { id: string; due: number; overdue: boolean }[] {
    return this.incidents.filter((i) => this.shown(i) && i.step === "resolved" && i.review === null && this.majorMinutes(i, at) >= STATUS.review.major_minutes)
      .map((i) => { const due = (i.to ?? at) + STATUS.review.publish_within_days * STL_DAY; return { id: i.id, due, overdue: at > due }; });
  }
  /** What happened: all four parts, by a person with the right, only once the incident is resolved. */
  review(who: string, id: string, parts: { cause: string; effect: string; done: string; changes: string }, at: number): StRes {
    const i = this.find(id);
    if (!this.can(who, "review")) return { ok: false, why: "role" };
    if (!i || !this.shown(i)) return { ok: false, why: "missing" };
    if (i.step !== "resolved" || !stWhole(at) || at < (i.to ?? 0)) return { ok: false, why: "move" };
    if (STATUS.review.parts.some((p) => parts[p].trim() === "")) return { ok: false, why: "parts" };
    i.review = { at, by: who, cause: parts.cause.trim(), effect: parts.effect.trim(), done: parts.done.trim(), changes: parts.changes.trim() };
    return { ok: true, id };
  }

  /** The status line inside a service: only what touches this person's services and country, and nothing when all is normal. */
  line(services: readonly string[], country: string, at: number): StLine[] {
    const out: StLine[] = [];
    for (const s of services) {
      const state = this.stateOf(s, country, at);
      if (state === "normal") continue;
      const inc = this.incidents.filter((i) => this.shown(i) && this.covers(i, s, country) && i.spans.some((sp) => sp.from <= at && (sp.to === null || at < sp.to)))
        .sort((a, b) => stRank(b.spans[b.spans.length - 1]!.state) - stRank(a.spans[a.spans.length - 1]!.state))[0];
      out.push({ service: s, state, kind: inc?.kind ?? null, works: inc ? stWorks(inc.kind, inc.partner) : ["offline", "cash"] });
    }
    return out;
  }
}
