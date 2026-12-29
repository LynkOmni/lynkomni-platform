/** LynkSchool looks after its learners (build section 9B, and 7B for the bus; blueprint 80.6 and 80.7; rules in catalog/school.v1.json
 *  care), on LiveSchool: health notes, incidents, the private line, visitors, going home, the emergency roll call, the bus, meals and
 *  loans. No position of a child is ever here. Everything a device ticks works without internet and joins once. */
import { locDistanceM } from "./location.js";
import type { LocKept, LocPlace } from "./location.js";
import { SCHOOL } from "./school.generated.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";

const SCC = SCHOOL.care;
export type SkHealth = (typeof SCC.health.kinds)[number];
export type SkIncident = (typeof SCC.incidents.kinds)[number];
export interface SkNote { id: string; learner: string; kind: SkHealth; what: string; act: string; foods: string[]; by: string }
export interface SkReport { id: string; kind: SkIncident; about: string[]; staff: string[]; facts: string; by: string; t: number; closed: { by: string; t: number; text: string } | null }
export interface SkVisit { id: string; name: string; host: string; in: number; out: number | null }
export interface SkRoll { id: string; by: string; t: number; list: { id: string; kind: "learner" | "staff" | "visitor"; found: { by: string; t: number } | null }[]; ended: { by: string; t: number; text: string } | null }
export interface SkRoute { id: string; name: string; stops: string[]; riders: { learner: string; stop: number; alone: boolean }[] }
export interface SkTrip { id: string; route: string; way: "to_school" | "home"; by: string; started: number; on: Record<string, { t: number; by: string }>; off: Record<string, { t: number; by: string; to: string }>; ended: { t: number; by: string } | null }
export interface SkLoan { id: string; item: string; learner: string; given: string; due: string; back: string | null; lost: boolean }
const skNo = (why: string): ScRes => ({ ok: false, why });
const skFold = (s: string): string => s.normalize("NFKC").trim().toLowerCase();

export class LiveSchoolCare {
  notes: SkNote[] = []; reports: SkReport[] = []; line: { t: number; text: string; seen: string | null }[] = []; visits: SkVisit[] = [];
  rolls: SkRoll[] = []; routes: SkRoute[] = []; trips: SkTrip[] = []; loans: SkLoan[] = [];
  /** Who a guardian named to collect a learner, beside the guardians. */
  collectors: { learner: string; person: string; by: string }[] = [];
  gone: { learner: string; day: string; t: number; to: string; by: string }[] = [];
  served: { learner: string; day: string; sitting: string; t: number; again: boolean }[] = [];
  private agreed = new Set<string>(); private freeMeals = new Set<string>(); private inStaff = new Map<string, number>(); private n = 0;
  constructor(public school: LiveSchool, public tell: (person: string, what: "on_bus" | "off_bus" | "left_early" | "loan_late", learner: string) => void = () => undefined) {}
  private staffed(who: string): boolean { return this.school.role(who) !== null; }
  private reach(learner: string): string[] { return this.school.guardians.filter((g) => g.learner === learner && g.limit !== "no_contact").map((g) => g.person); }
  private told(learner: string, what: "on_bus" | "off_bus" | "left_early" | "loan_late"): void { for (const p of this.reach(learner)) this.tell(p, what, learner); }

