/** LynkChat's phone lines (CHAT 37; rules in catalog/chat-world.v1.json team.lines): the port of core/chat_lines.py. Who may answer which
 *  line, one fair waiting order, a call back that keeps its place, and voicemail by itself when nobody can answer. A caller is only the
 *  reference of their conversation. Times are whole seconds since 1970 (UTC). */
import type { BizCalendar } from "./bizcal.js";
import { CHAT_WORLD } from "./chatworld.generated.js";

const LN = CHAT_WORLD.team.lines;
export type LnHow = (typeof LN.ends)[number];
export interface PhoneLine { name: string; cal: BizCalendar; people: string[]; most: number; urgent: boolean }
export interface LinePerson { on: boolean; since: number; call: string | null; rest: number; missed: number }
export interface LineCall { id: string; line: string; who: string; ref: string; came: number; at: number; state: "waiting" | "ringing" | "talking" | "ended"; to: string | null; rang: number; tried: string[]; began: number | null; ended: number | null; how: LnHow | ""; why: string; back: boolean; tries: number; next: number }
export interface LineReport { calls: number; answered: number; left: number; voicemail: number; not_reached: number; open: number; longest_wait: number; in_time: number }

/** Is this second inside the line's hours, on the place's own clock? */
export function lineOpen(cal: BizCalendar, at: number): boolean {
  const m = Math.floor(at / 60); let off = cal.offset; for (const c of cal.changes ?? []) if (m >= c.from) off = c.offset;
  const day = Math.floor((m + off) / 1440), minute = m + off - day * 1440;
  return cal.days.includes((((day + 3) % 7) + 7) % 7 + 1) && !cal.holidays.includes(new Date(day * 86_400_000).toISOString().slice(0, 10)) && cal.open <= minute && minute < cal.close;
}

