/** LynkSchool over the years (build section 9B; blueprint 78.18, 80.3, 80.4 and 80.10; rules in catalog/school.v1.json years), on
 *  LiveSchool: closing a year, a learner's record with its check code, moving to another school, returns to a ministry, flags for a
 *  named person, joining what devices did without internet, and moving in from another system. */
import { SCHOOL } from "./school.generated.js";
import { ENTERPRISE } from "./enterprise.generated.js";
import { moveInCheck, parseDate } from "./enterprise.js";
import type { CheckError, EnterpriseRegister } from "./enterprise.js";
import { scRound } from "./schoollive.js";
import type { LiveSchool, ScHere, ScRes } from "./schoollive.js";
import type { LiveSchoolCare } from "./schoolcare.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SYR = SCHOOL.years;
export type SyOutcome = (typeof SYR.year_end.outcomes)[number];
export interface SyYear { learner: string; year: string; cls: string; subjects: { subject: string; bp: number }[]; here_bp: number | null; outcome: SyOutcome; reason: string; by: string; from: string }
export interface SyRecord { id: string; learner: string; name: string; years: SyYear[]; average_bp: number | null; issued: string; by: string; digest: string; print: string; cancelled: { day: string; by: string; reason: string } | null }
export interface SyPack { school: string; learner: string; adult: boolean; years: SyYear[]; cards: { term: string; version: number; subjects: { subject: string; bp: number | null }[]; here_bp: number | null; comment: string }[]; health: { kind: string; what: string; act: string }[] | null; made: string; print: string }
export interface SyReturn { id: string; name: string; term: string; lines: { figure: string; total: number }[]; by: string; made: string; state: "draft" | "approved" | "sent" | "accepted" | "refused"; approved_by: string | null; corrects: string | null; print: string; answer: string }
export interface SyFlag { id: string; learner: string; reasons: { what: "away" | "marks" | "incidents"; n: number }[]; for: string; opened: number; done: { by: string; t: number; text: string; needed: boolean } | null }
export interface SyOp { device: string; seq: number; t: number; kind: "tick" | "mark"; by: string; a: { cls: string; day: string; part: number; learner: string; mark: ScHere; reason: string } | { work: string; learner: string; points: number } }
export interface SyClash { id: string; op: SyOp; kept: string; settled: { by: string; take: boolean } | null }

const syNo = (why: string): ScRes => ({ ok: false, why });
const syPrint = (o: unknown): string => shaHex(sha256(shaUtf8(JSON.stringify(o))));
const syCode = (c: string): string => shaHex(sha256(shaUtf8(`lynkschool\n${c.toUpperCase().replace(/[^A-Z0-9]/g, "")}`)));

export class LiveSchoolYears {
  years: SyYear[] = []; records: SyRecord[] = []; returns: SyReturn[] = []; flags: SyFlag[] = []; clashes: SyClash[] = [];
  packsOut: { learner: string; to: string; day: string; by: string; agreed: string; print: string }[] = [];
  /** Who each total counts: kept inside the school, never on the return. */
  private trace = new Map<string, Record<string, string[]>>();
  private seen = new Set<string>(); private n = 0;
  /** `code` gives a new unguessable code; `partner` is the signed register partner, when there is one. */
  constructor(public school: LiveSchool, public care: LiveSchoolCare, public name: string, private code: () => string, public partner: ((r: SyReturn) => void) | null = null) {}
  private lead(who: string): boolean { return this.school.can(who, SYR.year_end.decide); }
  private mayAsk(who: string, learner: string): boolean { const l = this.school.learner(learner); return !!l && ((l.adult && who === learner) || this.school.guardians.some((g) => g.learner === learner && g.person === who && g.limit === "none")); }

