/** LynkSchool around the lessons (build section 9B; catalog/school.v1.json around): times with teachers that families choose themselves,
 *  clubs with a fair draw anybody can work out again, trips with a yes and quiet help with the cost, one calendar for the family, and
 *  what a learner sees for themself. Fees are a door handed in. No event carries a name. */
import { SCHOOL } from "./school.generated.js";
import type { LiveFees } from "./schoolfees.js";
import type { LiveSchool, ScRes } from "./schoollive.js";
import { scDayOk } from "./schoollive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SAR_RULES = SCHOOL.around, sarNo = (why: string): ScRes => ({ ok: false, why }), sarWhole = (n: number, lo: number, hi: number): boolean => Number.isInteger(n) && n >= lo && n <= hi, sarHash = (x: string): string => shaHex(sha256(shaUtf8(x)));
export const sarAdd = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export interface AgEvening { id: string; title: string; day: string; from: number; to: number; minutes: number; closes: string; classes: string[]; by: string; ok: string | null }
export interface AgTime { evening: string; teacher: string; at: number; learner: string; who: string; speaks: string }
export interface AgClub { id: string; name: string; leads: string; weekday: number; from: number; to: number; places: number; price: number; term: string; classes: string[]; closes: string; lock: string; word: string; opened: boolean; asks: { learner: string; who: string }[]; order: string[]; seats: { learner: string; state: "offered" | "in" | "no" | "left"; until: string }[]; here: Record<string, string[]> }
export interface AgTrip { id: string; title: string; text: string; from: string; to: string; price: number; classes: string[]; closes: string; by: string; ok: string | null; says: { learner: string; who: string; yes: boolean; help: boolean }[]; help: Record<string, { off: number; by: string }>; billed: string[] }
export interface AgEvent { id: string; title: string; day: string; to: string; from: number | null; classes: string[]; by: string; ok: string | null; closed: boolean }
export interface AgLine { kind: (typeof SAR_RULES.calendar.kinds)[number]; day: string; to: string; from: number | null; until: number | null; title: string; learner: string | null }
/** The order of a draw, worked out again by anybody from the opened word and who asked. */
export function sarOrder(club: string, word: string, learners: readonly string[]): string[] { return [...learners].map((l) => [sarHash(`${club}:${word}:${l}`), l] as const).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, l]) => l); }

export class LiveSchoolAround {
  evenings: AgEvening[] = []; times: AgTime[] = []; clubs: AgClub[] = []; trips: AgTrip[] = []; events: AgEvent[] = []; private n = 0;
  constructor(readonly school: LiveSchool, private fees: LiveFees | null = null, private random: () => string = () => shaHex(crypto.getRandomValues(new Uint8Array(16)))) {}
  private can(who: string, list: readonly string[] = SAR_RULES.set): boolean { return this.school.can(who, list); }
  speaks(who: string, learner: string): boolean { const l = this.school.learner(learner); return !!l && l.state === "enrolled" && (l.adult ? who === learner : this.school.guardians.some((g) => g.learner === learner && g.person === who && g.limit === "none")); }
  private forThem(classes: readonly string[], learner: string): boolean { const l = this.school.learner(learner); return !!l?.cls && l.state === "enrolled" && (!classes.length || classes.includes(l.cls)); }
  private classesOk(c: readonly string[]): boolean { return c.every((x) => !!this.school.cls(x)); }
  private mins(from: number, to: number): boolean { return sarWhole(from, 0, 1439) && sarWhole(to, 1, 1440) && to > from; }

