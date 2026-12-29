/** LynkSchool in the classroom (build section 9B; catalog/school.v1.json room): where a class sits, one action for several learners,
 *  extra help for a small group with what it changed, and what a course adds to what a student still needs. On LiveSchool; courses are a
 *  door handed in. It never ranks anybody, never uses marks to place a learner, and nothing here is decided by a computer. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk, scRound } from "./schoollive.js";
import type { LiveSchool, ScRes } from "./schoollive.js";
import { sptClash } from "./schoolpaths.js";
import type { LiveSchoolPaths } from "./schoolpaths.js";

const SRM = SCHOOL.room, srmNo = (why: string): ScRes => ({ ok: false, why }), srmIn = (n: number, r: readonly number[]): boolean => Number.isInteger(n) && n >= r[0]! && n <= r[1]!;
/** `seats`: a place is row times columns plus column, both from 0; row 0 is the front. `gaps` are places without a chair. */
export interface SrmPlan { cls: string; rows: number; columns: number; gaps: number[]; seats: Record<string, number>; front: string[]; apart: [string, string][]; by: string; day: string }
export interface SrmHelp { id: string; name: string; aim: string; lead: string; subject: string; learners: string[]; from: string; to: string; before: string; after: string | null; by: string; ended: boolean }
export interface SrmLook { can: string[]; not: { learner: string; why: string }[] }
export interface SrmAdvice { course: string; learner: string; by: string; words: string }

export class LiveSchoolRoom {
  plans: SrmPlan[] = []; helps: SrmHelp[] = []; advices: SrmAdvice[] = []; private looked: { key: string; can: string[] } | null = null; private n = 0;
  constructor(readonly school: LiveSchool, private paths: LiveSchoolPaths | null = null) {}
  private lead(who: string): boolean { return this.school.can(who, SCHOOL.record.lead); }
  teaches(who: string, cls: string): boolean { const c = this.school.cls(cls); return !!c && (c.teacher === who || c.subjects.some((s) => s.teacher === who)); }
  private mayClass(who: string, cls: string): boolean { return this.teaches(who, cls) || this.lead(who); }
  private ofLearner(who: string, learner: string): boolean { const l = this.school.learner(learner); return !!l?.cls && l.state === "enrolled" && this.mayClass(who, l.cls); }

