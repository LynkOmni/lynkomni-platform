/** LynkCheck's staff review desk (catalog/check-desk.v1.json; build section 12, table 117.16): who gets which case, two people for the
 *  sensitive ones, the hidden second look, training first, and the figures. The same as core/check_desk.py, held to
 *  contract/vectors/check-desk.v1.json. Times are whole minutes since 1970. "" is done; anything else says why not. */
import { CHECK_DESK } from "./checkdesk.generated.js";

const CDR = CHECK_DESK;
export type CdTopic = keyof typeof CDR.topics;
export type CdOutcome = keyof typeof CDR.outcomes;
export interface CdLook { who: string; outcome: CdOutcome; reason: string; words: string; at: number }
export interface CdCase { id: string; topic: CdTopic; service: string; signs: Record<string, number>; at: number; due: number; state: "waiting" | "held" | "asked" | "closed"; need: number; lead: boolean; holder: string; held: number; asked: number; paused: number;
  not_for: string[]; looks: CdLook[]; outcome: CdOutcome | ""; closed: number; second: "no" | "open" | "done"; changed: boolean }
export interface CdBoard { topics: Record<string, number>; late: number; asked: number; lead: number; again: { all: number; same: number } | null; people: Record<string, number> }
export const cdMay = (role: string, what: keyof typeof CDR.roles): boolean => (CDR.roles[what] as readonly string[]).includes(role);
export const cdTicks = (topic: CdTopic): readonly string[] => CDR.topics[topic].ticks;
export const cdReasons = (o: CdOutcome): readonly string[] => CDR.outcomes[o];

export class CheckDesk {
  readonly cases = new Map<string, CdCase>();
  readonly trained = new Map<string, boolean[]>();
  /** people: who works here, with their role. again: decides the hidden second look (the cloud's own draw in real use). */
  constructor(readonly people: Readonly<Record<string, string>>, private readonly again: (id: string) => boolean = () => false) {}

  train(who: string, right: boolean): boolean { this.trained.set(who, [...(this.trained.get(who) ?? []), right]); return this.ready(who); }
  ready(who: string): boolean { const t = (this.trained.get(who) ?? []).slice(-CDR.training.cases); return t.length === CDR.training.cases && t.filter(Boolean).length >= CDR.training.right; }