  // ---- times with teachers ----
  addEvening(by: string, d: Omit<AgEvening, "id" | "by" | "ok">): ScRes {
    const E = SAR_RULES.evenings, day = this.school.today(); if (!this.can(by)) return sarNo("not_allowed"); if (!d.title.trim()) return sarNo("name"); if (!scDayOk(d.day) || !scDayOk(d.closes) || d.closes < day || d.closes > d.day || d.day > sarAdd(day, E.ahead_days)) return sarNo("days");
    if (!this.mins(d.from, d.to) || !sarWhole(d.minutes, E.minutes[0]!, E.minutes[1]!) || d.to - d.from < d.minutes) return sarNo("time"); if (!this.classesOk(d.classes)) return sarNo("class"); const id = `ev${++this.n}`; this.evenings.push({ ...d, title: d.title.trim(), id, by, ok: null }); return { ok: true, id };
  }
  okEvening(by: string, id: string): ScRes { return this.okOne(by, this.evenings.find((x) => x.id === id)); }
  private okOne(by: string, x: { by: string; ok: string | null } | undefined): ScRes { if (!this.can(by, SAR_RULES.approve)) return sarNo("not_allowed"); if (!x || x.ok) return sarNo("state"); if (x.by === by) return sarNo("own_work"); x.ok = by; return { ok: true }; }
  teachers(learner: string): string[] { const c = this.school.cls(this.school.learner(learner)?.cls ?? ""); return c ? [...new Set([c.teacher, ...c.subjects.map((s) => s.teacher)])] : []; }
  /** The free times of one teacher, in minutes of the day; who took the others is never told. */
  free(evening: string, teacher: string): number[] { const e = this.evenings.find((x) => x.id === evening); if (!e?.ok) return []; const out: number[] = []; for (let t = e.from; t + e.minutes <= e.to; t += e.minutes) if (!this.times.some((x) => x.evening === evening && x.teacher === teacher && x.at === t)) out.push(t); return out; }
  book(who: string, evening: string, learner: string, teacher: string, at: number, speaks = ""): ScRes {
    const e = this.evenings.find((x) => x.id === evening); if (!e?.ok || !this.speaks(who, learner) || !this.forThem(e.classes, learner)) return sarNo("not_allowed"); if (this.school.today() > e.closes) return sarNo("too_late"); if (!this.teachers(learner).includes(teacher)) return sarNo("teacher"); if (!this.free(evening, teacher).includes(at)) return sarNo("time_taken");
    const old = this.times.find((x) => x.evening === evening && x.learner === learner && x.teacher === teacher && x.who === who); if (this.times.some((x) => x !== old && x.evening === evening && x.who === who && x.at === at)) return sarNo("time_two");
    if (old) this.times = this.times.filter((x) => x !== old); this.times.push({ evening, teacher, at, learner, who, speaks: speaks.trim().slice(0, 40) }); return { ok: true };
  }
  unbook(who: string, evening: string, learner: string, teacher: string): ScRes { const x = this.times.find((y) => y.evening === evening && y.learner === learner && y.teacher === teacher && y.who === who); if (!x) return sarNo("not_allowed"); this.times = this.times.filter((y) => y !== x); return { ok: true }; }
  mine(who: string, evening: string): AgTime[] { return this.times.filter((x) => x.who === who && x.evening === evening).sort((a, b) => a.at - b.at); }
  /** A teacher's own list; the office sees everybody's. */
  listFor(who: string, evening: string): AgTime[] { return this.times.filter((x) => x.evening === evening && (this.can(who) || x.teacher === who)).sort((a, b) => a.at - b.at || (a.teacher < b.teacher ? -1 : 1)); }

