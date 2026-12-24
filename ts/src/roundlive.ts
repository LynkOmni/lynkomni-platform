/** Patrol rounds (LynkGuard's engine, section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/protection.v1.json
 *  rounds). A person walks a list of points and scans each one. A scan shows the code was read at that time, never where the person
 *  was: no position is kept. Works offline and alone; a problem found on the way goes to LynkSentry only through onAlarm, handed in.
 *  LynkCCTV and LynkGate use these same rounds (section 9) and never build their own. */
import { GUARDING } from "./guarding.generated.js";
import type { GdAlarmName, GdLevel } from "./guardlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const RO = GUARDING.rounds;
export type RdProblem = keyof typeof RO.problems;
export interface RdRes { ok: boolean; why?: string; id?: string; missed?: string[]; again?: boolean; soon?: boolean }
/** walk_s: how long the way from the point before takes at least; 0 when it does not matter. */
export interface RdPoint { id: string; name: string; digest: string; walk_s: number }
export interface RdPlan { id: string; name: string; points: RdPoint[]; limit_s: number; by: string }
export interface RdMark { point: string; t: number; how: "scan" | "by_hand"; note: string; soon: boolean }
export interface RdFound { point: string | null; t: number; kind: RdProblem; note: string }
export interface RdRound { id: string; plan: string; due: number; who: string | null; started: number | null; marks: RdMark[]; found: RdFound[]; finished: { t: number; reason: string } | null; told: ("late" | "too_long" | "missed")[] }
export interface RdAlarm { id: string; about: string; alarm: GdAlarmName; level: GdLevel; t: number }

const rdNo = (why: string): RdRes => ({ ok: false, why });
const rdDigest = (code: string): string => shaHex(sha256(shaUtf8(code.trim())));

export class LiveRounds {
  plans: RdPlan[] = [];
  rounds: RdRound[] = [];
  onAlarm: (a: RdAlarm) => void = () => undefined;
  private n = 0;
  constructor(public people: readonly { id: string; role: string }[], public now: () => number, public tell: (what: "late" | "too_long" | "missed", round: RdRound) => void = () => undefined) {}

