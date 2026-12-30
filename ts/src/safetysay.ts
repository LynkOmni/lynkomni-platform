/** LynkSentry's messages, who is on duty and drills (section 7B; rules in catalog/protection.v1.json say, duty and drill), on
 *  LiveSentry. A message goes to everyone or to chosen places. Only totals come back: a phone answers with the number of its slip,
 *  and nothing says whose slip that was. It brings in no other service: who works where, their language and LynkHR's shifts are handed in. */
import { GUARDING } from "./guarding.generated.js";
import type { LiveSentry, SnRes } from "./sentrylive.js";

const SFY = GUARDING.say, SFY_DUTY = GUARDING.duty, SFY_DRILL = GUARDING.drill;
export type SyFor = (typeof SFY.for_kinds)[number];
export type SyWay = (typeof SFY.ways)[number];
export interface SyWords { text: string; answers: string[] }
/** A text written ahead, in as many languages as somebody wrote it in; `main` is read by whoever has none of them. */
export interface SyText { id: string; name: string; kind: SyFor; version: number; main: string; words: Record<string, SyWords>; by: string; state: "draft" | "checked" | "replaced"; checked_by: string | null }
/** Empty `places`: everyone. `paid`: text messages and calls may be used after the free ways. `every`: practice on these days of the week (0 is Sunday). */
export interface SyPlan { places: string[]; practice: boolean; screens: boolean; paid: boolean; at: number | null; every: number[] }
export interface SyMsg { id: string; t: number; by: string; main: string; words: Record<string, SyWords>; places: string[]; practice: boolean; screens: boolean; paid: boolean; asked: number; took: Record<SyWay, number>; rounds: number; last: number; ended: number | null; counted: SyCount | null }
export interface SyCount { asked: number; reached: number; read: number; answers: number[] }
export interface SyLater { id: string; by: string; main: string; words: Record<string, SyWords>; plan: SyPlan; next: number; missed: number }
export interface SyDuty { id: string; who: string; from: number; to: number; source: "here" | "lynkhr" }
export interface SyDrill { id: string; place: string; by: string; started: number; expected: number; out: number; done: number | null; kept: boolean }

const sfyNo = (why: string): SnRes => ({ ok: false, why });
/** What a phone gets: the words in its person's language, whether it is practice, and the slip its answer goes with. Sent again there is
 *  no new slip: the phone answers with the one it has, and stays quiet when its person answered already. */
export interface SyGive { person: string; way: SyWay; message: SyMsg; words: SyWords; slip: string; again: boolean }