  // ---- the end of a year ----
  /** A head decides for one learner. The year's marks are the mean of the published cards' marks in each subject, rounded once. */
  closeYear(by: string, learner: string, year: string, terms: readonly string[], outcome: SyOutcome, next = "", reason = ""): ScRes {
    const l = this.school.learner(learner);
    if (!this.lead(by)) return syNo("not_allowed");
    if (!l || l.state !== "enrolled" || !l.cls) return syNo("no_learner");
    if (this.years.some((y) => y.learner === learner && y.year === year)) return syNo("closed");
    if (!(SYR.year_end.outcomes as readonly string[]).includes(outcome)) return syNo("outcome");
    if (outcome === "repeat" && !reason.trim()) return syNo("reason_missing");
    const cards = terms.map((t) => this.school.cards.find((c) => c.learner === learner && c.term === t && c.state === "published"));
    if (!terms.length || cards.some((c) => !c)) return syNo("card_missing");
    if (outcome === "up" && (!this.school.cls(next) || next === l.cls)) return syNo("class");
    const subjects = [...new Set(cards.flatMap((c) => c!.subjects.map((s) => s.subject)))].flatMap((subject) => { const b = cards.flatMap((c) => c!.subjects.filter((s) => s.subject === subject && s.bp !== null).map((s) => s.bp!)); return b.length ? [{ subject, bp: scRound(BigInt(b.reduce((a, x) => a + x, 0)), BigInt(b.length)) }] : []; });
    const ts = terms.map((t) => this.school.term(t)!), here = this.school.here(learner, ts.map((t) => t.from).sort()[0]!, ts.map((t) => t.to).sort().at(-1)!);
    const rec: SyYear = { learner, year, cls: this.school.cls(l.cls)!.name, subjects, here_bp: here.bp, outcome, reason: reason.trim(), by, from: this.name };
    if (outcome === "up") { const r = this.school.move(this.school.staff.find((s) => s.role === "head" || s.role === "owner")!.id, learner, next); if (!r.ok) return r; }
    if (outcome === "finished") { l.state = "finished"; l.left = { day: this.school.today(), reason: "finished" }; }
    this.years.push(rec); return { ok: true };
  }
  history(learner: string): SyYear[] { return this.years.filter((y) => y.learner === learner).sort((a, b) => (a.year < b.year ? -1 : 1)); }
  /** The mean over every subject of every year, rounded once. */
  average(learner: string): number | null { const b = this.history(learner).flatMap((y) => y.subjects.map((s) => s.bp)); return b.length ? scRound(BigInt(b.reduce((a, x) => a + x, 0)), BigInt(b.length)) : null; }

  // ---- the record and its check code ----
  issue(by: string, learner: string, asked: string): ScRes & { code?: string } {
    const l = this.school.learner(learner);
    if (!this.school.can(by, SYR.transcript.issue)) return syNo("not_allowed");
    if (!l || !this.mayAsk(asked, learner)) return syNo("may_not_ask");
    const years = structuredClone(this.history(learner)); if (!years.length) return syNo("no_years");
    const code = this.code(), id = `y${++this.n}`, r: SyRecord = { id, learner, name: l.name, years, average_bp: this.average(learner), issued: this.school.today(), by, digest: syCode(code), print: "", cancelled: null };
    r.print = syPrint([r.learner, r.name, r.years, r.average_bp, r.issued]); this.records.push(r); return { ok: true, id, code };
  }
  cancel(by: string, id: string, reason: string): ScRes {
    const r = this.records.find((x) => x.id === id);
    if (!this.school.can(by, SYR.transcript.issue)) return syNo("not_allowed");
    if (!r || r.cancelled) return syNo("no_record");
    if (!reason.trim()) return syNo("reason_missing");
    r.cancelled = { day: this.school.today(), by, reason: reason.trim() }; return { ok: true };
  }
  /** What anyone with the code may learn: whether it is real and still valid, from which school and for which years. */
  check(code: string): { real: false } | { real: true; valid: boolean; school: string; years: string[]; issued: string; print: string } {
    const r = this.records.find((x) => x.digest === syCode(code));
    return r ? { real: true, valid: !r.cancelled, school: this.name, years: r.years.map((y) => y.year), issued: r.issued, print: r.print } : { real: false };
  }

