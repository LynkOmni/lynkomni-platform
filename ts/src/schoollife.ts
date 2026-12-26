/** LynkSchool for children who sleep, eat or stay at the school (build section 9B; blueprint 80.1, 80.5 and 80.7; rules in
 *  catalog/school.v1.json life), on LiveSchool and its gate: the day log of a nursery, an absence a guardian says before the day, a
 *  boarding house with its beds, night roll and leave passes, and money paid ahead with a limit for each day. It brings in no other
 *  service: money is only counted here, held by the payment provider, and only the provider's answer adds to it. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";
import type { LiveSchoolCare } from "./schoolcare.js";

const SLF = SCHOOL.life;
export type SlfKind = (typeof SLF.log.kinds)[number];
/** `at`: minutes after midnight; `minutes` only for sleep. */
export interface SlfNote { id: string; learner: string; day: string; at: number; kind: SlfKind; text: string; minutes: number; by: string; replaced: string | null }
export interface SlfHours { learner: string; from: number; to: number }
export interface SlfAway { id: string; learner: string; from: string; to: string; reason: string; who: string }
export interface SlfBed { house: string; bed: string; learner: string | null }
export interface SlfPass { id: string; learner: string; from: string; to: string; with: string; asked: string; signed: string | null; allowed: string | null; out: { day: string; to: string } | null; back: string | null; ended: string | null }
export interface SlfNight { house: string; day: string; by: string; seen: Record<string, "in" | "out">; ended: { by: string; missing: string[]; text: string } | null }
export interface SlfMove { id: string; learner: string; kind: "in" | "out" | "back"; amount: number; day: string; what: string; state: "waiting" | "confirmed" | "failed"; of: string | null }