  // ---- health ----
  /** A guardian who may see the learner's record agrees that the school keeps health notes, or a grown learner does. */
  agree(who: string, learner: string, what: "health" | "bus"): ScRes {
    const l = this.school.learner(learner), g = this.school.guardians.find((x) => x.learner === learner && x.person === who && x.limit === "none");
    if (!l || !(g || (l.adult && who === learner))) return skNo("not_allowed");
    this.agreed.add(`${what}:${learner}`); return { ok: true };
  }
  agreedTo(learner: string, what: "health" | "bus"): boolean { return this.agreed.has(`${what}:${learner}`); }
  /** Agreeing can be taken back at any time by whoever may agree: the health notes go, or the learner leaves the bus list. A trip that is
   *  running is finished first, so nobody is left on a bus without a list. */
  stopAgree(who: string, learner: string, what: "health" | "bus"): ScRes {
    const l = this.school.learner(learner), g = this.school.guardians.some((x) => x.learner === learner && x.person === who && x.limit === "none");
    if (!l || !(g || (l.adult && who === learner))) return skNo("not_allowed");
    if (what === "bus") { if (this.trips.some((x) => !x.ended && x.on[learner] && !x.off[learner])) return skNo("someone_on_board"); for (const r of this.routes) r.riders = r.riders.filter((y) => y.learner !== learner); }
    else this.notes = this.notes.filter((x) => x.learner !== learner);
    this.agreed.delete(`${what}:${learner}`); return { ok: true };
  }
  /** Whoever named someone who may fetch a learner takes that back. */
  unname(guardian: string, learner: string, person: string): ScRes {
    const n = this.collectors.length; this.collectors = this.collectors.filter((c) => !(c.learner === learner && c.person === person && c.by === guardian));
    return this.collectors.length < n ? { ok: true } : skNo("not_allowed");
  }
  addNote(by: string, d: { learner: string; kind: SkHealth; what: string; act: string; foods?: string[] }): ScRes {
    if (!this.school.can(by, SCC.health.write)) return skNo("not_allowed");
    if (!this.school.learner(d.learner)) return skNo("no_learner");
    if (!this.agreed.has(`health:${d.learner}`)) return skNo("not_agreed");
    if (!d.what.trim() || !d.act.trim()) return skNo("text_missing");
    const id = `n${++this.n}`; this.notes.push({ id, learner: d.learner, kind: d.kind, what: d.what.trim(), act: d.act.trim(), foods: (d.foods ?? []).map(skFold).filter(Boolean), by }); return { ok: true, id };
  }
  /** The nurse and the head read it all; someone who is with the learner reads what to do; nobody else reads anything. */
  health(who: string, learner: string): { full: SkNote[] | null; act: string[] } | null {
    const l = this.school.learner(learner), c = l?.cls ? this.school.cls(l.cls) : undefined, full = this.school.can(who, SCC.health.read);
    const near = !!c && (c.teacher === who || c.subjects.some((s) => s.teacher === who)) || this.trips.some((t) => !t.ended && t.by === who && !!t.on[learner] && !t.off[learner]);
    const mine = this.notes.filter((n) => n.learner === learner);
    this.school.looks.push({ t: this.school.now(), who, learner, what: full ? "health" : "health_act", ok: full || near });
    return full ? { full: mine.map((n) => ({ ...n })), act: mine.map((n) => n.act) } : near ? { full: null, act: mine.filter((n) => n.kind !== "vaccination").map((n) => n.act) } : null;
  }

  // ---- what happened ----
  report(by: string, d: { kind: SkIncident; about: string[]; staff?: string[]; facts: string }): ScRes {
    if (!this.staffed(by)) return skNo("not_allowed");
    if (!(SCC.incidents.kinds as readonly string[]).includes(d.kind)) return skNo("kind");
    if (!d.facts.trim()) return skNo("text_missing");
    if (d.about.some((l) => !this.school.learner(l))) return skNo("no_learner");
    const id = `i${++this.n}`; this.reports.push({ id, kind: d.kind, about: [...d.about], staff: [...(d.staff ?? [])], facts: d.facts.trim(), by, t: this.school.now(), closed: null }); return { ok: true, id };
  }
  private mayRead(who: string, r: SkReport): boolean {
    if (r.staff.includes(who)) return false;                                       // a report about a member of staff is never theirs to read
    return (SCC.incidents.private as readonly string[]).includes(r.kind) ? this.school.can(who, SCC.incidents.private_read) : this.school.can(who, SCHOOL.record.lead) || r.by === who;
  }
  read(who: string): SkReport[] { return this.reports.filter((r) => this.mayRead(who, r)).map((r) => structuredClone(r)); }
  close(who: string, id: string, text: string): ScRes {
    const r = this.reports.find((x) => x.id === id);
    if (!r || !this.mayRead(who, r) || !this.school.can(who, [...SCC.incidents.private_read, ...SCHOOL.record.lead])) return skNo("not_allowed");
    if (r.closed) return skNo("closed");
    if (r.by === who && (SCC.incidents.private as readonly string[]).includes(r.kind)) return skNo("own_work");
    if (!text.trim()) return skNo("text_missing");
    r.closed = { by: who, t: this.school.now(), text: text.trim() }; return { ok: true };
  }
  /** The private line: words only. Nothing about who wrote them comes in here, so nothing can be looked for. */
  say(text: string): ScRes { if (!text.trim()) return skNo("text_missing"); this.line.push({ t: this.school.now(), text: text.trim(), seen: null }); return { ok: true }; }
  hear(who: string): { t: number; text: string }[] | null {
    if (!this.school.can(who, SCC.incidents.private_read)) return null;
    for (const x of this.line) x.seen ??= who;
    return this.line.map(({ t, text }) => ({ t, text }));
  }

