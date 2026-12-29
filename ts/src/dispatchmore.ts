/** More of LynkMotion's dispatch (section 7B; catalog/motion.v1.json day): jobs put in by hand or pasted, the plan of the day kept beside
 *  what really happened, and short notes between a job's driver and the office. On ts/src/dispatchlive.ts. A note is part of its job,
 *  never a chat, and no customer's contact is kept. Whole numbers only; times are UTC seconds. */
import type { DsJob, DsPlan, DsProof, DsRes, LiveDispatch } from "./dispatchlive.js";
import type { LocPlace } from "./location.js";
import { MOTION } from "./motion.generated.js";

const DMO = MOTION.day, dmoNo = (why: string): DsRes => ({ ok: false, why });
export type DmoQuick = (typeof DMO.notes.quick)[number];
export interface DmoNote { id: string; job: string; by: string; t: number; quick: DmoQuick | null; text: string }
export interface DmoKept { driver: string; day: string; by: string; t: number; stops: { job: string; arrive: number; late_ok: number | null }[] }
/** `differs_s`: later than planned is above 0. Null where the driver made no mark. */
export interface DmoRow { job: string; planned: number | null; order: number | null; came: number | null; really: number | null; differs_s: number | null; state: DsJob["state"] }
export interface DmoNew { ref: string; place: LocPlace; from?: number; to?: number; load?: number; proof?: DsProof }

/** An email address, or seven figures and more in one run: a customer's details do not belong here. */
export const dmoContact = (s: string): boolean => /\S+@\S+\.\S+/.test(s) || /(?:\p{Nd}[\s().+-]*){7,}/u.test(s);
const dmoMinute = (s: string): number | null | undefined => { if (!s.trim()) return undefined; const m = /^(\d{1,2}):([0-5]\d)$/.exec(s.trim()); return m && Number(m[1]) < 24 ? (Number(m[1]) * 60 + Number(m[2])) * 60 : null; };

export class LiveDispatchDay {
  notes: DmoNote[] = []; kept: DmoKept[] = []; private n = 0;
  constructor(readonly D: LiveDispatch, private offset_s: () => number = () => 0) {}
  private boss(who: string): boolean { return (MOTION.roles.dispatch as readonly string[]).includes(this.D.people.find((p) => p.id === who)?.role ?? ""); }
  /** The day where the business is, and its first second. */
  day(t = this.D.now()): string { return new Date((t + this.offset_s()) * 1000).toISOString().slice(0, 10); }
  start(t = this.D.now()): number { return Date.parse(`${this.day(t)}T00:00:00Z`) / 1000 - this.offset_s(); }

  // ---- jobs by hand ----
  /** One row as it was typed. `find` knows the business's own places by name; two figures are a place too. */
  read(r: { ref: string; place: string; from: string; to: string; load: string }, find: (name: string) => LocPlace | null): DmoNew | { why: string } {
    const ref = r.ref.trim(); if (!ref) return { why: "ref_missing" }; if (dmoContact(ref)) return { why: "contact" };
    const m = /^\s*(-?\d{1,2}(?:\.\d{1,6})?)\s*[, ]\s*(-?\d{1,3}(?:\.\d{1,6})?)\s*$/.exec(r.place), micro = (x: string): number => { const [a = "0", b = ""] = x.replace("-", "").split("."); return (x.startsWith("-") ? -1 : 1) * (Number(a) * 1_000_000 + Number(b.padEnd(6, "0"))); };
    const at: LocPlace | null = m ? [micro(m[1]!), micro(m[2]!)] : find(r.place.trim()); if (!at || Math.abs(at[0]) > 90_000_000 || Math.abs(at[1]) > 180_000_000) return { why: "place" };
    const a = dmoMinute(r.from), b = dmoMinute(r.to); if (a === null || b === null) return { why: "time" }; const load = r.load.trim(); if (load && !/^\d{1,6}$/.test(load)) return { why: "not_whole" }; const s = this.start(); if (a !== undefined && b !== undefined && b < a) return { why: "window" };
    return { ref, place: at, ...(a === undefined ? {} : { from: s + a }), ...(b === undefined ? {} : { to: s + b }), ...(load ? { load: Number(load) } : {}) };
  }
  put(by: string, x: DmoNew): DsRes { if (!this.boss(by)) return dmoNo("not_allowed"); return this.D.add({ ...x, proof: x.proof ?? "code", by }); }
  /** Pasted rows: reference, place, from, to, load. All are looked at first; none goes in while one has a mistake. */
  paste(by: string, text: string, find: (name: string) => LocPlace | null): { ok: boolean; put: string[]; bad: { row: number; why: string }[] } {
    if (!this.boss(by)) return { ok: false, put: [], bad: [{ row: 0, why: "not_allowed" }] }; const lines = text.split(/\r?\n/).filter((x) => x.trim()), bad: { row: number; why: string }[] = [], good: DmoNew[] = []; if (!lines.length || lines.length > DMO.paste_most) return { ok: false, put: [], bad: [{ row: 0, why: lines.length ? "too_many" : "ref_missing" }] };
    lines.forEach((l, i) => { const [ref = "", place = "", from = "", to = "", load = ""] = l.split(l.includes("\t") ? "\t" : /[;؛；]/), r = this.read({ ref, place, from, to, load }, find); if ("why" in r) { bad.push({ row: i + 1, why: r.why }); return; } if (good.some((g) => g.ref === r.ref) || this.D.jobs.some((j) => j.ref === r.ref && j.state !== "cancelled")) { bad.push({ row: i + 1, why: "already_there" }); return; } good.push(r); });
    if (bad.length) return { ok: false, put: [], bad }; return { ok: true, put: good.map((g) => this.put(by, g).id!), bad };
  }