  // ---- moving to another school ----
  pack(by: string, learner: string, to: string, agreed: string, withHealth: boolean): ScRes & { pack?: SyPack } {
    const l = this.school.learner(learner);
    if (!this.lead(by)) return syNo("not_allowed");
    if (!l) return syNo("no_learner");
    if (!to.trim()) return syNo("school_missing");
    if (!this.mayAsk(agreed, learner)) return syNo("not_agreed");
    const cards = this.school.cards.filter((c) => c.learner === learner && c.state === "published").map((c) => ({ term: this.school.term(c.term)!.name, version: c.version, subjects: c.subjects.map(({ subject, bp }) => ({ subject, bp })), here_bp: c.here_bp, comment: c.comment }));
    const p: SyPack = { school: this.name, learner: l.name, adult: l.adult, years: structuredClone(this.history(learner)), cards, health: withHealth ? this.care.notes.filter((n) => n.learner === learner).map(({ kind, what, act }) => ({ kind, what, act })) : null, made: this.school.today(), print: "" };
    p.print = syPrint({ ...p, print: "" }); this.packsOut.push({ learner, to: to.trim(), day: p.made, by, agreed, print: p.print });
    return { ok: true, pack: p };
  }
  /** Takes a learner in with the record of the school before. One that was changed on the way is refused. */
  takeIn(by: string, p: SyPack, cls: string, guardian: string): ScRes {
    if (!this.lead(by)) return syNo("not_allowed");
    if (syPrint({ ...p, print: "" }) !== p.print) return syNo("changed_on_the_way");
    if (this.packsIn.has(p.print)) return syNo("already_in");
    const r = this.school.enrol(by, { name: p.learner, adult: p.adult, cls }); if (!r.ok) return r;
    if (!p.adult) this.school.addGuardian(by, r.id!, guardian, guardian, "");
    for (const y of p.years) this.years.push({ ...structuredClone(y), learner: r.id! });
    this.packsIn.add(p.print);
    if (p.health?.length) { this.care.agree(p.adult ? r.id! : guardian, r.id!, "health"); for (const h of p.health) this.care.addNote(by, { learner: r.id!, kind: h.kind as "allergy", what: h.what, act: h.act }); }
    return r;
  }
  private packsIn = new Set<string>();

  // ---- returns to a ministry ----
  /** Totals for a term: learners by class, in and out, sessions here, and free meals. Every total keeps who it counts, inside the school. */
  makeReturn(by: string, name: string, term: string, corrects = ""): ScRes {
    const t = this.school.term(term), S = this.school;
    if (!S.can(by, SYR.returns.make)) return syNo("not_allowed");
    if (!t || !name.trim()) return syNo("term");
    const old = this.returns.find((r) => r.id === corrects);
    if (corrects && (!old || !["sent", "accepted", "refused"].includes(old.state))) return syNo("nothing_to_correct");
    if (!corrects && this.returns.some((r) => r.term === term && r.name === name.trim() && r.state !== "draft")) return syNo("already_made");
    const who: Record<string, string[]> = {}, on = S.learners.filter((l) => l.since <= t.to && (!l.left || l.left.day >= t.from) && l.state !== "applied");
    for (const c of S.classes) who[`class:${c.name}`] = on.filter((l) => l.cls === c.id).map((l) => l.id);
    who["enrolled"] = on.map((l) => l.id); who["joined"] = on.filter((l) => l.since >= t.from).map((l) => l.id); who["left"] = on.filter((l) => l.left && l.left.day <= t.to).map((l) => l.id);
    const ses = on.map((l) => S.here(l.id, t.from, t.to)), lines = Object.entries(who).map(([figure, l]) => ({ figure, total: l.length }));
    lines.push({ figure: "sessions_here", total: ses.reduce((a, h) => a + h.here, 0) }, { figure: "sessions_absent", total: ses.reduce((a, h) => a + h.absent, 0) }, { figure: "sessions_excused", total: ses.reduce((a, h) => a + h.excused, 0) });
    const m = this.care.mealTotals(t.from, t.to); lines.push({ figure: "meals", total: m.served }, { figure: "meals_free", total: m.free });
    const id = `g${++this.n}`; this.returns = this.returns.filter((r) => !(r.term === term && r.name === name.trim() && r.state === "draft"));
    this.returns.push({ id, name: name.trim(), term, lines, by, made: S.today(), state: "draft", approved_by: null, corrects: corrects || null, print: "", answer: "" }); this.trace.set(id, who); return { ok: true, id };
  }
  /** What does not add up: classes against the whole school, learners with no register, days not finished. */
  problems(id: string): { what: "classes" | "no_register" | "register_open"; n: number }[] {
    const r = this.returns.find((x) => x.id === id), t = this.school.term(r?.term ?? ""), w = this.trace.get(id); if (!r || !t || !w) return [];
    const out: { what: "classes" | "no_register" | "register_open"; n: number }[] = [], by = Object.entries(w).filter(([k]) => k.startsWith("class:")).reduce((a, [, l]) => a + l.length, 0);
    if (by !== w["enrolled"]!.length) out.push({ what: "classes", n: w["enrolled"]!.length - by });
    const none = w["enrolled"]!.filter((l) => !this.school.here(l, t.from, t.to).sessions).length; if (none) out.push({ what: "no_register", n: none });
    const open = this.school.sessions.filter((s) => s.day >= t.from && s.day <= t.to && this.school.roll(s.cls).some((l) => l.since <= s.day && !s.ticks[l.id])).length; if (open) out.push({ what: "register_open", n: open });
    return out;
  }
  counts(who: string, id: string, figure: string): string[] | null { return this.school.can(who, SYR.returns.make) ? this.trace.get(id)?.[figure] ?? null : null; }
  /** Approved by someone else; what does not add up needs their words. */
  approveReturn(id: string, by: string, words = ""): ScRes {
    const r = this.returns.find((x) => x.id === id);
    if (!this.school.can(by, SYR.returns.approve)) return syNo("not_allowed");
    if (!r || r.state !== "draft") return syNo("nothing_waiting");
    if (r.by === by) return syNo("own_work");
    if (this.problems(id).length && !words.trim()) return syNo("does_not_add_up");
    r.state = "approved"; r.approved_by = by; r.print = syPrint([r.name, r.term, r.lines, r.corrects, words.trim()]); return { ok: true };
  }
  /** Through the signed partner, whose answer alone accepts or refuses it. Without one, the school sends the file itself and it stays approved. */
  send(id: string, by: string): ScRes {
    const r = this.returns.find((x) => x.id === id);
    if (!this.school.can(by, SYR.returns.approve)) return syNo("not_allowed");
    if (!r || r.state !== "approved") return syNo("nothing_waiting");
    if (!this.partner) return syNo("no_partner");
    r.state = "sent"; this.partner(structuredClone(r)); return { ok: true };
  }
  answer(id: string, ok: boolean, text = ""): ScRes { const r = this.returns.find((x) => x.id === id); if (!r || !["sent", "accepted", "refused"].includes(r.state)) return syNo("no_return"); if (r.state === "sent") { r.state = ok ? "accepted" : "refused"; r.answer = text; } return { ok: true }; }