const slfNo = (why: string): ScRes => ({ ok: false, why });
const slfMin = (n: number): boolean => Number.isInteger(n) && n >= 0 && n < 1440;
const slfDays = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export class LiveSchoolLife {
  notes: SlfNote[] = []; hours: SlfHours[] = []; stays: { learner: string; day: string; in: number; out: number | null; with: string }[] = [];
  aways: SlfAway[] = []; beds: SlfBed[] = []; passes: SlfPass[] = []; nights: SlfNight[] = []; moves: SlfMove[] = []; limits: Record<string, number> = {}; private n = 0;
  constructor(public school: LiveSchool, public care: LiveSchoolCare) {}
  private can(who: string, list: readonly string[]): boolean { return this.school.can(who, list); }
  private ofClass(who: string, learner: string): boolean { const c = this.school.cls(this.school.learner(learner)?.cls ?? ""); return !!c && (c.teacher === who || c.subjects.some((s) => s.teacher === who)); }
  private speaks(who: string, learner: string): boolean { const l = this.school.learner(learner); return !!l && ((l.adult && who === learner) || this.school.guardians.some((g) => g.learner === learner && g.person === who && g.limit === "none")); }
  private inSchool(learner: string): boolean { return this.school.learner(learner)?.state === "enrolled"; }

  // ---- the day of a small child ----
  /** The hours a guardian and the school agreed. */
  setHours(by: string, learner: string, from: number, to: number): ScRes { if (!this.can(by, SLF.log.hours)) return slfNo("not_allowed"); if (!this.inSchool(learner)) return slfNo("no_learner"); if (!slfMin(from) || !slfMin(to) || to <= from) return slfNo("time"); this.hours = [...this.hours.filter((h) => h.learner !== learner), { learner, from, to }]; return { ok: true }; }
  bring(by: string, learner: string, at: number, who: string): ScRes { if (!this.ofClass(by, learner) && !this.can(by, SLF.log.hours)) return slfNo("not_allowed"); if (!this.inSchool(learner)) return slfNo("no_learner"); if (!slfMin(at)) return slfNo("time"); const day = this.school.today(); if (this.stays.some((s) => s.learner === learner && s.day === day && s.out === null)) return slfNo("already_in"); this.stays.push({ learner, day, in: at, out: null, with: who }); return { ok: true }; }
  /** Fetched, only by somebody who may: the person at the door is told yes or no, never why. */
  fetched(by: string, learner: string, at: number, who: string): ScRes { const s = this.stays.find((x) => x.learner === learner && x.day === this.school.today() && x.out === null); if (!this.ofClass(by, learner) && !this.can(by, SLF.log.hours)) return slfNo("not_allowed"); if (!s) return slfNo("not_in"); if (!slfMin(at) || at < s.in) return slfNo("time"); if (!this.care.mayCollect(learner, who)) return slfNo("may_not_collect"); s.out = at; s.with = who; return { ok: true }; }
  /** Still here after the agreed hour: a list for the person at the door, never a charge by itself. */
  stillHere(at: number): { learner: string; late: number }[] { const day = this.school.today(); return this.stays.filter((s) => s.day === day && s.out === null).map((s) => ({ learner: s.learner, late: Math.max(0, at - (this.hours.find((h) => h.learner === s.learner)?.to ?? 1440)) })).filter((x) => x.late > 0).sort((a, b) => b.late - a.late); }
  write(by: string, d: { learner: string; kind: SlfKind; at: number; text: string; minutes?: number }, replaces = ""): ScRes {
    if (!this.ofClass(by, d.learner) && !this.can(by, SLF.log.write)) return slfNo("not_allowed"); if (!this.inSchool(d.learner)) return slfNo("no_learner"); if (!(SLF.log.kinds as readonly string[]).includes(d.kind)) return slfNo("kind"); if (!slfMin(d.at)) return slfNo("time");
    const minutes = d.minutes ?? 0; if (d.kind === "sleep" ? !Number.isInteger(minutes) || minutes < 1 || minutes > 720 : minutes !== 0) return slfNo("minutes"); if (d.kind !== "sleep" && !d.text.trim()) return slfNo("text_missing");
    const old = replaces ? this.notes.find((x) => x.id === replaces && x.learner === d.learner && !x.replaced) : null; if (replaces && !old) return slfNo("state");
    const id = `n${++this.n}`; this.notes.push({ id, learner: d.learner, day: old?.day ?? this.school.today(), at: d.at, kind: d.kind, text: d.text.trim(), minutes, by, replaced: null }); if (old) old.replaced = id; return { ok: true, id };
  }
  /** One child's day, for its guardians and whoever looks after it. Never another child's, and every look is written down. */
  dayOf(who: string, learner: string, day = this.school.today()): { notes: SlfNote[]; sleep: number } | null {
    const ok = this.speaks(who, learner) || this.ofClass(who, learner) || this.can(who, SLF.log.write); this.school.looks.push({ t: this.school.now(), who, learner, what: "day", ok }); if (!ok) return null;
    const notes = this.notes.filter((x) => x.learner === learner && x.day === day && !x.replaced).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).map((x) => ({ ...x })); return { notes, sleep: notes.reduce((n, x) => n + x.minutes, 0) };
  }
  milestones(who: string, learner: string): SlfNote[] | null { return this.speaks(who, learner) || this.ofClass(who, learner) || this.can(who, SLF.log.write) ? this.notes.filter((x) => x.learner === learner && x.kind === "milestone" && !x.replaced) : null; }

  // ---- a guardian says it before the day ----
  sayAway(who: string, learner: string, from: string, to: string, reason: string): ScRes {
    if (!this.speaks(who, learner)) return slfNo("not_allowed"); if (!this.inSchool(learner)) return slfNo("no_learner"); if (!scDayOk(from) || !scDayOk(to) || to < from || from < this.school.today() || slfDays(from, to) >= SLF.away.days_max) return slfNo("days"); if (!reason.trim()) return slfNo("reason_missing");
    const id = `a${++this.n}`; this.aways.push({ id, learner, from, to, reason: reason.trim(), who }); return { ok: true, id };
  }
  /** Who is away that day by a guardian's word, for the register. The reason is only for the class's teacher, the office and the head. */
  awayOn(cls: string, day: string): string[] { const roll = new Set(this.school.roll(cls).map((l) => l.id)); return [...new Set(this.aways.filter((a) => roll.has(a.learner) && a.from <= day && day <= a.to).map((a) => a.learner))]; }
  whyAway(who: string, learner: string, day: string): string | null { return this.ofClass(who, learner) || this.can(who, SCHOOL.record.enrol) || this.speaks(who, learner) ? this.aways.find((a) => a.learner === learner && a.from <= day && day <= a.to)?.reason ?? null : null; }
  /** Fills them into the register as excused, once, leaving every mark somebody already made. Whoever marks the register does it. */
  fillAway(by: string, cls: string, day: string): number { let n = 0; for (const l of this.awayOn(cls, day)) if (!this.school.session(cls, day)?.ticks[l] && this.school.tick(by, cls, day, l, "excused", this.aways.find((a) => a.learner === l && a.from <= day && day <= a.to)!.reason).ok) n++; return n; }

  // ---- a boarding house ----
  addBeds(by: string, house: string, beds: readonly string[]): ScRes { if (!this.can(by, SLF.boarding.plan)) return slfNo("not_allowed"); const h = house.trim(), b = beds.map((x) => x.trim()); if (!h || !b.length || b.some((x) => !x)) return slfNo("name"); if (new Set(b).size !== b.length || this.beds.some((x) => x.house === h && b.includes(x.bed))) return slfNo("bed_there"); for (const bed of b) this.beds.push({ house: h, bed, learner: null }); return { ok: true }; }
  give(by: string, house: string, bed: string, learner: string): ScRes { const b = this.beds.find((x) => x.house === house && x.bed === bed); if (!this.can(by, SLF.boarding.plan)) return slfNo("not_allowed"); if (!b) return slfNo("no_bed"); if (!this.inSchool(learner)) return slfNo("no_learner"); if (b.learner && b.learner !== learner && this.inSchool(b.learner)) return slfNo("bed_taken"); for (const x of this.beds) if (x.learner === learner) x.learner = null; b.learner = learner; return { ok: true }; }
  leaveBed(by: string, learner: string): ScRes { const b = this.beds.find((x) => x.learner === learner); if (!this.can(by, SLF.boarding.plan)) return slfNo("not_allowed"); if (!b) return slfNo("no_bed"); b.learner = null; return { ok: true }; }
  sleepers(house: string): string[] { return this.beds.filter((b) => b.house === house && b.learner && this.inSchool(b.learner)).map((b) => b.learner!); }
  /** Asked by the learner's house or a guardian; signed by a guardian who may, then allowed by a head. `with`: who fetches them. */
  askPass(by: string, learner: string, from: string, to: string, withWho: string): ScRes {
    if (!this.can(by, SLF.boarding.run) && !this.speaks(by, learner)) return slfNo("not_allowed"); if (!this.beds.some((b) => b.learner === learner)) return slfNo("no_bed"); if (!scDayOk(from) || !scDayOk(to) || to < from || from < this.school.today() || slfDays(from, to) > SLF.boarding.pass_days_max) return slfNo("days"); if (!this.care.mayCollect(learner, withWho) && !(this.school.learner(learner)!.adult && withWho === learner)) return slfNo("may_not_collect");
    if (this.passes.some((p) => p.learner === learner && !p.ended && !p.back && from <= p.to && p.from <= to)) return slfNo("pass_there"); const id = `p${++this.n}`; this.passes.push({ id, learner, from, to, with: withWho, asked: by, signed: this.speaks(by, learner) ? by : null, allowed: null, out: null, back: null, ended: null }); return { ok: true, id };
  }
  private pass(id: string): SlfPass | undefined { return this.passes.find((p) => p.id === id && !p.ended && !p.back); }
  sign(who: string, id: string): ScRes { const p = this.pass(id); if (!p || p.out) return slfNo("state"); if (!this.speaks(who, p.learner)) return slfNo("not_allowed"); p.signed = who; return { ok: true }; }
  allow(by: string, id: string): ScRes { const p = this.pass(id); if (!this.can(by, SLF.boarding.allow)) return slfNo("not_allowed"); if (!p || p.allowed) return slfNo("state"); if (!p.signed) return slfNo("not_signed"); p.allowed = by; return { ok: true }; }
  endPass(by: string, id: string, why: string): ScRes { const p = this.pass(id); if (!p || p.out) return slfNo("state"); if (!this.can(by, SLF.boarding.allow) && !this.speaks(by, p.learner)) return slfNo("not_allowed"); if (!why.trim()) return slfNo("reason_missing"); p.ended = why.trim(); return { ok: true }; }
  /** Through the gate with the person on the pass, looked up again now: a court's word since then holds. */
  goOut(by: string, id: string, withWho: string): ScRes { const p = this.pass(id), day = this.school.today(); if (!this.can(by, SLF.boarding.run)) return slfNo("not_allowed"); if (!p || p.out) return slfNo("state"); if (!p.signed || !this.speaks(p.signed, p.learner)) return slfNo("not_signed"); if (!p.allowed) return slfNo("not_allowed_yet"); if (day < p.from || day > p.to) return slfNo("days"); if (withWho !== p.with || (!this.care.mayCollect(p.learner, withWho) && !(this.school.learner(p.learner)!.adult && withWho === p.learner))) return slfNo("may_not_collect"); p.out = { day, to: withWho }; return { ok: true }; }
  comeBack(by: string, id: string): ScRes { const p = this.pass(id); if (!this.can(by, SLF.boarding.run)) return slfNo("not_allowed"); if (!p?.out) return slfNo("state"); p.back = this.school.today(); return { ok: true }; }
  /** Out and not back by the day on the pass. */
  overdue(): SlfPass[] { const day = this.school.today(); return this.passes.filter((p) => p.out && !p.back && !p.ended && p.to < day); }
  startNight(by: string, house: string): ScRes { const day = this.school.today(); if (!this.can(by, SLF.boarding.run)) return slfNo("not_allowed"); if (!this.sleepers(house).length) return slfNo("no_bed"); if (this.nights.some((x) => x.house === house && x.day === day)) return slfNo("state"); const seen: SlfNight["seen"] = {}; for (const l of this.sleepers(house)) if (this.passes.some((p) => p.learner === l && p.out && !p.back && !p.ended && p.to >= day)) seen[l] = "out"; this.nights.push({ house, day, by, seen, ended: null }); return { ok: true }; }
  private night(house: string): SlfNight | undefined { return this.nights.find((x) => x.house === house && x.day === this.school.today() && !x.ended); }
  seenIn(by: string, house: string, learner: string): ScRes { const x = this.night(house); if (!this.can(by, SLF.boarding.run)) return slfNo("not_allowed"); if (!x || !this.sleepers(house).includes(learner)) return slfNo("state"); x.seen[learner] = "in"; return { ok: true }; }
  notSeen(house: string): string[] { const x = this.night(house); return x ? this.sleepers(house).filter((l) => !x.seen[l]) : []; }
  /** Ends with everybody seen or out on a pass. With somebody missing only a head ends it, with what was done. */
  endNight(by: string, house: string, text = ""): ScRes { const x = this.night(house), missing = this.notSeen(house); if (!x) return slfNo("state"); if (!this.can(by, missing.length ? SLF.boarding.allow : SLF.boarding.run)) return slfNo("not_allowed"); if (missing.length && !text.trim()) return slfNo("night_missing"); x.ended = { by, missing, text: text.trim() }; return { ok: true }; }

  // ---- money paid ahead ----
  /** A guardian who may see the learner's record sets how much may be spent in a day; nothing is spent before one is set. */
  setLimit(who: string, learner: string, amount: number): ScRes { if (!this.speaks(who, learner)) return slfNo("not_allowed"); if (!Number.isSafeInteger(amount) || amount < 0) return slfNo("figure"); this.limits[learner] = amount; return { ok: true }; }
  payIn(who: string, learner: string, amount: number): ScRes { if (!this.speaks(who, learner)) return slfNo("not_allowed"); if (!this.inSchool(learner)) return slfNo("no_learner"); if (!Number.isSafeInteger(amount) || amount <= 0) return slfNo("figure"); return this.move({ learner, kind: "in", amount, what: "", state: "waiting", of: null }); }
  private move(m: Omit<SlfMove, "id" | "day">): ScRes { const id = `m${++this.n}`; this.moves.push({ id, day: this.school.today(), ...m }); return { ok: true, id }; }
  /** The provider's own answer, written by the cloud; a second answer changes nothing. */
  answer(id: string, yes: boolean): ScRes { const m = this.moves.find((x) => x.id === id); if (!m || m.kind === "out") return slfNo("state"); if (m.state === "waiting") m.state = yes ? "confirmed" : "failed"; return { ok: true }; }
  /** What is left: confirmed money, less what was spent and what is on its way back. */
  left(learner: string): number { return this.moves.filter((m) => m.learner === learner && m.state !== "failed").reduce((n, m) => n + (m.kind === "in" ? (m.state === "confirmed" ? m.amount : 0) : -m.amount), 0); }
  today(learner: string): number { const day = this.school.today(); return this.moves.filter((m) => m.learner === learner && m.kind === "out" && m.day === day && !this.moves.some((x) => x.of === m.id)).reduce((n, m) => n + m.amount, 0); }
  /** At the counter: yes or no, and never how much is left or who pays. A meal is never refused for money; that goes through the meals. */
  spend(by: string, learner: string, amount: number, what: string): ScRes {
    if (!this.can(by, SLF.wallet.take)) return slfNo("not_allowed"); if (!this.inSchool(learner)) return slfNo("no_learner"); if (!Number.isSafeInteger(amount) || amount <= 0) return slfNo("figure"); if (!what.trim()) return slfNo("text_missing");
    if (amount > this.left(learner) || this.today(learner) + amount > (this.limits[learner] ?? 0)) return slfNo("not_today"); return this.move({ learner, kind: "out", amount, what: what.trim(), state: "confirmed", of: null });
  }
  /** A wrong sale is taken back once, by a bursar or a head: a new line, never a changed one. */
  undo(by: string, id: string): ScRes { const m = this.moves.find((x) => x.id === id && x.kind === "out"); if (!this.can(by, SLF.wallet.undo)) return slfNo("not_allowed"); if (!m || this.moves.some((x) => x.of === id)) return slfNo("state"); return this.move({ learner: m.learner, kind: "in", amount: m.amount, what: m.what, state: "confirmed", of: id }); }
  /** What is left goes back to the family through the provider, for instance when the learner leaves. */
  giveBack(who: string, learner: string): ScRes { const n = this.left(learner); if (!this.speaks(who, learner) && !this.can(who, SCHOOL.fees.set)) return slfNo("not_allowed"); if (n <= 0) return slfNo("figure"); return this.move({ learner, kind: "back", amount: n, what: "", state: "waiting", of: null }); }
  /** For the family: every line. */
  wallet(who: string, learner: string): { left: number; limit: number; moves: SlfMove[] } | null { return this.speaks(who, learner) ? { left: this.left(learner), limit: this.limits[learner] ?? 0, moves: this.moves.filter((m) => m.learner === learner).map((m) => ({ ...m })) } : null; }
}
