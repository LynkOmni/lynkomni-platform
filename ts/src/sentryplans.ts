/** LynkSentry's response plans, "are you safe?" checks and reviews afterwards (section 7B; rules in catalog/protection.v1.json
 *  playbooks, safe_check and after_review), on LiveSentry. It brings in no other service: who is in a place is handed in as a list of
 *  people, never as positions. */
import { GUARDING } from "./guarding.generated.js";
import type { LiveSentry, SnIncident, SnKind, SnRes } from "./sentrylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const PB = GUARDING.playbooks, SC = GUARDING.safe_check, AR = GUARDING.after_review;
export interface SpStep { text: string; role: string; within_s: number; must: boolean }
export interface SpPlan { id: string; kind: SnKind; version: number; steps: SpStep[]; by: string; state: "draft" | "approved" | "replaced"; approved_by: string | null }
export interface SpDone { t: number; by: string; how: "done" | "skipped"; reason: string }
export interface SpRun { incident: string; plan: string; started: number; done: (SpDone | null)[] }
export interface SpLine extends SpStep { n: number; due: number; done: SpDone | null; late: boolean }
export type SpAnswer = (typeof SC.answers)[number];
export interface SpCheck { id: string; about: string; by: string; opened: number; asked: string[]; rounds: number; last: number; answers: Record<string, { answer: SpAnswer; t: number; by: string }>; ended: number | null; kept: SpCount | null }
export interface SpCount { asked: number; safe: number; need_help: number; no_answer: number }
export interface SpAction { text: string; who: string; day: string; done: { t: number; by: string } | null }
export interface SpReview { incident: string; by: string; well: string; better: string; actions: SpAction[]; figures: NonNullable<ReturnType<LiveSentry["review"]>> & { steps: number; late: number; skipped: number }; state: "draft" | "approved"; approved_by: string | null; fingerprint: string | null }

const spNo = (why: string): SnRes => ({ ok: false, why });
const spDay = (d: string): boolean => { const t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d; };

export class LiveSentryPlans {
  plans: SpPlan[] = [];
  runs: SpRun[] = [];
  checks: SpCheck[] = [];
  reviews: SpReview[] = [];
  private n = 0;
  constructor(public desk: LiveSentry, public ask: (person: string, check: SpCheck) => void = () => undefined) {
    desk.holds = (i) => (this.open(i.id).some((l) => l.must) ? "steps_open" : null);
  }

  private role(who: string): string { return this.desk.people.find((p) => p.id === who)?.role ?? ""; }
  private may(who: string, list: readonly string[]): boolean { return list.includes(this.role(who)); }

  // ---- response plans ----
  write(kind: SnKind, by: string, steps: readonly SpStep[]): SnRes {
    if (!this.may(by, PB.write)) return spNo("not_allowed");
    if (!steps.length || steps.length > PB.steps_max) return spNo("steps");
    const [lo, hi] = PB.within_s_range;
    for (const s of steps) {
      if (!s.text.trim()) return spNo("step_text");
      if (!this.desk.people.some((p) => p.role === s.role)) return spNo("nobody_for_step");
      if (!Number.isInteger(s.within_s) || s.within_s < lo || s.within_s > hi) return spNo("step_time");
    }
    const version = 1 + Math.max(0, ...this.plans.filter((p) => p.kind === kind).map((p) => p.version));
    const id = `p${++this.n}`;
    this.plans.push({ id, kind, version, steps: steps.map((s) => ({ ...s, text: s.text.trim() })), by, state: "draft", approved_by: null });
    return { ok: true, id };
  }

  /** Someone other than the writer approves. The version before it stays on record, and incidents already running keep it. */
  approve(id: string, by: string): SnRes {
    const p = this.plans.find((x) => x.id === id);
    if (!p || p.state !== "draft") return spNo("no_draft");
    if (!this.may(by, PB.approve)) return spNo("not_allowed");
    if (p.by === by) return spNo("own_work");
    if (this.plans.some((x) => x.kind === p.kind && x.state === "approved" && x.version > p.version)) return spNo("newer_plan");
    for (const x of this.plans) if (x.kind === p.kind && x.state === "approved") x.state = "replaced";
    p.state = "approved"; p.approved_by = by;
    return { ok: true, id };
  }