  // ---- early warning ----
  /** Looks for learners who may be struggling. `before` is the term to compare marks with. Each flag goes to one named person. */
  look(term: string, before: string, to: string): SyFlag[] {
    const t = this.school.term(term), made: SyFlag[] = [];
    if (!t || !this.school.can(to, SYR.early.look)) return made;
    const away = new Map(this.school.toCheck(term).map((x) => [x.learner, x.n])), mean = (l: string, x: string): number | null => { const c = this.school.cards.find((y) => y.learner === l && y.term === x && y.state === "published"), b = c?.subjects.flatMap((s) => (s.bp === null ? [] : [s.bp])) ?? []; return b.length ? scRound(BigInt(b.reduce((a, y) => a + y, 0)), BigInt(b.length)) : null; };
    for (const l of this.school.learners.filter((x) => x.state === "enrolled")) {
      const reasons: SyFlag["reasons"] = [], a = away.get(l.id), was = mean(l.id, before), is = mean(l.id, term);
      if (a !== undefined) reasons.push({ what: "away", n: a });
      if (was !== null && is !== null && was - is >= SYR.early.drop_bp) reasons.push({ what: "marks", n: was - is });
      const i = this.care.reports.filter((r) => ["accident", "behaviour", "property"].includes(r.kind) && r.about.includes(l.id)).length; if (i >= SYR.early.incidents) reasons.push({ what: "incidents", n: i });
      if (!reasons.length || this.flags.some((f) => f.learner === l.id && (!f.done || JSON.stringify(f.reasons) === JSON.stringify(reasons)))) continue;
      const f: SyFlag = { id: `f${++this.n}`, learner: l.id, reasons, for: to, opened: this.school.now(), done: null }; this.flags.push(f); made.push(f);
    }
    return made;
  }
  done(id: string, by: string, needed: boolean, text: string): ScRes {
    const f = this.flags.find((x) => x.id === id && !x.done);
    if (!f) return syNo("no_flag");
    if (f.for !== by) return syNo("not_allowed");
    if (!text.trim()) return syNo("text_missing");
    f.done = { by, t: this.school.now(), text: text.trim(), needed }; return { ok: true };
  }