  private may(who: string, roles: readonly string[]): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && roles.includes(r); }
  plan(id: string): RdPlan | undefined { return this.plans.find((p) => p.id === id); }
  round(id: string): RdRound | undefined { return this.rounds.find((r) => r.id === id); }

  // ---- what the owner or a manager sets
  addPlan(x: { name: string; points: readonly { name: string; code: string; walk_s?: number }[]; limit_s: number; by: string }): RdRes {
    if (!this.may(x.by, RO.plan)) return rdNo("not_allowed");
    if (!x.name.trim() || x.points.some((p) => !p.name.trim())) return rdNo("name_missing");
    if (x.points.length < RO.points[0] || x.points.length > RO.points[1]) return rdNo("points");
    if (!Number.isSafeInteger(x.limit_s) || x.limit_s < RO.limit_s[0] || x.limit_s > RO.limit_s[1]) return rdNo("time");
    if (x.points.some((p) => !Number.isSafeInteger(p.walk_s ?? 0) || (p.walk_s ?? 0) < 0 || (p.walk_s ?? 0) > RO.walk_s_max)) return rdNo("time");
    if (x.points.some((p) => p.code.trim().length < RO.code_min)) return rdNo("code_short");
    const digests = x.points.map((p) => rdDigest(p.code));
    if (new Set(digests).size !== digests.length) return rdNo("same_code");
    const id = `rp${++this.n}`;
    this.plans.push({ id, name: x.name.trim(), points: x.points.map((p, i) => ({ id: `${id}-${i + 1}`, name: p.name.trim(), digest: digests[i]!, walk_s: p.walk_s ?? 0 })), limit_s: x.limit_s, by: x.by });
    return { ok: true, id };
  }
  /** One round to walk at a time, for a named person or for whoever takes it. */
  ask(plan: string, due: number, by: string, who: string | null = null): RdRes {
    if (!this.may(by, RO.plan)) return rdNo("not_allowed");
    if (!this.plan(plan)) return rdNo("no_plan");
    if (!Number.isSafeInteger(due)) return rdNo("time");
    if (who !== null && !this.may(who, RO.walk)) return rdNo("no_person");
    const id = `rd${++this.n}`;
    this.rounds.push({ id, plan, due, who, started: null, marks: [], found: [], finished: null, told: [] });
    return { ok: true, id };
  }

  // ---- walking it
  start(id: string, by: string): RdRes {
    const r = this.round(id);
    if (!r) return rdNo("no_round");
    if (r.started !== null) return r.who === by ? { ok: true } : rdNo("someone_has_it");
    if (!this.may(by, RO.walk)) return rdNo("not_allowed");
    if (r.who !== null && r.who !== by) return rdNo("not_yours");
    r.who = by; r.started = this.now();
    return { ok: true };
  }
  private walking(id: string, by: string): { r?: RdRound; no?: RdRes } {
    const r = this.round(id);
    if (!r) return { no: rdNo("no_round") };
    if (r.who !== by) return { no: rdNo("not_yours") };
    if (r.started === null) return { no: rdNo("not_started") };
    return r.finished ? { no: rdNo("finished") } : { r };
  }
  private mark(r: RdRound, p: RdPoint, t: number, how: RdMark["how"], note: string): RdRes {
    if (!Number.isSafeInteger(t) || t < r.started! || t > this.now() + RO.clock_s) return rdNo("time");
    if (r.marks.some((m) => m.point === p.id)) return { ok: true, id: p.id, again: true };      // twice is once; the first stays
    const before = r.marks.reduce((late, m) => Math.max(late, m.t), r.started!);
    const soon = t - before < p.walk_s;
    r.marks.push({ point: p.id, t, how, note, soon });
    return { ok: true, id: p.id, soon };
  }
  scan(id: string, by: string, code: string, t = this.now()): RdRes {
    const { r, no } = this.walking(id, by);
    if (!r) return no!;
    const digest = rdDigest(code), p = this.plan(r.plan)!.points.find((x) => x.digest === digest);
    return p ? this.mark(r, p, t, "scan", "") : rdNo("not_on_this_round");
  }
  /** The code is torn or the camera is broken: a reason is needed, and the point stays marked by hand. */
  byHand(id: string, by: string, point: string, reason: string, t = this.now()): RdRes {
    const { r, no } = this.walking(id, by);
    if (!r) return no!;
    const p = this.plan(r.plan)!.points.find((x) => x.id === point);
    if (!p) return rdNo("not_on_this_round");
    return reason.trim() ? this.mark(r, p, t, "by_hand", reason.trim()) : rdNo("reason_missing");
  }
  problem(id: string, by: string, x: { point: string | null; kind: RdProblem; note: string }): RdRes {
    const { r, no } = this.walking(id, by);
    if (!r) return no!;
    if (!(x.kind in RO.problems)) return rdNo("kind");
    if (x.point !== null && !this.plan(r.plan)!.points.some((p) => p.id === x.point)) return rdNo("not_on_this_round");
    if (x.kind === "other" && !x.note.trim()) return rdNo("note_missing");
    r.found.push({ point: x.point, t: this.now(), kind: x.kind, note: x.note.trim() });
    const alarm = RO.problems[x.kind] as GdAlarmName | null;
    if (alarm) this.onAlarm({ id: `${r.id}-${r.found.length}`, about: x.point ?? r.plan, alarm, level: GUARDING.alarms[alarm].level, t: this.now() });
    return { ok: true };
  }
  /** Never blocked: points not seen need a reason once, and those who planned it are told once. */
  finish(id: string, by: string, reason = ""): RdRes {
    const { r, no } = this.walking(id, by);
    if (!r) return no!;
    const missed = this.left(r).map((p) => p.id);
    if (missed.length && !reason.trim()) return { ok: false, why: "reason_missing", missed };
    r.finished = { t: this.now(), reason: reason.trim() };
    if (missed.length) this.once(r, "missed");
    return { ok: true, missed };
  }
  left(r: RdRound): RdPoint[] { return this.plan(r.plan)!.points.filter((p) => !r.marks.some((m) => m.point === p.id)); }

  // ---- telling the people who planned it
  private once(r: RdRound, what: "late" | "too_long" | "missed"): number {
    if (r.told.includes(what)) return 0;
    r.told.push(what); this.tell(what, r);
    return 1;
  }
  tick(): number {
    let told = 0;
    for (const r of this.rounds) {
      if (r.finished) continue;
      if (r.started === null) { if (this.now() > r.due + RO.late_s) told += this.once(r, "late"); }
      else if (this.now() > r.started + this.plan(r.plan)!.limit_s) told += this.once(r, "too_long");
    }
    return told;
  }

  /** The figures of one round, for the person who planned it and the one who walked it. */
  review(id: string, by: string): { points: number; seen: number; by_hand: number; soon: number; missed: number; problems: number; late_s: number; took_s: number | null } | null {
    const r = this.round(id);
    if (!r || (r.who !== by && !this.may(by, RO.plan))) return null;
    return { points: this.plan(r.plan)!.points.length, seen: r.marks.length, by_hand: r.marks.filter((m) => m.how === "by_hand").length, soon: r.marks.filter((m) => m.soon).length, missed: this.left(r).length, problems: r.found.length,
      late_s: r.started === null ? 0 : Math.max(0, r.started - r.due), took_s: r.finished && r.started !== null ? r.finished.t - r.started : null };
  }
}