  /** Starts the plan of every open incident. When an incident turns into another kind, that kind's plan joins it. */
  follow(): number {
    let started = 0;
    for (const i of this.desk.incidents) {
      if (i.closed) continue;
      const p = this.plans.find((x) => x.kind === i.kind && x.state === "approved");
      if (!p || this.runs.some((r) => r.incident === i.id && this.plan(r).kind === i.kind)) continue;
      this.runs.push({ incident: i.id, plan: p.id, started: this.desk.now(), done: p.steps.map(() => null) });
      started++;
    }
    return started;
  }

  private plan(r: SpRun): SpPlan { return this.plans.find((p) => p.id === r.plan)!; }
  /** The steps of an incident in order, with when each is due and whether it is or was late. */
  lines(incident: string): SpLine[] {
    const out: SpLine[] = [], end = this.desk.incident(incident)?.closed?.t ?? this.desk.now();   // time stops when the incident closes
    for (const r of this.runs.filter((x) => x.incident === incident)) {
      this.plan(r).steps.forEach((s, k) => {
        const due = r.started + s.within_s, done = r.done[k] ?? null;
        out.push({ ...s, n: out.length, due, done, late: (done ? done.t : end) > due });
      });
    }
    return out;
  }
  open(incident: string): SpLine[] { return this.lines(incident).filter((l) => !l.done); }

  private settle(incident: string, n: number, by: string, how: SpDone["how"], reason: string): SnRes {
    const i = this.desk.incident(incident), l = this.lines(incident)[n];
    if (!i || i.closed || !l) return spNo("no_step");
    if (l.done) return spNo("step_done");
    if (this.role(by) !== l.role && i.has !== by && !this.may(by, PB.approve)) return spNo("not_allowed");
    let k = n;
    for (const r of this.runs.filter((x) => x.incident === incident)) {
      if (k < r.done.length) { r.done[k] = { t: this.desk.now(), by, how, reason }; break; }
      k -= r.done.length;
    }
    this.desk.sign(incident, by);
    return { ok: true };
  }
  done(incident: string, n: number, by: string): SnRes { return this.settle(incident, n, by, "done", ""); }
  skip(incident: string, n: number, by: string, reason: string): SnRes {
    return reason.trim() ? this.settle(incident, n, by, "skipped", reason.trim()) : spNo("reason_missing");
  }

  // ---- are you safe? ----
  /** Asks everyone in a place. `people` is a list of names from whoever knows who is there; no position comes in or is kept. */
  askSafe(about: string, by: string, people: readonly string[]): SnRes {
    if (!this.may(by, SC.ask)) return spNo("not_allowed");
    const asked = [...new Set(people)];
    if (!about.trim()) return spNo("place_missing");
    if (!asked.length) return spNo("nobody");
    if (this.checks.some((c) => c.ended === null && c.about === about.trim())) return spNo("already_asking");
    const c: SpCheck = { id: `c${++this.n}`, about: about.trim(), by, opened: this.desk.now(), asked, rounds: 1, last: this.desk.now(), answers: {}, ended: null, kept: null };
    this.checks.push(c);
    for (const p of asked) this.ask(p, c);
    return { ok: true, id: c.id };
  }

  /** The person's own answer. Needing help becomes an SOS at once; an answer may change, and a later "safe" is written on that SOS. */
  answer(id: string, who: string, answer: SpAnswer): SnRes { return this.put(id, who, answer, who); }
  /** Someone at the desk spoke to a person who did not answer: kept under the name of who spoke to them. */
  spoke(id: string, by: string, who: string, answer: SpAnswer): SnRes { return this.may(by, SC.ask) ? this.put(id, who, answer, by) : spNo("not_allowed"); }
  private put(id: string, who: string, answer: SpAnswer, by: string): SnRes {
    const c = this.checks.find((x) => x.id === id);
    if (!c || c.kept || !c.asked.includes(who)) return spNo("not_asked");
    if (!(SC.answers as readonly string[]).includes(answer)) return spNo("answer");
    const before = c.answers[who]?.answer, t = this.desk.now();
    if (before === answer) return { ok: true };
    c.answers[who] = { answer, t, by };
    if (answer === "need_help") return this.desk.raise({ id: `safe:${id}:${who}:${t}`, about: who, alarm: "sos", level: "urgent", t });
    if (before === "need_help") { const i = this.desk.incidents.find((x) => !x.closed && x.kind === "sos" && x.about === who); if (i && by === who) this.desk.safe(i.id, who); }
    return { ok: true };
  }