  // ---- the keeper device: joining what was done without internet ----
  /** Joins what devices did, in the order it was done. The same one twice changes nothing. What differs from what is there waits for a person. */
  join(ops: readonly SyOp[]): { joined: number; twice: number; clash: number; refused: { op: SyOp; why: string }[] } {
    const out = { joined: 0, twice: 0, clash: 0, refused: [] as { op: SyOp; why: string }[] };
    for (const op of [...ops].sort((a, b) => a.t - b.t || (a.device < b.device ? -1 : a.device > b.device ? 1 : a.seq - b.seq))) {
      const key = `${op.device}:${op.seq}`;
      if (this.seen.has(key)) { out.twice++; continue; }
      const had = this.there(op);
      if (had !== null && had !== this.says(op) && !("reason" in op.a && op.a.reason.trim())) { this.clashes.push({ id: `d${++this.n}`, op, kept: had, settled: null }); out.clash++; this.seen.add(key); continue; }
      const r = this.put(op, op.by); if (r.ok) { out.joined++; this.seen.add(key); } else out.refused.push({ op, why: r.why! });
    }
    return out;
  }
  private says(op: SyOp): string { return "mark" in op.a ? op.a.mark : String(op.a.points); }
  private there(op: SyOp): string | null { const a = op.a; return "mark" in a ? this.school.session(a.cls, a.day, a.part)?.ticks[a.learner]?.at(-1)?.mark ?? null : (() => { const m = this.school.markOf(a.work, a.learner); return m?.state === "final" ? String(m.points) : null; })(); }
  private put(op: SyOp, by: string, why = ""): ScRes { const a = op.a; return "mark" in a ? this.school.tick(by, a.cls, a.day, a.learner, a.mark, a.reason || why, a.part, op.t) : this.school.mark(by, a.work, a.learner, a.points, "", why); }
  /** A head, or the one who did it, settles a difference: what is there stays, or the other is taken, with the reason. */
  settle(id: string, by: string, take: boolean, reason: string): ScRes {
    const c = this.clashes.find((x) => x.id === id && !x.settled);
    if (!c) return syNo("nothing_waiting");
    if (!this.lead(by) && by !== c.op.by) return syNo("not_allowed");
    if (!reason.trim()) return syNo("reason_missing");
    if (take) { const r = this.put(c.op, c.op.by, reason.trim()); if (!r.ok) return r; }
    c.settled = { by, take }; return { ok: true };
  }

  // ---- moving in from another system ----
  /** Checks a file of learners, or of marks of earlier years. Nothing joins while the report shows an error. */
  checkFile(kind: "learners" | "past_marks", header: readonly string[], rows: readonly (readonly string[])[], format = "iso"): { ok: boolean; errors: CheckError[] } {
    const r = moveInCheck(ENTERPRISE as unknown as EnterpriseRegister, kind, header, rows, 0, format, { learners: [...this.refs.keys()] }), at = (c: string): number => header.indexOf(c), errors = [...r.errors];
    rows.forEach((x, i) => {
      if (kind === "learners") { if (at("class") >= 0 && x[at("class")]?.trim() && !this.school.classes.some((c) => c.name.toLowerCase() === x[at("class")]!.trim().toLowerCase())) errors.push({ row: i + 1, column: "class", issue: "unknown_ref" }); if (this.refs.has((x[at("ref")] ?? "").trim())) errors.push({ row: i + 1, column: "ref", issue: "duplicate_ref" }); }
      else if (Number(x[at("mark")]) > 100) errors.push({ row: i + 1, column: "mark", issue: "bad_number" });
    });
    return { ok: !errors.length, errors };
  }
  private refs = new Map<string, string>();
  moveIn(by: string, kind: "learners" | "past_marks", header: readonly string[], rows: readonly (readonly string[])[], format = "iso"): ScRes & { n?: number; errors?: CheckError[] } {
    if (!this.lead(by)) return syNo("not_allowed");
    const c = this.checkFile(kind, header, rows, format); if (!c.ok) return { ...syNo("report_has_errors"), errors: c.errors };
    const get = (r: readonly string[], k: string): string => (r[header.indexOf(k)] ?? "").trim();
    if (kind === "learners") {
      for (const r of rows) {
        const cls = this.school.classes.find((x) => x.name.toLowerCase() === get(r, "class").toLowerCase())!, adult = ["1", "yes", "true"].includes(get(r, "adult").toLowerCase());
        const e = this.school.enrol(by, { name: get(r, "name"), adult, cls: cls.id, since: parseDate(get(r, "start_on"), format)! }); if (!e.ok) return { ...e, n: this.refs.size };
        this.refs.set(get(r, "ref"), e.id!); const g = get(r, "guardian_ref"); if (g) this.school.addGuardian(by, e.id!, g, get(r, "household") || g, "");
      }
    } else for (const r of rows) {
      const learner = this.refs.get(get(r, "learner_ref"))!, year = get(r, "year"), bp = Number(get(r, "mark")) * 100;
      let y = this.years.find((x) => x.learner === learner && x.year === year); if (!y) { y = { learner, year, cls: "", subjects: [], here_bp: null, outcome: "up", reason: "", by, from: "move_in" }; this.years.push(y); }
      y.subjects.push({ subject: get(r, "subject"), bp });
    }
    return { ok: true, n: rows.length };
  }
}