  // ---- the plan beside what happened ----
  /** Keeps the plan a dispatcher agreed for a driver today; a later one takes its place only before the first stop was reached. */
  agree(by: string, driver: string, p: DsPlan): DsRes {
    if (!this.boss(by)) return dmoNo("not_allowed"); if (!p.stops.length) return dmoNo("no_job"); const day = this.day(), old = this.kept.find((k) => k.driver === driver && k.day === day); if (old && old.stops.some((s) => this.came(s.job, driver, day) !== null)) return dmoNo("started");
    this.kept = this.kept.filter((k) => k !== old); this.kept.push({ driver, day, by, t: this.D.now(), stops: p.stops.map((s) => ({ job: s.job, arrive: s.arrive, late_ok: this.D.job(s.job)?.to ?? null })) }); return { ok: true };
  }
  private came(job: string, driver: string, day: string): number | null { return this.D.job(job)?.log.find((l) => l.state === "arrived" && l.by === driver && this.day(l.t) === day)?.t ?? null; }
  /** Every planned stop, and every other job the driver reached that day, in the order of the plan and then of the day. */
  beside(who: string, driver: string, day = this.day()): { rows: DmoRow[]; on_time: number; known: number } | null {
    const k = this.kept.find((x) => x.driver === driver && x.day === day); if (!k || (!this.boss(who) && who !== driver)) return null;
    const extra = this.D.jobs.filter((j) => !k.stops.some((s) => s.job === j.id) && this.came(j.id, driver, day) !== null), order = [...k.stops.map((s) => s.job), ...extra.map((j) => j.id)].map((id) => ({ id, t: this.came(id, driver, day) })).filter((x): x is { id: string; t: number } => x.t !== null).sort((a, b) => a.t - b.t);
    const row = (id: string, planned: number | null, i: number | null): DmoRow => { const c = this.came(id, driver, day), at = order.findIndex((x) => x.id === id); return { job: id, planned, order: i, came: c, really: at < 0 ? null : at + 1, differs_s: c === null || planned === null ? null : c - planned, state: this.D.job(id)!.state }; };
    const rows = [...k.stops.map((s, i) => row(s.job, s.arrive, i + 1)), ...extra.sort((a, b) => this.came(a.id, driver, day)! - this.came(b.id, driver, day)!).map((j) => row(j.id, null, null))], known = rows.filter((r) => r.differs_s !== null);
    return { rows, known: known.length, on_time: known.filter((r) => r.differs_s! <= DMO.plan.on_time_s).length };
  }

  // ---- notes on a job ----
  private mayNote(who: string, j: DsJob | undefined): boolean { return !!j && (this.boss(who) || j.driver === who); }
  say(by: string, job: string, x: { quick?: DmoQuick; text?: string }, t = this.D.now()): DsRes {
    const j = this.D.job(job); if (!this.mayNote(by, j)) return dmoNo("not_allowed"); const text = (x.text ?? "").trim(); if (!x.quick && !text) return dmoNo("text_missing"); if (t > this.D.now()) return dmoNo("time");
    if (text && !this.boss(by) && j!.state === "on_the_way") return dmoNo("driving"); if (text.length > DMO.notes.text_max) return dmoNo("too_long"); if (dmoContact(text)) return dmoNo("contact"); if (this.notes.filter((n) => n.job === job).length >= DMO.notes.most) return dmoNo("too_many");
    const id = `n${++this.n}`; this.notes.push({ id, job, by, t, quick: x.quick ?? null, text: x.quick ? "" : text }); return { ok: true, id };
  }
  read_notes(who: string, job: string): DmoNote[] { return this.mayNote(who, this.D.job(job)) ? this.notes.filter((n) => n.job === job).sort((a, b) => a.t - b.t) : []; }
  /** Notes and plans go by themselves once they are old. */
  tidy(): number { const now = this.D.now(), before = this.notes.length + this.kept.length, over = (id: string): boolean => { const j = this.D.job(id); return !j || (["done", "cancelled"].includes(j.state) && now - j.log.at(-1)!.t > DMO.notes.keep_days * 86_400); }; this.notes = this.notes.filter((n) => !over(n.job)); this.kept = this.kept.filter((k) => now - k.t <= DMO.plan.keep_days * 86_400); return before - this.notes.length - this.kept.length; }
}