  // ---- clubs ----
  addClub(by: string, d: Pick<AgClub, "name" | "leads" | "weekday" | "from" | "to" | "places" | "price" | "term" | "classes" | "closes">): ScRes {
    const [lo, hi] = SAR_RULES.clubs.places; if (!this.can(by)) return sarNo("not_allowed"); if (!d.name.trim()) return sarNo("name"); if (!this.school.staff.some((s) => s.id === d.leads)) return sarNo("teacher"); if (!sarWhole(d.weekday, 0, 6) || !this.mins(d.from, d.to)) return sarNo("time"); if (!sarWhole(d.places, lo!, hi!)) return sarNo("places"); if (!sarWhole(d.price, 0, Number.MAX_SAFE_INTEGER)) return sarNo("amount");
    if (!this.school.term(d.term) || !this.classesOk(d.classes)) return sarNo("class"); if (!scDayOk(d.closes) || d.closes < this.school.today()) return sarNo("days"); const id = `cl${++this.n}`, word = this.random(); this.clubs.push({ ...d, name: d.name.trim(), id, lock: sarHash(word), word, opened: false, asks: [], order: [], seats: [], here: {} }); return { ok: true, id };
  }
  private club(id: string): AgClub | undefined { return this.clubs.find((c) => c.id === id); }
  /** What a family sees: the locked word stays locked until the draw. */
  clubsFor(who: string, learner: string): (Pick<AgClub, "id" | "name" | "leads" | "weekday" | "from" | "to" | "places" | "price" | "closes" | "lock"> & { word: string | null; asked: number; place: "no" | "asked" | "offered" | "in" | "waiting"; next: number | null; until: string | null })[] {
    return !this.speaks(who, learner) ? [] : this.clubs.filter((c) => this.forThem(c.classes, learner)).map((c) => { const s = c.seats.find((x) => x.learner === learner), i = c.order.indexOf(learner), w = this.waiting(c), at = w.indexOf(learner); return { id: c.id, name: c.name, leads: c.leads, weekday: c.weekday, from: c.from, to: c.to, places: c.places, price: c.price, closes: c.closes, lock: c.lock, word: c.opened ? c.word : null, asked: c.asks.length, place: s?.state === "in" ? "in" : s?.state === "offered" ? "offered" : s ? "no" : i >= 0 ? "waiting" : c.asks.some((x) => x.learner === learner) ? "asked" : "no", next: at >= 0 ? at + 1 : null, until: s?.state === "offered" ? s.until : null }; });
  }
  askClub(who: string, id: string, learner: string): ScRes { const c = this.club(id); if (!c || !this.speaks(who, learner) || !this.forThem(c.classes, learner)) return sarNo("not_allowed"); if (c.asks.some((x) => x.learner === learner)) return sarNo("already"); if (c.opened) { c.asks.push({ learner, who }); c.order.push(learner); this.fill(c); return { ok: true }; } c.asks.push({ learner, who }); return { ok: true }; }
  private waiting(c: AgClub): string[] { return c.order.filter((l) => !c.seats.some((s) => s.learner === l)); }
  private fill(c: AgClub): string[] { const out: string[] = []; while (c.seats.filter((s) => s.state === "offered" || s.state === "in").length < c.places) { const l = this.waiting(c)[0]; if (!l) break; c.seats.push({ learner: l, state: "offered", until: sarAdd(this.school.today(), SAR_RULES.clubs.offer_days) }); out.push(l); } return out; }
  /** After the last day to ask. Everybody gets a place when there is room; otherwise the opened word gives the order. */
  draw(by: string, id: string): ScRes & { offered?: string[] } { const c = this.club(id); if (!this.can(by)) return sarNo("not_allowed"); if (!c || c.opened) return sarNo("state"); if (this.school.today() <= c.closes) return sarNo("asks_open"); c.opened = true; c.order = sarOrder(c.id, c.word, c.asks.map((x) => x.learner)); return { ok: true, offered: this.fill(c) }; }
  answerClub(who: string, id: string, learner: string, yes: boolean): ScRes {
    const c = this.club(id), s = c?.seats.find((x) => x.learner === learner); if (!c || !s || !this.speaks(who, learner)) return sarNo("not_allowed"); if (s.state === "in" && !yes) { s.state = "left"; this.fill(c); return { ok: true }; } if (s.state !== "offered") return sarNo("state"); if (!yes) { s.state = "no"; this.fill(c); return { ok: true }; }
    if (this.clubs.some((x) => x !== c && x.term === c.term && x.weekday === c.weekday && x.from < c.to && c.from < x.to && x.seats.some((y) => y.learner === learner && y.state === "in"))) return sarNo("time_two"); s.state = "in"; if (c.price && this.fees) { const by = this.school.staff.find((x) => ["bursar", "owner"].includes(x.role))?.id ?? "", r = this.fees.charge(by, { learner, term: c.term, name: c.name, amount: c.price, due: sarAdd(this.school.today(), 14) }); if (!r.ok) { s.state = "offered"; return r; } } return { ok: true };
  }
  /** Offers nobody answered in their days go to the next in the order. */
  tick(): string[] { const d = this.school.today(), out: string[] = []; for (const c of this.clubs) { for (const s of c.seats) if (s.state === "offered" && d > s.until) s.state = "no"; if (c.opened) out.push(...this.fill(c)); } return out; }
  members(id: string): string[] { return this.club(id)?.seats.filter((s) => s.state === "in").map((s) => s.learner) ?? []; }
  /** Who came today, by whoever leads the club or the office. Whoever is not ticked is shown as not seen, never as safe. */
  came(by: string, id: string, learner: string): ScRes { const c = this.club(id), d = this.school.today(); if (!c || (c.leads !== by && !this.can(by))) return sarNo("not_allowed"); if (!this.members(id).includes(learner)) return sarNo("no_learner"); const h = (c.here[d] ??= []); c.here[d] = h.includes(learner) ? h.filter((x) => x !== learner) : [...h, learner]; return { ok: true }; }