  // ---- the gate ----
  visitIn(by: string, name: string, host: string): ScRes {
    if (!this.school.can(by, SCC.gate.by)) return skNo("not_allowed");
    if (!name.trim() || !this.staffed(host)) return skNo("host");
    const id = `v${++this.n}`; this.visits.push({ id, name: name.trim(), host, in: this.school.now(), out: null }); return { ok: true, id };
  }
  visitOut(by: string, id: string): ScRes { const v = this.visits.find((x) => x.id === id && x.out === null); if (!this.school.can(by, SCC.gate.by)) return skNo("not_allowed"); if (!v) return skNo("not_in"); v.out = this.school.now(); return { ok: true }; }
  staffIn(who: string, inside: boolean): ScRes { if (!this.staffed(who)) return skNo("not_allowed"); if (inside) this.inStaff.set(who, this.school.now()); else this.inStaff.delete(who); return { ok: true }; }
  /** A guardian names someone who may collect their learner. */
  name(guardian: string, learner: string, person: string): ScRes {
    if (!this.school.guardians.some((g) => g.learner === learner && g.person === guardian && g.limit === "none")) return skNo("not_allowed");
    if (!person.trim()) return skNo("name");
    if (this.school.guardians.some((g) => g.learner === learner && g.person === person && g.limit !== "none")) return skNo("kept_away");
    if (!this.collectors.some((c) => c.learner === learner && c.person === person)) this.collectors.push({ learner, person, by: guardian }); return { ok: true };
  }
  /** Only yes or no: the person at the gate never learns why. */
  mayCollect(learner: string, person: string): boolean {
    const g = this.school.guardians.find((x) => x.learner === learner && x.person === person);
    if (g) return g.limit !== "no_contact";
    const c = this.collectors.find((x) => x.learner === learner && x.person === person);
    return !!c && this.school.guardians.some((x) => x.learner === learner && x.person === c.by && x.limit === "none");
  }
  goHome(by: string, learner: string, to: string): ScRes {
    const l = this.school.learner(learner), day = this.school.today();
    if (!this.staffed(by)) return skNo("not_allowed");
    if (!l || l.state !== "enrolled") return skNo("no_learner");
    if (!(l.adult && to === learner) && !this.mayCollect(learner, to)) return skNo("may_not_collect");
    if (this.gone.some((g) => g.learner === learner && g.day === day)) return { ok: true };
    this.gone.push({ learner, day, t: this.school.now(), to, by }); this.told(learner, "left_early"); return { ok: true };
  }

  // ---- the emergency roll call ----
  startRoll(by: string): ScRes {
    if (!this.school.can(by, SCC.roll_call.start)) return skNo("not_allowed");
    if (this.rolls.some((r) => !r.ended)) return skNo("already_running");
    const day = this.school.today(), here = new Set<string>();
    for (const s of this.school.sessions.filter((x) => x.day === day).sort((a, b) => a.part - b.part)) for (const [l, t] of Object.entries(s.ticks)) { if ((SCHOOL.record.attendance.here as readonly string[]).includes(t.at(-1)!.mark)) here.add(l); else here.delete(l); }
    for (const g of this.gone) if (g.day === day) here.delete(g.learner);
    const id = `e${++this.n}`;
    this.rolls.push({ id, by, t: this.school.now(), ended: null, list: [...[...here].map((x) => ({ id: x, kind: "learner" as const, found: null })), ...[...this.inStaff.keys()].map((x) => ({ id: x, kind: "staff" as const, found: null })), ...this.visits.filter((v) => v.out === null).map((v) => ({ id: v.id, kind: "visitor" as const, found: null }))] });
    return { ok: true, id };
  }
  /** Someone was seen. A device that was offline sends its ticks later; the first one stays. Someone not on the list is added, not lost. */
  found(id: string, by: string, who: string, t = this.school.now()): ScRes {
    const r = this.rolls.find((x) => x.id === id && !x.ended);
    if (!r || !this.staffed(by)) return skNo("no_roll");
    let x = r.list.find((y) => y.id === who);
    if (!x) { const kind = this.school.learner(who) ? "learner" : this.staffed(who) ? "staff" : null; if (!kind) return skNo("no_person"); x = { id: who, kind, found: null }; r.list.push(x); }
    if (!x.found || t < x.found.t) x.found = { by, t };
    return { ok: true };
  }
  missing(id: string): string[] { return this.rolls.find((x) => x.id === id)?.list.filter((x) => !x.found).map((x) => x.id) ?? []; }
  endRoll(id: string, by: string, text = ""): ScRes {
    const r = this.rolls.find((x) => x.id === id && !x.ended);
    if (!r) return skNo("no_roll");
    if (this.missing(id).length ? !this.school.can(by, SCHOOL.record.lead) : !this.school.can(by, SCC.roll_call.start)) return skNo("not_allowed");
    if (this.missing(id).length && !text.trim()) return skNo("still_missing");
    r.ended = { by, t: this.school.now(), text: text.trim() }; return { ok: true };
  }