export class LiveSafetySay {
  texts: SyText[] = []; sent: SyMsg[] = []; later: SyLater[] = []; duties: SyDuty[] = []; drills: SyDrill[] = []; every: Record<string, number> = {};
  /** Slips by message: what came back with each, and never whose it was. */
  private slips = new Map<string, Map<string, { read: boolean; answer: number | null }>>();
  /** Phones that took the message no way yet; forgotten as soon as one did or the message ends. */
  private waiting = new Map<string, { person: string; way: number; t: number }[]>();
  /** The day of the week where the business is; 0 is Sunday. */
  weekday: (t: number) => number = (t) => new Date(t * 1000).getUTCDay();
  private n = 0;
  /** `give` hands the message to a phone and says whether that way took it. */
  constructor(public desk: LiveSentry, public places: () => Record<string, readonly string[]>, public language: (person: string) => string = () => "en",
    public give: (g: SyGive) => boolean = () => true,
    private slip: () => string = () => { const b = new Uint8Array(16); globalThis.crypto.getRandomValues(b); return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); }) {
    desk.first = () => this.on(this.desk.now()).map((d) => d.who);
  }
  private may(who: string, list: readonly string[]): boolean { return list.includes(this.desk.people.find((p) => p.id === who)?.role ?? ""); }
  private bad(words: Record<string, SyWords>, main: string): string | null {
    if (!words[main]?.text.trim()) return "text_missing";
    const n = words[main]!.answers.length; if (n && (n < SFY.answers[0] || n > SFY.answers[1])) return "answers";
    for (const w of Object.values(words)) {
      if (!w.text.trim()) return "text_missing"; if (w.text.length > SFY.text_max) return "text_long";
      if (w.answers.length !== n) return "answers_differ"; if (w.answers.some((a) => !a.trim() || a.length > SFY.answer_max) || new Set(w.answers.map((a) => a.trim().toLowerCase())).size !== n) return "answers";
    }
    return null;
  }

  // ---- texts written ahead ----
  write(by: string, o: { name: string; kind: SyFor; main: string; words: Record<string, SyWords> }): SnRes {
    if (!this.may(by, SFY.write)) return sfyNo("not_allowed"); const name = o.name.trim(); if (!name || name.length > SFY.name_max) return sfyNo("name_missing");
    const bad = this.bad(o.words, o.main); if (bad) return sfyNo(bad); const id = `x${++this.n}`;
    this.texts.push({ id, name, kind: o.kind, version: 1 + Math.max(0, ...this.texts.filter((x) => x.name === name).map((x) => x.version)), main: o.main, words: structuredClone(o.words), by, state: "draft", checked_by: null }); return { ok: true, id };
  }
  /** Somebody else checks it. The version before it is replaced; what was sent with it stays as it was. */
  check(by: string, id: string): SnRes {
    const x = this.texts.find((y) => y.id === id); if (!x || x.state !== "draft") return sfyNo("no_draft"); if (!this.may(by, SFY.check)) return sfyNo("not_allowed"); if (x.by === by) return sfyNo("own_work");
    for (const y of this.texts) if (y.name === x.name && y.state === "checked") y.state = "replaced"; x.state = "checked"; x.checked_by = by; return { ok: true, id };
  }
  /** Languages people read here that a text is not written in yet. */
  unwritten(id: string): string[] { const x = this.texts.find((y) => y.id === id); return x ? [...new Set(this.who([]).map((p) => this.language(p)))].filter((l) => !x.words[l]).sort() : []; }

  // ---- sending ----
  who(places: readonly string[]): string[] { const all = this.places(); return [...new Set((places.length ? places : Object.keys(all)).flatMap((p) => all[p] ?? []))]; }
  /** Now, at a time, or as practice again on set days. `use` is a checked text's id, or the words typed now. */
  send(by: string, use: string | { main: string; words: Record<string, SyWords> }, plan: SyPlan): SnRes {
    const x = typeof use === "string" ? this.texts.find((y) => y.id === use && y.state === "checked") : null; if (typeof use === "string" && !x) return sfyNo("not_checked");
    if (!this.may(by, x ? SFY.send_ready : SFY.send)) return sfyNo("not_allowed"); const w = x ?? (use as { main: string; words: Record<string, SyWords> }), bad = this.bad(w.words, w.main); if (bad) return sfyNo(bad);
    if (!this.who(plan.places).length) return sfyNo("nobody"); if (plan.every.length && !plan.practice) return sfyNo("only_practice"); if (plan.every.length && plan.at === null) return sfyNo("time_missing");
    if (plan.every.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return sfyNo("days"); const now = this.desk.now();
    if (plan.at === null) return this.go(by, w, plan, now); if (plan.at <= now || plan.at > now + SFY.ahead_days * 86_400) return sfyNo("time");
    const id = `l${++this.n}`; this.later.push({ id, by, main: w.main, words: structuredClone(w.words), plan: { ...plan, places: [...plan.places], every: [...plan.every] }, next: plan.at, missed: 0 }); return { ok: true, id };
  }
  /** Takes back what has not gone yet. */
  cancel(by: string, id: string): SnRes { if (!this.may(by, SFY.send)) return sfyNo("not_allowed"); const n = this.later.length; this.later = this.later.filter((x) => x.id !== id); return n > this.later.length ? { ok: true, id } : sfyNo("not_there"); }
  private go(by: string, w: { main: string; words: Record<string, SyWords> }, plan: SyPlan, now: number): SnRes {
    const people = this.who(plan.places), id = `m${++this.n}`, took = Object.fromEntries(SFY.ways.map((x) => [x, 0])) as Record<SyWay, number>;
    const m: SyMsg = { id, t: now, by, main: w.main, words: structuredClone(w.words), places: [...plan.places], practice: plan.practice, screens: plan.screens, paid: plan.paid, asked: people.length, took, rounds: 1, last: now, ended: null, counted: null };
    this.sent.push(m); this.slips.set(id, new Map()); const left: { person: string; way: number; t: number }[] = []; for (const p of people) if (!this.try(m, p, 0, false)) left.push({ person: p, way: 0, t: now }); this.waiting.set(id, left); return { ok: true, id };
  }
  private try(m: SyMsg, person: string, way: number, again: boolean): boolean {
    const slip = again ? "" : this.slip(), w = SFY.ways[way]!, words = m.words[this.language(person)] ?? m.words[m.main]!; if (!this.give({ person, way: w, message: m, words, slip, again })) return false;
    if (!again) { m.took[w]++; this.slips.get(m.id)!.set(slip, { read: false, answer: null }); } return true;
  }
  /** A phone says its message was read, or gives an answer; an answer may change. */
  back(id: string, slip: string, answer: number | null = null): SnRes {
    const m = this.sent.find((x) => x.id === id), s = this.slips.get(id)?.get(slip); if (!m || m.ended !== null || !s) return sfyNo("not_open"); if (answer !== null && !(Number.isInteger(answer) && answer >= 0 && answer < m.words[m.main]!.answers.length)) return sfyNo("answers");
    s.read = true; if (answer !== null) s.answer = answer; return { ok: true };
  }
  count(id: string): SyCount | null {
    const m = this.sent.find((x) => x.id === id); if (!m) return null; if (m.counted) return m.counted; const s = [...(this.slips.get(id)?.values() ?? [])];
    return { asked: m.asked, reached: SFY.ways.reduce((n, w) => n + m.took[w], 0), read: s.filter((x) => x.read).length, answers: m.words[m.main]!.answers.map((_, i) => s.filter((x) => x.answer === i).length) };
  }
  /** Sends it again to everyone; the phone of whoever answered stays quiet by itself, so nobody has to know who that was. */
  again(by: string, id: string): SnRes {
    const m = this.sent.find((x) => x.id === id), now = this.desk.now(); if (!m || m.ended !== null) return sfyNo("not_open"); if (!this.may(by, SFY.send_ready)) return sfyNo("not_allowed"); if (m.rounds > SFY.rounds_max) return sfyNo("often"); if (now - m.last < SFY.again_s) return sfyNo("wait");
    m.rounds++; m.last = now; const left = this.waiting.get(id) ?? [], stay: typeof left = [];
    for (const p of this.who(m.places)) { const x = left.find((y) => y.person === p); if (!x) this.try(m, p, 0, true); else if (!this.try(m, p, 0, false)) stay.push(x); } this.waiting.set(id, stay); return { ok: true, id };
  }
  end(by: string, id: string): SnRes { const m = this.sent.find((x) => x.id === id); if (!m || m.ended !== null) return sfyNo("not_open"); if (!this.may(by, SFY.send_ready)) return sfyNo("not_allowed"); this.close(m); return { ok: true, id }; }
  private close(m: SyMsg): void { m.ended = this.desk.now(); m.counted = this.count(m.id); this.slips.delete(m.id); this.waiting.delete(m.id); }
  /** What the screens in a place show now, the newest first; practice says so there too. */
  onScreens(place: string): SyMsg[] { const now = this.desk.now(); return this.sent.filter((m) => m.screens && m.ended === null && now - m.t < SFY.screen_s && (!m.places.length || m.places.includes(place))).reverse(); }
  /** The clock: what is due leaves, the next way is tried, and old words go. Returns how many messages left. */
  tick(): number {
    const now = this.desk.now(); let went = 0;
    for (const l of [...this.later]) {
      if (l.next > now) continue; if (now - l.next <= SFY.late_s && this.go(l.by, l, l.plan, now).ok) went++; else l.missed++;
      if (l.plan.every.length) { l.next += 86_400; while (l.next <= now || !l.plan.every.includes(this.weekday(l.next))) l.next += 86_400; } else if (!l.missed) this.later = this.later.filter((x) => x !== l); else l.next = Number.MAX_SAFE_INTEGER;
    }
    for (const [id, left] of this.waiting) {
      const m = this.sent.find((x) => x.id === id)!, stay: typeof left = [];
      for (const x of left) { if (now - x.t < SFY.next_way_s) { stay.push(x); continue; } const next = x.way + 1, way = SFY.ways[next]; if (!way || (!m.paid && (SFY.paid_ways as readonly string[]).includes(way))) { stay.push(x); continue; } if (!this.try(m, x.person, next, false)) stay.push({ person: x.person, way: next, t: now }); }
      this.waiting.set(id, stay);
    }
    for (const m of this.sent) if (now - m.t >= SFY.keep_days * 86_400) { if (m.ended === null) this.close(m); m.words = { [m.main]: { text: "", answers: m.words[m.main]!.answers } }; }
    return went;
  }

  // ---- who is on duty ----
  addDuty(by: string, who: string, from: number, hours: number): SnRes {
    if (!this.may(by, SFY_DUTY.write)) return sfyNo("not_allowed"); if (!this.desk.people.some((p) => p.id === who)) return sfyNo("nobody"); if (!Number.isInteger(hours) || hours < SFY_DUTY.hours[0] || hours > SFY_DUTY.hours[1]) return sfyNo("hours"); if (!Number.isInteger(from)) return sfyNo("time_missing");
    const to = from + hours * 3600; if (this.duties.some((d) => d.who === who && d.from < to && from < d.to)) return sfyNo("twice"); const id = `d${++this.n}`; this.duties.push({ id, who, from, to, source: "here" }); return { ok: true, id };
  }
  /** LynkHR's shifts, taken as they stand; those taken before are replaced, never doubled. */
  fromHr(shifts: readonly { who: string; from: number; to: number }[]): number { this.duties = this.duties.filter((d) => d.source === "here"); const ok = shifts.filter((s) => s.to > s.from && this.desk.people.some((p) => p.id === s.who)); for (const s of ok) this.duties.push({ id: `d${++this.n}`, ...s, source: "lynkhr" }); return ok.length; }
  dropDuty(by: string, id: string): SnRes { if (!this.may(by, SFY_DUTY.write)) return sfyNo("not_allowed"); const n = this.duties.length; this.duties = this.duties.filter((d) => d.id !== id || d.source === "lynkhr"); return n > this.duties.length ? { ok: true, id } : sfyNo("not_there"); }
  on(t: number): SyDuty[] { return this.duties.filter((d) => d.from <= t && t < d.to).sort((a, b) => a.from - b.from || (a.id < b.id ? -1 : 1)); }
  /** The hours of the coming week with nobody on duty; none while nobody uses the list. */
  gaps(from = this.desk.now()): { from: number; to: number }[] {
    const end = from + SFY_DUTY.ahead_s, d = this.duties.filter((x) => x.to > from && x.from < end).sort((a, b) => a.from - b.from), out: { from: number; to: number }[] = []; if (!this.duties.length) return out;
    let at = from; for (const x of d) { if (x.from > at) out.push({ from: at, to: x.from }); at = Math.max(at, x.to); } if (at < end) out.push({ from: at, to: end }); return out;
  }

  // ---- drills ----
  startDrill(by: string, place: string, expected: number, use?: string): SnRes {
    if (!this.may(by, SFY_DRILL.lead)) return sfyNo("not_allowed"); if (!this.places()[place]) return sfyNo("place_missing"); if (!Number.isInteger(expected) || expected < 1 || expected > SFY_DRILL.people_max) return sfyNo("people"); if (this.drills.some((d) => d.place === place && d.done === null)) return sfyNo("running");
    if (use) { const r = this.send(by, use, { places: [place], practice: true, screens: true, paid: false, at: null, every: [] }); if (!r.ok) return r; }
    const id = `r${++this.n}`; this.drills.push({ id, place, by, started: this.desk.now(), expected, out: 0, done: null, kept: false }); return { ok: true, id };
  }
  /** How many are counted outside now; the drill is over when everybody is. */
  counted(by: string, id: string, out: number): SnRes {
    const d = this.drills.find((x) => x.id === id); if (!d || d.done !== null) return sfyNo("not_open"); if (!this.may(by, SFY.send_ready)) return sfyNo("not_allowed"); if (!Number.isInteger(out) || out < 0 || out > d.expected) return sfyNo("people");
    d.out = out; if (out === d.expected) { d.done = this.desk.now(); d.kept = true; } return { ok: true, id };
  }
  stopDrill(by: string, id: string): SnRes { const d = this.drills.find((x) => x.id === id); if (!d || d.done !== null) return sfyNo("not_open"); if (!this.may(by, SFY_DRILL.lead)) return sfyNo("not_allowed"); d.done = this.desk.now(); return { ok: true, id }; }
  /** Seconds this drill took, and the finished one before it in the same place. */
  took(id: string): { s: number; before: number | null } | null { const d = this.drills.find((x) => x.id === id); if (!d?.kept || d.done === null) return null; const b = this.drills.filter((x) => x.place === d.place && x.kept && x.started < d.started).at(-1); return { s: d.done - d.started, before: b ? b.done! - b.started : null }; }
  setEvery(by: string, place: string, days: number): SnRes { if (!this.may(by, SFY_DRILL.lead)) return sfyNo("not_allowed"); if (!this.places()[place]) return sfyNo("place_missing"); if (!Number.isInteger(days) || days < SFY_DRILL.every_days[0] || days > SFY_DRILL.every_days[1]) return sfyNo("days"); this.every[place] = days; return { ok: true }; }
  /** When the next drill of a place is due; null while no rhythm is set, 0 when there was none yet. */
  due(place: string): number | null { const e = this.every[place]; if (!e) return null; const last = this.drills.filter((d) => d.place === place && d.kept).at(-1); return last ? last.started + e * 86_400 : 0; }
}