  // ---- trips ----
  addTrip(by: string, d: Pick<AgTrip, "title" | "text" | "from" | "to" | "price" | "classes" | "closes">): ScRes { const day = this.school.today(); if (!this.can(by) && this.school.role(by) !== "teacher") return sarNo("not_allowed"); if (!d.title.trim() || !d.text.trim()) return sarNo("name"); if (![d.from, d.to, d.closes].every(scDayOk) || d.to < d.from || d.closes < day || d.closes > d.from || d.to > sarAdd(d.from, SAR_RULES.trips.days_max)) return sarNo("days"); if (!sarWhole(d.price, 0, Number.MAX_SAFE_INTEGER)) return sarNo("amount"); if (!this.classesOk(d.classes)) return sarNo("class"); const id = `tr${++this.n}`; this.trips.push({ ...d, title: d.title.trim(), text: d.text.trim(), id, by, ok: null, says: [], help: {}, billed: [] }); return { ok: true, id }; }
  okTrip(by: string, id: string): ScRes { return this.okOne(by, this.trips.find((x) => x.id === id)); }
  private trip(id: string): AgTrip | undefined { return this.trips.find((x) => x.id === id && x.ok); }
  tripsFor(who: string, learner: string): (Pick<AgTrip, "id" | "title" | "text" | "from" | "to" | "price" | "closes"> & { says: "yes" | "no" | "differ" | "none"; mine: boolean | null; help: boolean; off: number | null })[] { return !this.speaks(who, learner) ? [] : this.trips.filter((x) => x.ok && this.forThem(x.classes, learner) && x.to >= this.school.today()).map((x) => { const m = x.says.find((y) => y.learner === learner && y.who === who); return { id: x.id, title: x.title, text: x.text, from: x.from, to: x.to, price: x.price, closes: x.closes, says: this.says(x, learner), mine: m?.yes ?? null, help: !!m?.help, off: m?.help ? x.help[learner]?.off ?? null : null }; }); }
  private says(x: AgTrip, learner: string): "yes" | "no" | "differ" | "none" { const s = x.says.filter((y) => y.learner === learner && this.speaks(y.who, learner)); return !s.length ? "none" : s.every((y) => y.yes) ? "yes" : s.every((y) => !y.yes) ? "no" : "differ"; }
  sayTrip(who: string, id: string, learner: string, yes: boolean, help = false): ScRes { const x = this.trip(id); if (!x || !this.speaks(who, learner) || !this.forThem(x.classes, learner)) return sarNo("not_allowed"); if (this.school.today() > x.closes || x.billed.includes(learner)) return sarNo("too_late"); x.says = [...x.says.filter((y) => !(y.learner === learner && y.who === who)), { learner, who, yes, help: yes && help && x.price > 0 }]; return { ok: true }; }
  /** For the teacher: who is coming and nothing about money. */
  coming(id: string): { yes: string[]; no: string[]; differ: string[]; none: string[] } { const out = { yes: [] as string[], no: [] as string[], differ: [] as string[], none: [] as string[] }, x = this.trip(id); if (x) for (const l of this.school.learners.filter((y) => this.forThem(x.classes, y.id))) out[this.says(x, l.id)].push(l.id); return out; }
  /** Who asked for help, for the bursar and the head only. */
  helpAsked(who: string, id: string): string[] | null { const x = this.trip(id); return !x || !this.can(who, ["owner", "head", "bursar"]) ? null : [...new Set(x.says.filter((y) => y.help).map((y) => y.learner))].filter((l) => !(l in x.help)); }
  giveHelp(by: string, id: string, learner: string, off: number): ScRes { const x = this.trip(id); if (!this.can(by, ["owner", "head", "bursar"])) return sarNo("not_allowed"); if (!x || !x.says.some((y) => y.learner === learner && y.help) || learner in x.help) return sarNo("state"); if (!sarWhole(off, 0, x.price)) return sarNo("amount"); x.help[learner] = { off, by }; return { ok: true }; }
  /** After the last day to answer: a bill for each child who goes, once. Whoever waits for an answer about help is left for later and named. */
  billTrip(by: string, id: string, term: string): ScRes & { made: string[]; waiting: string[] } { const x = this.trip(id), made: string[] = [], waiting: string[] = []; if (!x || !this.fees) return { ...sarNo("state"), made, waiting }; if (this.school.today() <= x.closes) return { ...sarNo("asks_open"), made, waiting }; if (!x.price) return { ...sarNo("amount"), made, waiting }; const ask = this.helpAsked(by, id) ?? []; for (const l of this.coming(id).yes) { if (x.billed.includes(l)) continue; if (ask.includes(l)) { waiting.push(l); continue; } const r = this.fees.charge(by, { learner: l, term, name: x.title, amount: x.price, off: x.help[l]?.off ?? 0, due: x.from }); if (!r.ok) return { ...r, made, waiting }; x.billed.push(l); made.push(l); } return { ok: true, made, waiting }; }