  // ---- the bus ----
  /** The school's own grounds, so that the office sees the bus is there. */
  ground: { at: LocPlace; radius_m: number } | null = null;
  setGround(by: string, at: LocPlace | null, radius_m: number): ScRes { if (!this.school.can(by, SCC.bus.plan)) return skNo("not_allowed"); if (!at || !Number.isSafeInteger(radius_m) || radius_m < SCC.bus.ground_m[0]! || radius_m > SCC.bus.ground_m[1]!) return skNo("ground"); this.ground = { at: [...at], radius_m }; return { ok: true }; }
  /** Where a bus on its trip was heard, handed in by its tracker. Only the bus has a place, and only while its trip runs. */
  private heard: Record<string, LocKept[]> = {};
  busHeard(trip: string, kept: readonly LocKept[]): void { if (this.trips.some((x) => x.id === trip && !x.ended)) this.heard[trip] = kept.map((x) => ({ ...x })); }
  /** For whoever plans or runs the bus, never for a guardian. */
  busWay(trip: string, who: string): LocKept[] { return this.trips.some((x) => x.id === trip && !x.ended) && (this.school.can(who, SCC.bus.run) || this.school.can(who, SCC.bus.plan)) ? this.heard[trip] ?? [] : []; }
  /** Two good positions in a row inside the grounds. */
  atSchool(trip: string, who: string): boolean { const g = this.ground, k = this.busWay(trip, who).filter((x) => x.state === "ok").slice(-2); return !!g && k.length === 2 && k.every((x) => locDistanceM(g.at, [x.lat, x.lon]) <= g.radius_m); }
  addRoute(by: string, name: string, stops: readonly string[]): ScRes {
    if (!this.school.can(by, SCC.bus.plan)) return skNo("not_allowed");
    if (!name.trim() || !stops.length || stops.some((s) => !s.trim())) return skNo("stops");
    const id = `u${++this.n}`; this.routes.push({ id, name: name.trim(), stops: stops.map((s) => s.trim()), riders: [] }); return { ok: true, id };
  }
  /** `alone`: the guardian agreed that this learner may go home from the stop alone. */
  addRider(by: string, route: string, learner: string, stop: number, alone = false): ScRes {
    const r = this.routes.find((x) => x.id === route);
    if (!this.school.can(by, SCC.bus.plan)) return skNo("not_allowed");
    if (!r || !this.school.learner(learner) || !r.stops[stop]) return skNo("stops");
    if (!this.agreed.has(`bus:${learner}`)) return skNo("not_agreed");
    r.riders = [...r.riders.filter((x) => x.learner !== learner), { learner, stop, alone }]; return { ok: true };
  }
  startTrip(by: string, route: string, way: SkTrip["way"]): ScRes {
    if (!this.school.can(by, SCC.bus.run)) return skNo("not_allowed");
    if (!this.routes.some((r) => r.id === route)) return skNo("no_route");
    if (this.trips.some((t) => t.route === route && !t.ended)) return skNo("already_running");
    const id = `x${++this.n}`; this.trips.push({ id, route, way, by, started: this.school.now(), on: {}, off: {}, ended: null }); return { ok: true, id };
  }
  getOn(trip: string, by: string, learner: string, t = this.school.now()): ScRes {
    const x = this.trips.find((y) => y.id === trip && !y.ended), r = this.routes.find((y) => y.id === x?.route);
    if (!x || !r || !this.school.can(by, SCC.bus.run)) return skNo("no_trip");
    if (!r.riders.some((y) => y.learner === learner)) return skNo("not_a_rider");
    if (x.on[learner]) return { ok: true };
    x.on[learner] = { t, by }; this.told(learner, "on_bus"); return { ok: true };
  }
  /** Off at school, or at the stop: to someone who may collect them, or alone where the guardian agreed. */
  getOff(trip: string, by: string, learner: string, to = "", t = this.school.now()): ScRes {
    const x = this.trips.find((y) => y.id === trip && !y.ended), r = this.routes.find((y) => y.id === x?.route);
    if (!x || !r || !this.school.can(by, SCC.bus.run)) return skNo("no_trip");
    if (!x.on[learner]) return skNo("not_on");
    if (x.off[learner]) return { ok: true };
    const l = this.school.learner(learner)!, rider = r.riders.find((y) => y.learner === learner);
    if (x.way === "home" && !l.adult && !rider?.alone && !(to && this.mayCollect(learner, to))) return skNo("may_not_collect");
    x.off[learner] = { t, by, to }; this.told(learner, "off_bus"); return { ok: true };
  }
  onBoard(trip: string): string[] { const x = this.trips.find((y) => y.id === trip); return x ? Object.keys(x.on).filter((l) => !x.off[l]) : []; }
  /** Expected on this trip and not ticked on: named, so the school asks after them. */
  notOn(trip: string): string[] { const x = this.trips.find((y) => y.id === trip), r = this.routes.find((y) => y.id === x?.route); return x && r ? r.riders.filter((y) => !x.on[y.learner] && !this.gone.some((g) => g.learner === y.learner && g.day === this.school.today())).map((y) => y.learner) : []; }
  endTrip(trip: string, by: string, empty: boolean): ScRes {
    const x = this.trips.find((y) => y.id === trip && !y.ended);
    if (!x || !this.school.can(by, SCC.bus.run)) return skNo("no_trip");
    if (this.onBoard(trip).length) return skNo("someone_on_board");
    if (!empty) return skNo("walk_through");
    x.ended = { t: this.school.now(), by }; delete this.heard[trip]; return { ok: true };
  }
  /** Trips that ran on for long with someone still ticked on: the office is told, whatever the driver's phone does. */
  forgotten(limit_s: number): string[] { const t = this.school.now(); return this.trips.filter((x) => !x.ended && t - x.started >= limit_s + SCC.bus.late_s && this.onBoard(x.id).length).map((x) => x.id); }