export class PhoneLines {
  lines = new Map<string, PhoneLine>(); people = new Map<string, LinePerson>(); calls: LineCall[] = []; private row = 0; private n = 0;
  line(id: string, name: string, cal: BizCalendar, people: readonly string[], most: number, urgent = false): string {
    if (!name.trim()) return "empty"; if (!people.length) return "people"; if (!Number.isInteger(most) || most < 1 || most > LN.waiting_max) return "most";
    this.lines.set(id, { name: name.trim(), cal, people: [...new Set(people)].sort(), most, urgent }); return "";
  }
  sign(who: string, on: boolean, at: number): string {
    if (![...this.lines.values()].some((x) => x.people.includes(who))) return "missing";
    const p = this.people.get(who) ?? { on: false, since: at, call: null, rest: 0, missed: 0 }; this.people.set(who, p); if (!on && p.call !== null) return "busy";
    if (on !== p.on) Object.assign(p, { on, since: at, missed: 0, rest: 0 }); return "";
  }
  here(line: string): string[] { return this.lines.get(line)!.people.filter((w) => this.people.get(w)?.on); }
  call(id: string): LineCall | undefined { return this.calls.find((c) => c.id === id); }
  /** What the caller hears first: wait, or voicemail with its reason (closed, nobody, full). The same call told twice is one call. */
  come(line: string, who: string, ref: string, at: number): { id?: string; go: "wait" | "voicemail" | "missing"; why?: string } {
    const x = this.lines.get(line); if (!x || !who || !ref) return { go: "missing" }; const old = this.calls.find((c) => c.ref === ref); if (old) return { id: old.id, go: old.how === "voicemail" ? "voicemail" : "wait", why: old.why };
    const mine = this.calls.filter((c) => c.line === line && c.who === who), kept = mine.find((c) => c.state === "waiting"), shut = !lineOpen(x.cal, at) ? "closed" : !this.here(line).length ? "nobody" : ""; if (kept && shut) return { id: kept.id, go: "voicemail", why: shut }; if (kept) { Object.assign(kept, { ref, back: false, next: 0 }); return { id: kept.id, go: "wait", why: "" }; }
    const lost = [...mine].reverse().find((c) => c.how === "left" && at - c.ended! <= LN.keep_place_s), why = shut || (this.waiting(line).length >= x.most ? "full" : "");
    const c: LineCall = { id: `pc-${++this.n}`, line, who, ref, came: lost && !why ? lost.came : at, at, state: why ? "ended" : "waiting", to: null, rang: 0, tried: [], began: null, ended: why ? at : null, how: why ? "voicemail" : "", why, back: false, tries: 0, next: 0 };
    this.calls.push(c); return { id: c.id, go: why ? "voicemail" : "wait", why };
  }
  private isUrgent(c: LineCall): boolean { return this.lines.get(c.line)!.urgent; }
  /** Who came first stands first; urgent lines go before the others. */
  waiting(line?: string): LineCall[] { return this.calls.filter((c) => c.state === "waiting" && (line === undefined || c.line === line)).sort((a, b) => Number(this.isUrgent(b)) - Number(this.isUrgent(a)) || a.came - b.came || Number(a.id.slice(3)) - Number(b.id.slice(3))); }
  /** 1 is next; 0 for a call that does not wait. */
  place(id: string): number { const c = this.call(id); return c?.state === "waiting" ? this.waiting(c.line).indexOf(c) + 1 : 0; }
  /** Whole minutes to wait, always shown as about; null while there is too little to go by. */
  about(id: string): number | null {
    const c = this.call(id), p = this.place(id); if (!c || !p) return null; const done = this.calls.filter((x) => x.line === c.line && x.how === "answered").map((x) => x.ended! - x.began!).slice(-LN.about_from_last), here = this.here(c.line).length;
    return done.length < LN.about_after_calls || !here ? null : Math.max(1, Math.ceil(((done.reduce((s, x) => s + x, 0) + done.length * LN.wrap_s) * p) / (done.length * here * 60)));
  }
  /** Rings nobody took go on, a line with nobody left lets its callers leave a message, and every free person gets the call that is theirs. */
  tick(at: number): [string, string][] {
    for (const c of this.calls) if (c.state === "ringing" && at - c.rang >= LN.ring_s) { const p = this.people.get(c.to!)!; p.missed++; p.call = null; if (p.missed >= LN.missed_then_away) Object.assign(p, { on: false, since: at }); Object.assign(c, { state: "waiting", to: null }); }
    for (const c of this.calls) if (c.state === "waiting" && !c.back && !this.here(c.line).length) Object.assign(c, { state: "ended", ended: at, how: "voicemail", why: "nobody" });
    const out: [string, string][] = [], free = [...this.people].filter(([, p]) => p.on && p.call === null && p.rest <= at).sort(([a, p], [b, q]) => p.since - q.since || (a < b ? -1 : 1));
    for (const [w, p] of free) {
      let mine = this.waiting().filter((c) => this.lines.get(c.line)!.people.includes(w) && c.next <= at); for (const c of mine) if (this.here(c.line).every((x) => c.tried.includes(x))) c.tried = [];
      mine = mine.filter((c) => !c.tried.includes(w)); if (!mine.length) continue; const plain = mine.find((c) => !this.isUrgent(c)), c = plain && this.row >= LN.urgent_in_a_row ? plain : mine[0]!;
      this.row = this.isUrgent(c) ? this.row + 1 : 0; Object.assign(c, { state: "ringing", to: w, rang: at }); c.tried.push(w); p.call = c.id; out.push([c.id, w]);
    }
    return out;
  }
  answer(id: string, who: string, at: number): string { const c = this.call(id); if (c?.state !== "ringing" || c.to !== who) return "missing"; Object.assign(c, { state: "talking", began: at }); this.people.get(who)!.missed = 0; return ""; }
  private free(c: LineCall, at: number, rest: number): void { if (c.to) Object.assign(this.people.get(c.to)!, { call: null, since: at, rest: at + rest }); }
  /** The caller hangs up, or the talk is over. Someone who still waited may call again soon and keeps the place. */
  end(id: string, at: number): string { const c = this.call(id); if (!c || c.state === "ended" || (c.back && c.state === "waiting")) return "missing"; const talked = c.state === "talking"; this.free(c, at, talked ? LN.wrap_s : 0); Object.assign(c, { state: "ended", ended: at, how: talked ? "answered" : "left" }); return ""; }
  /** The notes are written: the next call may come. */
  ready(who: string, at: number): string { const p = this.people.get(who); if (!p?.on || p.call !== null) return "missing"; p.rest = Math.min(p.rest, at); return ""; }
  /** Hang up without losing the place: the shop calls when the turn comes. */
  askBack(id: string): string { const c = this.call(id); if (c?.state !== "waiting" || c.back) return "missing"; c.back = true; return ""; }
  /** The shop called back and nobody picked up: once more later, then the person can call again themselves. */
  noReply(id: string, at: number): string { const c = this.call(id); if (c?.state !== "talking" || !c.back) return "missing"; this.free(c, at, 0); c.tries++; Object.assign(c, c.tries >= LN.back_tries ? { state: "ended", ended: at, how: "not_reached" } : { state: "waiting", to: null, began: null, tried: [], next: at + LN.back_again_s }); return ""; }
  /** A caller who waits chooses to leave a voice message. */
  message(id: string, at: number): string { const c = this.call(id); if (c?.state !== "waiting") return "missing"; Object.assign(c, { state: "ended", ended: at, how: "voicemail", why: "chosen" }); return ""; }
  /** What happened to every call that came in this time: each stands in exactly one column. */
  report(line: string, since: number, to: number): LineReport {
    const got = this.calls.filter((c) => c.line === line && c.at >= since && c.at < to), n = (h: LnHow): number => got.filter((c) => c.how === h).length, waits = got.filter((c) => c.how === "answered" && !c.back).map((c) => c.began! - c.at);
    return { calls: got.length, answered: n("answered"), left: n("left"), voicemail: n("voicemail"), not_reached: n("not_reached"), open: got.filter((c) => c.state !== "ended").length, longest_wait: Math.max(0, ...waits), in_time: waits.filter((w) => w <= LN.in_time_s).length };
  }
}