  // ---- one calendar for the family ----
  addEvent(by: string, d: Pick<AgEvent, "title" | "day" | "to" | "from" | "classes" | "closed">): ScRes { if (!this.can(by)) return sarNo("not_allowed"); if (!d.title.trim()) return sarNo("name"); if (!scDayOk(d.day) || !scDayOk(d.to) || d.to < d.day || (d.from !== null && !sarWhole(d.from, 0, 1439))) return sarNo("days"); if (!this.classesOk(d.classes)) return sarNo("class"); const id = `ce${++this.n}`; this.events.push({ ...d, title: d.title.trim(), id, by, ok: null }); return { ok: true, id }; }
  okEvent(by: string, id: string): ScRes { return this.okOne(by, this.events.find((x) => x.id === id)); }
  dropEvent(by: string, id: string): ScRes { const x = this.events.find((y) => y.id === id); if (!this.can(by)) return sarNo("not_allowed"); if (!x) return sarNo("state"); this.events = this.events.filter((y) => y !== x); return { ok: true }; }
  /** From today on: what is for these children, and this person's own times. Exams come from the timetable, handed in. */
  calendar(who: string, learners: readonly string[], exams: readonly { paper: string; date: string; from: number; minutes: number; takers: readonly string[] }[] = []): AgLine[] {
    const day = this.school.today(), kids = learners.filter((l) => this.speaks(who, l)), all = (c: readonly string[]): string[] => kids.filter((l) => this.forThem(c, l)), who1 = (l: readonly string[]): string | null => (l.length === kids.length ? null : l[0] ?? null), out: AgLine[] = [];
    for (const x of this.events) if (x.ok && x.to >= day && all(x.classes).length) out.push({ kind: x.closed ? "closed" : "event", day: x.day, to: x.to, from: x.from, until: null, title: x.title, learner: who1(all(x.classes)) });
    for (const x of this.trips) for (const l of kids) if (x.ok && x.to >= day && this.forThem(x.classes, l) && this.says(x, l) === "yes") out.push({ kind: "trip", day: x.from, to: x.to, from: null, until: null, title: x.title, learner: l });
    for (const e of this.evenings) if (e.ok && e.day >= day) for (const m of this.mine(who, e.id)) out.push({ kind: "evening", day: e.day, to: e.day, from: m.at, until: m.at + e.minutes, title: e.title, learner: m.learner });
    for (const x of exams) for (const l of kids) if (x.date >= day && x.takers.includes(l)) out.push({ kind: "exam", day: x.date, to: x.date, from: x.from, until: x.from + x.minutes, title: x.paper, learner: l });
    for (const c of this.clubs) for (const l of kids) if (c.seats.some((s) => s.learner === l && s.state === "in")) { const t = this.school.term(c.term)!; for (let d = t.from > day ? t.from : day, n = 0; d <= t.to && n < 60; d = sarAdd(d, 1)) if ((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7 === c.weekday && this.school.isSchoolDay(d)) { n++; out.push({ kind: "club", day: d, to: d, from: c.from, until: c.to, title: c.name, learner: l }); } }
    return out.sort((a, b) => (a.day + String(a.from ?? 0).padStart(4, "0") < b.day + String(b.from ?? 0).padStart(4, "0") ? -1 : 1));
  }
}
/** The family's calendar as an open calendar file, in the school's own local time. */
export function sarIcs(lines: readonly AgLine[], name: (l: AgLine) => string, title: string): string {
  const e = (s: string): string => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n"), d = (x: string): string => x.replace(/-/g, ""), m = (x: number): string => `${String(Math.floor(x / 60)).padStart(2, "0")}${String(x % 60).padStart(2, "0")}00`;
  const fold = (s: string): string => { const out: string[] = []; let x = ""; for (const c of s) { if (new TextEncoder().encode(x + c).length > 72) { out.push(x); x = " "; } x += c; } return [...out, x].join("\r\n"); };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LynkOmni//LynkSchool//EN", `X-WR-CALNAME:${e(title)}`, ...lines.flatMap((l) => ["BEGIN:VEVENT", `UID:${sarHash(JSON.stringify([l.kind, l.day, l.from, l.title, l.learner])).slice(0, 32)}@lynkomni.com`, "DTSTAMP:20260101T000000Z", ...(l.from === null ? [`DTSTART;VALUE=DATE:${d(l.day)}`, `DTEND;VALUE=DATE:${d(sarAdd(l.to, 1))}`] : [`DTSTART:${d(l.day)}T${m(l.from)}`, `DTEND:${d(l.day)}T${m(l.until ?? Math.min(l.from + 60, 1439))}`]), `SUMMARY:${e(name(l))}`, "END:VEVENT"]), "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