  open(id: string, topic: string, service: string, signs: Record<string, number>, at: number, notFor: readonly string[] = []): string {
    const t = (CDR.topics as Record<string, { hours: number; people: number; signs: readonly string[] }>)[topic]; if (!t || this.cases.has(id)) return "case";
    if (Object.keys(signs).length === 0 || Object.keys(signs).some((s) => !t.signs.includes(s))) return "sign";
    this.cases.set(id, { id, topic: topic as CdTopic, service, signs: { ...signs }, at, due: at + t.hours * 60, state: "waiting", need: t.people, lead: false, holder: "", held: 0, asked: 0, paused: 0, not_for: [...new Set(notFor)].sort(), looks: [], outcome: "", closed: 0, second: "no", changed: false });
    return "";
  }
  private can(who: string, x: CdCase): boolean { return !(x.lead && !cdMay(this.people[who] ?? "", "lead")) && !x.not_for.includes(who) && x.looks.every((k) => k.who !== who); }
  /** A case held too long goes back, with nothing decided. */
  giveBack(at: number): void { for (const x of this.cases.values()) if (x.state === "held" && at >= x.held + CDR.hold_minutes) { x.state = "waiting"; x.holder = ""; } }
  doneToday(who: string, at: number): number { const day = Math.floor(at / 1440); let n = 0; for (const x of this.cases.values()) for (const k of x.looks) if (k.who === who && Math.floor(k.at / 1440) === day) n += 1; return n; }
  /** The one case this person looks at now. */
  next(who: string, at: number): [string, string] {
    this.giveBack(at); const role = this.people[who] ?? "", look = cdMay(role, "look"); if (!look && !cdMay(role, "lead")) return ["", "role"];
    for (const x of this.cases.values()) if (x.state === "held" && x.holder === who) return [x.id, ""];
    if (look && !this.ready(who)) return ["", "training"]; if (this.doneToday(who, at) >= CDR.day_limit) return ["", "limit"];
    const x = [...this.cases.values()].filter((c) => c.state === "waiting" && this.can(who, c) && (c.lead || look)).sort((a, b) => a.due - b.due || (a.id < b.id ? -1 : 1))[0]; if (!x) return ["", "none"];
    x.state = "held"; x.holder = who; x.held = at; return [x.id, ""];
  }
  private mine(who: string, id: string, at: number): CdCase | null { this.giveBack(at); const x = this.cases.get(id); return x && x.state === "held" && x.holder === who ? x : null; }
  /** I know this person: someone else looks, and no reason is asked. */
  know(who: string, id: string, at: number): string { const x = this.mine(who, id, at); if (!x) return "case"; x.not_for = [...new Set([...x.not_for, who])].sort(); x.state = "waiting"; x.holder = ""; return ""; }
  /** Asks the person or the source for more. The clock stops until the answer comes. */
  ask(who: string, id: string, at: number): string { const x = this.mine(who, id, at); if (!x) return "case"; if (x.second === "open") return "second"; x.state = "asked"; x.asked = at; x.holder = ""; return ""; }
  answered(id: string, at: number): string { const x = this.cases.get(id); if (!x || x.state !== "asked") return "case"; x.due += at - x.asked; x.paused += at - x.asked; x.state = "waiting"; return ""; }
  /** "" when it is decided, "more" when another person looks next, or why it was refused. */
  decide(who: string, id: string, outcome: string, reason: string, words: string, ticks: readonly string[], at: number): string {
    const x = this.mine(who, id, at); if (!x) return "case"; if (!(outcome in CDR.outcomes)) return "outcome"; const o = outcome as CdOutcome;
    if (cdTicks(x.topic).some((k) => !ticks.includes(k))) return "ticks"; if (!cdReasons(o).includes(reason)) return "reason"; if (words.trim() === "") return "words";
    x.looks.push({ who, outcome: o, reason, words: words.trim(), at }); x.holder = "";
    if (x.second === "open") {
      if (o !== x.outcome && !x.lead) { x.state = "waiting"; x.lead = true; return "more"; }
      x.changed = o !== x.outcome; x.state = "closed"; x.second = "done"; x.outcome = o; return "";
    }
    if (!x.lead) {
      if (x.looks.length < x.need) { x.state = "waiting"; return "more"; }
      if (new Set(x.looks.map((k) => k.outcome)).size > 1) { x.state = "waiting"; x.lead = true; return "more"; }
    }
    x.state = "closed"; x.outcome = o; x.closed = at;
    if (x.need === 1 && !x.lead && this.again(x.id)) { x.state = "waiting"; x.second = "open"; x.due = at + CDR.again.hours * 60; }
    return "";
  }
  /** Cases decided between two moments, and how many of them by their day. */
  inTime(since: number, until: number): { good: number; all: number } {
    const xs = [...this.cases.values()].filter((x) => x.closed && since <= x.closed && x.closed < until);
    return { good: xs.filter((x) => x.closed <= x.at + CDR.topics[x.topic].hours * 60 + x.paused).length, all: xs.length };
  }
  board(at: number): CdBoard {
    const all = [...this.cases.values()], live = all.filter((x) => x.state !== "closed" && x.second !== "open"), seen = all.filter((x) => x.second === "done");
    return { topics: Object.fromEntries(Object.keys(CDR.topics).map((t) => [t, live.filter((x) => x.topic === t).length])), late: live.filter((x) => x.state !== "asked" && at > x.due).length, asked: live.filter((x) => x.state === "asked").length, lead: live.filter((x) => x.lead).length,
      again: seen.length >= CDR.again.min_group ? { all: seen.length, same: seen.filter((x) => !x.changed).length } : null, people: Object.fromEntries(Object.keys(this.people).sort().filter((p) => cdMay(this.people[p]!, "look")).map((p) => [p, this.doneToday(p, at)])) };
  }
}