  // ---- where a class sits ----
  plan(cls: string): SrmPlan | undefined { return this.plans.find((p) => p.cls === cls); }
  room(by: string, cls: string, rows: number, columns: number): ScRes {
    if (!this.mayClass(by, cls)) return srmNo("not_allowed"); if (!srmIn(rows, SRM.seats.rows) || !srmIn(columns, SRM.seats.columns)) return srmNo("figure"); const old = this.plan(cls), day = this.school.today();
    if (!old) { this.plans.push({ cls, rows, columns, gaps: [], seats: {}, front: [], apart: [], by, day }); return { ok: true }; }
    const keep = (at: number): number | null => { const r = Math.floor(at / old.columns), c = at % old.columns; return r < rows && c < columns ? r * columns + c : null; }, seats: Record<string, number> = {};
    for (const [l, at] of Object.entries(old.seats)) { const x = keep(at); if (x !== null) seats[l] = x; } old.gaps = old.gaps.map(keep).filter((x): x is number => x !== null); Object.assign(old, { rows, columns, seats, by, day }); return { ok: true };
  }
  private change(by: string, cls: string): SrmPlan | ScRes { if (!this.mayClass(by, cls)) return srmNo("not_allowed"); return this.plan(cls) ?? srmNo("state"); }
  /** Puts a learner on a place. Whoever sat there takes the learner's old place, or stands without one. */
  sit(by: string, cls: string, learner: string, at: number | null): ScRes {
    const p = this.change(by, cls); if ("ok" in p) return p; if (!this.school.roll(cls).some((l) => l.id === learner)) return srmNo("no_learner"); const was = p.seats[learner];
    if (at === null) { delete p.seats[learner]; return { ok: true }; } if (!srmIn(at, [0, p.rows * p.columns - 1]) || p.gaps.includes(at)) return srmNo("no_place");
    const there = Object.keys(p.seats).find((l) => p.seats[l] === at && l !== learner); if (there) { if (was === undefined) delete p.seats[there]; else p.seats[there] = was; } p.seats[learner] = at; p.by = by; p.day = this.school.today(); return { ok: true };
  }
  gap(by: string, cls: string, at: number): ScRes { const p = this.change(by, cls); if ("ok" in p) return p; if (!srmIn(at, [0, p.rows * p.columns - 1])) return srmNo("no_place"); if (p.gaps.includes(at)) { p.gaps = p.gaps.filter((x) => x !== at); return { ok: true }; } if (Object.values(p.seats).includes(at)) return srmNo("place_taken"); p.gaps.push(at); return { ok: true }; }
  near(by: string, cls: string, learner: string, on: boolean): ScRes { const p = this.change(by, cls); if ("ok" in p) return p; if (!this.school.roll(cls).some((l) => l.id === learner)) return srmNo("no_learner"); p.front = p.front.filter((x) => x !== learner); if (on) p.front.push(learner); return { ok: true }; }
  apart(by: string, cls: string, a: string, b: string, on: boolean): ScRes {
    const p = this.change(by, cls); if ("ok" in p) return p; const r = this.school.roll(cls); if (a === b || ![a, b].every((x) => r.some((l) => l.id === x))) return srmNo("no_learner"); p.apart = p.apart.filter(([x, y]) => !((x === a && y === b) || (x === b && y === a)));
    if (on) { if (p.apart.length >= SRM.seats.apart_most) return srmNo("too_many"); p.apart.push([a, b]); } return { ok: true };
  }
  private close(p: SrmPlan, a: number, b: number): boolean { return Math.abs(Math.floor(a / p.columns) - Math.floor(b / p.columns)) <= 1 && Math.abs((a % p.columns) - (b % p.columns)) <= 1; }
  /** What the plan does not keep yet: near the front means the first two rows; apart means not side by side, before, behind or across. */
  notKept(cls: string): { front: string[]; apart: [string, string][]; standing: string[] } {
    const p = this.plan(cls), r = this.school.roll(cls).map((l) => l.id); if (!p) return { front: [], apart: [], standing: r };
    const at = (l: string): number | undefined => (r.includes(l) ? p.seats[l] : undefined);
    return { front: p.front.filter((l) => { const x = at(l); return x !== undefined && x >= 2 * p.columns; }), apart: p.apart.filter(([a, b]) => { const x = at(a), y = at(b); return x !== undefined && y !== undefined && this.close(p, x, y); }), standing: r.filter((l) => at(l) === undefined) };
  }
  /** A suggested plan by name, with "near the front" first and "apart" kept where there is room. Nothing changes until it is kept. */
  suggest(by: string, cls: string): Record<string, number> | null {
    const p = this.change(by, cls); if ("ok" in p) return null; const names = this.school.roll(cls).slice().sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1)).map((l) => l.id), out: Record<string, number> = {};
    const free = Array.from({ length: p.rows * p.columns }, (_, i) => i).filter((i) => !p.gaps.includes(i)), order = [...names.filter((l) => p.front.includes(l)), ...names.filter((l) => !p.front.includes(l))];
    const fine = (l: string, at: number): boolean => p.apart.every(([a, b]) => { const o = a === l ? b : b === l ? a : null; return o === null || out[o] === undefined || !this.close(p, at, out[o]!); });
    for (const l of order) { if (!free.length) break; const i = free.findIndex((at) => fine(l, at)); out[l] = free.splice(i < 0 ? 0 : i, 1)[0]!; } return out;
  }
  keep(by: string, cls: string, seats: Record<string, number>): ScRes {
    const p = this.change(by, cls); if ("ok" in p) return p; const r = this.school.roll(cls), l = Object.entries(seats); if (l.some(([x]) => !r.some((y) => y.id === x))) return srmNo("no_learner");
    if (new Set(l.map(([, a]) => a)).size !== l.length || l.some(([, a]) => !srmIn(a, [0, p.rows * p.columns - 1]) || p.gaps.includes(a))) return srmNo("no_place"); p.seats = { ...seats }; p.by = by; p.day = this.school.today(); return { ok: true };
  }

  // ---- one action for several learners ----
  /** Who an action reaches, and who it does not and why. `to` is a class for "move" and a help group for "help". */
  look(by: string, what: string, to: string, learners: readonly string[]): ScRes & Partial<SrmLook> {
    this.looked = null; const l = [...new Set(learners)]; if (!l.length || l.length > SRM.several.most) return srmNo("no_learner"); const g = this.helps.find((x) => x.id === to && !x.ended);
    if (what === "move") { if (!this.school.can(by, SCHOOL.record.enrol)) return srmNo("not_allowed"); if (!this.school.cls(to)) return srmNo("class"); } else if (what === "help") { if (!g) return srmNo("state"); if (g.lead !== by && !this.lead(by)) return srmNo("not_allowed"); } else return srmNo("state");
    const can: string[] = [], not: SrmLook["not"] = []; let room = g ? SRM.help.learners[1]! - g.learners.length : l.length;
    for (const x of l) { const k = this.school.learner(x), why = !k || k.state !== "enrolled" ? "no_learner" : what === "move" ? (k.cls === to ? "already" : "") : g!.learners.includes(x) ? "already" : !this.ofLearner(by, x) ? "not_allowed" : room <= 0 ? "too_many" : ""; if (why) not.push({ learner: x, why }); else { can.push(x); room--; } }
    this.looked = { key: `${by}|${what}|${to}`, can }; return { ok: true, can, not };
  }
  /** Does what was shown, for those shown, once. */
  doIt(by: string, what: string, to: string): ScRes & { done?: string[]; not?: SrmLook["not"] } {
    const k = this.looked; this.looked = null; if (!k || k.key !== `${by}|${what}|${to}`) return srmNo("look_first"); const done: string[] = [], not: SrmLook["not"] = [], g = this.helps.find((x) => x.id === to);
    for (const l of k.can) { if (what === "help") { g!.learners.push(l); done.push(l); continue; } const r = this.school.move(by, l, to); if (r.ok) done.push(l); else not.push({ learner: l, why: r.why! }); } return { ok: true, done, not };
  }

  // ---- extra help for a group ----
  addHelp(by: string, d: { name: string; aim: string; lead: string; subject: string; from: string; to: string; before: string }): ScRes {
    if (!this.school.can(by, SRM.write)) return srmNo("not_allowed"); if (!d.name.trim() || !d.aim.trim() || !d.subject.trim()) return srmNo("text_missing"); if (!["teacher", "head"].includes(this.school.role(d.lead) ?? "")) return srmNo("teacher"); if (this.school.role(by) === "teacher" && d.lead !== by) return srmNo("not_allowed");
    if (!scDayOk(d.from) || !scDayOk(d.to) || d.to <= d.from || Date.parse(d.to) - Date.parse(d.from) > SRM.help.days_most * 86_400_000) return srmNo("days"); if (!this.school.works.some((w) => w.id === d.before && w.subject === d.subject)) return srmNo("no_work");
    const id = `hg${++this.n}`; this.helps.push({ ...d, id, name: d.name.trim(), aim: d.aim.trim(), learners: [], after: null, by, ended: false }); return { ok: true, id };
  }
  private mine(by: string, id: string): SrmHelp | ScRes { const g = this.helps.find((x) => x.id === id && !x.ended); if (!g) return srmNo("state"); return g.lead === by || this.lead(by) ? g : srmNo("not_allowed"); }
  out(by: string, id: string, learner: string): ScRes { const g = this.mine(by, id); if ("ok" in g) return g; if (!g.learners.includes(learner)) return srmNo("no_learner"); g.learners = g.learners.filter((x) => x !== learner); return { ok: true }; }
  after(by: string, id: string, work: string): ScRes { const g = this.mine(by, id); if ("ok" in g) return g; if (work === g.before || !this.school.works.some((w) => w.id === work && w.subject === g.subject)) return srmNo("no_work"); g.after = work; return { ok: true }; }
  endHelp(by: string, id: string): ScRes { const g = this.mine(by, id); if ("ok" in g) return g; g.ended = true; return { ok: true }; }
  /** A mark given and confirmed, in basis points of the full marks; anything else is not known. */
  private share(work: string | null, learner: string): number | null { const w = this.school.works.find((x) => x.id === work), m = w && this.school.markOf(w.id, learner); return !w || !m || m.state !== "final" || m.points === null || m.excused ? null : scRound(BigInt(m.points) * 10000n, BigInt(w.max)); }
  /** What changed for each learner, by name; the average only from five known learners up. Shown to whoever leads it and to the head. */
  worked(who: string, id: string): { rows: { learner: string; before: number | null; after: number | null; change: number | null }[]; known: number; average: number | null } | null {
    const g = this.helps.find((x) => x.id === id); if (!g || (g.lead !== who && !this.lead(who))) return null; const name = (l: string): string => this.school.learner(l)?.name ?? "";
    const rows = g.learners.slice().sort((a, b) => (name(a) < name(b) ? -1 : name(a) > name(b) ? 1 : 0)).map((learner) => { const before = this.share(g.before, learner), after = this.share(g.after, learner); return { learner, before, after, change: before === null || after === null ? null : after - before }; }), k = rows.filter((r) => r.change !== null);
    const sum = k.reduce((n, r) => n + r.change!, 0); return { rows, known: k.length, average: k.length >= SRM.help.group_floor ? (sum < 0 ? -1 : 1) * scRound(BigInt(Math.abs(sum)), BigInt(k.length)) : null };
  }

  // ---- choosing courses ----
  /** For one student and one aim: what each course of a term adds, or what stops them now. */
  fits(learner: string, term: string, aim: string): { course: string; must: boolean; credits: number; stop: "" | "have_it" | "needs" | "clash" | "full"; missing: string[]; advice: SrmAdvice[] }[] {
    const P = this.paths, a = P?.aims.find((x) => x.id === aim); if (!P || !a) return []; const have = (code: string): boolean => P.done.some((d) => d.learner === learner && d.code === code), got = P.done.filter((d) => d.learner === learner).reduce((n, d) => n + d.credits, 0);
    return P.courses.filter((c) => c.term === term && !c.in.includes(learner)).map((c) => { const missing = c.needs.filter((n) => !have(n)); return { course: c.id, must: a.must.includes(c.code) && !have(c.code), credits: have(c.code) ? 0 : Math.min(c.credits, Math.max(0, a.credits - got)), missing,
      stop: have(c.code) ? "have_it" as const : missing.length ? "needs" as const : P.courses.some((x) => x.term === term && x.in.includes(learner) && sptClash(x.times, c.times)) ? "clash" as const : c.in.length >= c.places ? "full" as const : "" as const, advice: this.advices.filter((x) => x.course === c.id && x.learner === learner) }; });
  }
  /** One piece of advice from a teacher of the student for a course; writing again replaces their own. */
  advise(by: string, course: string, learner: string, words: string): ScRes { if (!this.ofLearner(by, learner)) return srmNo("not_allowed"); if (!this.paths?.courses.some((c) => c.id === course)) return srmNo("no_course"); this.advices = this.advices.filter((x) => !(x.course === course && x.learner === learner && x.by === by)); if (words.trim()) this.advices.push({ course, learner, by, words: words.trim() }); return { ok: true }; }
}