  // ---- meals and loans ----
  setFree(by: string, learner: string, free: boolean): ScRes { if (!this.school.can(by, SCHOOL.fees.set)) return skNo("not_allowed"); if (!this.school.learner(learner)) return skNo("no_learner"); if (free) this.freeMeals.add(learner); else this.freeMeals.delete(learner); return { ok: true }; }
  /** What the person serving sees: serve or ask, and what this learner must not eat. Never who pays. */
  counter(learner: string, sitting: string, foods: readonly string[]): { serve: boolean; again: boolean; avoid: string[] } {
    const f = foods.map(skFold), avoid = [...new Set(this.notes.filter((n) => n.learner === learner).flatMap((n) => n.foods))];
    return { serve: !avoid.some((a) => f.includes(a)), again: this.served.some((s) => s.learner === learner && s.day === this.school.today() && s.sitting === sitting), avoid };
  }
  serve(by: string, learner: string, sitting: string, foods: readonly string[]): ScRes {
    if (!this.school.can(by, SCC.meals.serve)) return skNo("not_allowed");
    if (!this.school.learner(learner)) return skNo("no_learner");
    const c = this.counter(learner, sitting, foods); if (!c.serve) return skNo("must_not_eat");
    this.served.push({ learner, day: this.school.today(), sitting, t: this.school.now(), again: c.again }); return { ok: true };
  }
  /** For the bursar's return, as totals only: meals served, and how many of them were free. */
  eatsFree(learner: string): boolean { return this.freeMeals.has(learner); }
  mealTotals(from: string, to: string): { served: number; free: number } { const m = this.served.filter((s) => s.day >= from && s.day <= to); return { served: m.length, free: m.filter((s) => this.freeMeals.has(s.learner)).length }; }
  lend(by: string, item: string, learner: string, due: string): ScRes {
    const day = this.school.today();
    if (!this.school.can(by, SCC.loans.give)) return skNo("not_allowed");
    if (!item.trim() || !this.school.learner(learner)) return skNo("no_learner");
    if (!scDayOk(due) || due < day) return skNo("days");
    if (this.loans.some((l) => l.item === item.trim() && !l.back && !l.lost)) return skNo("already_out");
    const id = `o${++this.n}`; this.loans.push({ id, item: item.trim(), learner, given: day, due, back: null, lost: false }); return { ok: true, id };
  }
  giveBack(by: string, id: string, lost = false): ScRes {
    const l = this.loans.find((x) => x.id === id && !x.back);
    if (!this.school.can(by, SCC.loans.give)) return skNo("not_allowed");
    if (!l) return skNo("no_loan");
    if (lost) l.lost = true; else { l.back = this.school.today(); l.lost = false; } return { ok: true };
  }
  late(): SkLoan[] { const d = this.school.today(); return this.loans.filter((l) => !l.back && !l.lost && l.due < d); }
}