  count(id: string): SpCount | null {
    const c = this.checks.find((x) => x.id === id);
    if (!c) return null;
    if (c.kept) return { ...c.kept };
    const a = Object.values(c.answers), safe = a.filter((x) => x.answer === "safe").length;
    return { asked: c.asked.length, safe, need_help: a.length - safe, no_answer: c.asked.length - a.length };
  }
  silent(id: string): string[] { const c = this.checks.find((x) => x.id === id); return c && !c.kept ? c.asked.filter((p) => !c.answers[p]) : []; }

  /** Asks those who have not answered again, a few times only; after 30 days only the numbers are left. */
  tick(): number {
    let asked = 0;
    const t = this.desk.now();
    for (const c of this.checks) {
      if (c.ended !== null) {
        if (!c.kept && t - c.ended >= SC.keep_days * 86400) { c.kept = this.count(c.id)!; c.asked = []; c.answers = {}; }
        continue;
      }
      const left = this.silent(c.id);
      if (!left.length || c.rounds >= SC.rounds_max || t - c.last < SC.ask_again_s) continue;
      c.rounds++; c.last = t;
      for (const p of left) { this.ask(p, c); asked++; }
    }
    return asked;
  }

  /** A person ends the check. While someone has not answered, only an owner or manager may, so nobody is forgotten by accident. */
  end(id: string, by: string): SnRes {
    const c = this.checks.find((x) => x.id === id);
    if (!c || c.ended !== null) return spNo("no_check");
    if (!this.may(by, SC.ask)) return spNo("not_allowed");
    if (this.silent(id).length && !this.may(by, AR.approve)) return spNo("no_answer_left");
    c.ended = this.desk.now();
    return { ok: true };
  }

  // ---- the review afterwards ----
  private figures(i: SnIncident): SpReview["figures"] {
    const l = this.lines(i.id);
    return { ...this.desk.review(i.id)!, steps: l.length, late: l.filter((x) => x.late && x.done?.how !== "skipped").length, skipped: l.filter((x) => x.done?.how === "skipped").length };
  }
  draftReview(incident: string, by: string, well: string, better: string, actions: readonly { text: string; who: string; day: string }[]): SnRes {
    const i = this.desk.incident(incident);
    if (!i || !i.closed) return spNo("still_open");
    if (!this.may(by, AR.write)) return spNo("not_allowed");
    const had = this.reviews.find((r) => r.incident === incident);
    if (had?.state === "approved") return spNo("review_approved");
    if (!well.trim() || !better.trim()) return spNo("words_missing");
    for (const a of actions) {
      if (!a.text.trim()) return spNo("action_text");
      if (!this.desk.people.some((p) => p.id === a.who)) return spNo("action_person");
      if (!spDay(a.day)) return spNo("action_day");
    }
    this.reviews = this.reviews.filter((r) => r !== had);
    this.reviews.push({ incident, by, well: well.trim(), better: better.trim(), actions: actions.map((a) => ({ ...a, text: a.text.trim(), done: null })), figures: this.figures(i), state: "draft", approved_by: null, fingerprint: null });
    return { ok: true, id: incident };
  }
  approveReview(incident: string, by: string): SnRes {
    const r = this.reviews.find((x) => x.incident === incident);
    if (!r || r.state !== "draft") return spNo("no_draft");
    if (!this.may(by, AR.approve)) return spNo("not_allowed");
    if (r.by === by) return spNo("own_work");
    r.figures = this.figures(this.desk.incident(incident)!);
    r.state = "approved"; r.approved_by = by;
    r.fingerprint = shaHex(sha256(shaUtf8(JSON.stringify([r.incident, r.by, by, r.well, r.better, r.actions.map((a) => [a.text, a.who, a.day]), r.figures]))));
    return { ok: true };
  }
  actionDone(incident: string, n: number, by: string): SnRes {
    const r = this.reviews.find((x) => x.incident === incident), a = r?.actions[n];
    if (!r || r.state !== "approved" || !a || a.done) return spNo("no_action");
    if (a.who !== by && !this.may(by, AR.approve)) return spNo("not_allowed");
    a.done = { t: this.desk.now(), by };
    return { ok: true };
  }
  overdue(today: string): { incident: string; action: SpAction }[] {
    return this.reviews.filter((r) => r.state === "approved").flatMap((r) => r.actions.filter((a) => !a.done && a.day < today).map((action) => ({ incident: r.incident, action })));
  }
}
