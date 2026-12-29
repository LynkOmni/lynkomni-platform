/** LynkMotion's dispatch from week to week (section 7B; catalog/motion.v1.json week): jobs that come back on the same days, task lists a
 *  driver works through on a job, and the papers a driver sends from it. On ts/src/dispatchmore.ts. Whole numbers only. */
import type { DsRes } from "./dispatchlive.js";
import { dmoContact } from "./dispatchmore.js";
import type { LiveDispatchDay } from "./dispatchmore.js";
import type { LocPlace } from "./location.js";
import { MOTION } from "./motion.generated.js";

const DWK = MOTION.week, dwkNo = (why: string): DsRes => ({ ok: false, why });
export type DwkPaper = (typeof DWK.paper_kinds)[number];
export interface DwkRow { ref: string; place: LocPlace; /** Minutes of the day. */ from: number | null; to: number | null; load: number }
/** `days`: 1 Monday to 7 Sunday. */
export interface DwkPlan { id: string; name: string; days: number[]; driver: string | null; list: string | null; rows: DwkRow[]; made: string[] }
export interface DwkList { id: string; name: string; items: { text: string; must: boolean }[] }
export interface DwkTask { text: string; must: boolean; done: { by: string; t: number } | null }
export interface DwkSent { id: string; job: string; kind: DwkPaper; name: string; type: string; bytes: number; sha: string; by: string; t: number }

/** What a file is, from its first bytes: a picture or a PDF, and nothing else. */
export function dwkType(b: Uint8Array): string | null {
  const at = (o: number, ...x: number[]): boolean => x.every((v, i) => b[o + i] === v); if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg"; if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png"; if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp"; return at(0, 0x25, 0x50, 0x44, 0x46, 0x2d) ? "application/pdf" : null;
}

export class LiveDispatchWeek {
  plans: DwkPlan[] = []; lists: DwkList[] = []; tasks: Record<string, { list: string; items: DwkTask[] }> = {}; papers: DwkSent[] = []; private n = 0;
  constructor(readonly X: LiveDispatchDay) {}
  private role(who: string): string { return this.X.D.people.find((p) => p.id === who)?.role ?? ""; }
  private boss(who: string): boolean { return (MOTION.roles.dispatch as readonly string[]).includes(this.role(who)); }
  static weekday(day: string): number { return ((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) + 1; }

  // ---- jobs that come back every week ----
  addPlan(by: string, d: { name: string; days: readonly number[]; driver: string | null; list: string | null; rows: readonly DwkRow[] }): DsRes {
    if (!this.boss(by)) return dwkNo("not_allowed"); const name = d.name.trim(), days = [...new Set(d.days)].sort((a, b) => a - b); if (!name) return dwkNo("name_missing"); if (this.plans.some((p) => p.name.toLowerCase() === name.toLowerCase())) return dwkNo("name_taken"); if (!days.length || days.some((x) => !Number.isInteger(x) || x < 1 || x > 7)) return dwkNo("days");
    if (d.driver && this.role(d.driver) !== "driver") return dwkNo("no_person"); if (d.list && !this.lists.some((l) => l.id === d.list)) return dwkNo("no_list"); if (!d.rows.length) return dwkNo("no_job"); if (d.rows.length > DWK.rows_most || this.plans.length >= DWK.plans_most) return dwkNo("too_many"); if (new Set(d.rows.map((r) => r.ref.trim().toLowerCase())).size !== d.rows.length) return dwkNo("already_there");
    for (const r of d.rows) { if (!r.ref.trim()) return dwkNo("ref_missing"); if (dmoContact(r.ref)) return dwkNo("contact"); if ([r.from, r.to].some((m) => m !== null && (!Number.isInteger(m) || m < 0 || m > 1439)) || (r.from !== null && r.to !== null && r.to < r.from)) return dwkNo("window"); }
    const id = `p${++this.n}`; this.plans.push({ id, name, days, driver: d.driver, list: d.list, rows: d.rows.map((r) => ({ ...r, ref: r.ref.trim() })), made: [] }); return { ok: true, id };
  }
  dropPlan(by: string, id: string): DsRes { if (!this.boss(by)) return dwkNo("not_allowed"); const n = this.plans.length; this.plans = this.plans.filter((p) => p.id !== id); return n === this.plans.length ? dwkNo("no_plan") : { ok: true }; }
  /** The plans that fall on today and have not been made yet. */
  due(): DwkPlan[] { const day = this.X.day(); return this.plans.filter((p) => p.days.includes(LiveDispatchWeek.weekday(day)) && !p.made.includes(day)); }
  /** Makes today's jobs of a plan, once, and offers them to its driver when it names one. The driver still answers each. */
  make(by: string, id: string): DsRes & { jobs?: string[] } {
    if (!this.boss(by)) return dwkNo("not_allowed"); const p = this.plans.find((x) => x.id === id), day = this.X.day(), s = this.X.start(); if (!p) return dwkNo("no_plan"); if (!p.days.includes(LiveDispatchWeek.weekday(day))) return dwkNo("other_day"); if (p.made.includes(day)) return dwkNo("made");
    const refs = p.rows.map((r) => `${r.ref} · ${day}`); if (refs.some((x) => this.X.D.jobs.some((j) => j.ref === x && j.state !== "cancelled"))) return dwkNo("already_there");
    const jobs: string[] = []; for (const [i, r] of p.rows.entries()) { const j = this.X.put(by, { ref: refs[i]!, place: r.place, ...(r.from === null ? {} : { from: s + r.from * 60 }), ...(r.to === null ? {} : { to: s + r.to * 60 }), ...(r.load ? { load: r.load } : {}) }); if (!j.ok) return j; jobs.push(j.id!); if (p.list) this.give(by, j.id!, p.list); if (p.driver) this.X.D.offer(j.id!, p.driver, by); }
    p.made.push(day); return { ok: true, jobs };
  }

  // ---- task lists ----
  addList(by: string, name: string, items: readonly { text: string; must: boolean }[]): DsRes { if (!this.boss(by)) return dwkNo("not_allowed"); const l = items.map((x) => ({ text: x.text.trim(), must: x.must })).filter((x) => x.text); if (!name.trim()) return dwkNo("name_missing"); if (this.lists.some((x) => x.name.toLowerCase() === name.trim().toLowerCase())) return dwkNo("name_taken"); if (!l.length) return dwkNo("no_items"); if (l.length > DWK.items_most || this.lists.length >= DWK.lists_most) return dwkNo("too_many"); if (l.some((x) => x.text.length > DWK.text_most)) return dwkNo("too_long"); if (l.some((x) => dmoContact(x.text))) return dwkNo("contact"); const id = `l${++this.n}`; this.lists.push({ id, name: name.trim(), items: l }); return { ok: true, id }; }
  dropList(by: string, id: string): DsRes { if (!this.boss(by)) return dwkNo("not_allowed"); if (this.plans.some((p) => p.list === id)) return dwkNo("in_use"); const n = this.lists.length; this.lists = this.lists.filter((l) => l.id !== id); return n === this.lists.length ? dwkNo("no_list") : { ok: true }; }
  /** Puts a list on a job as it is now; a later change to the list leaves the job alone. Not once a task was ticked. */
  give(by: string, job: string, list: string): DsRes { const j = this.X.D.job(job), l = this.lists.find((x) => x.id === list); if (!this.boss(by)) return dwkNo("not_allowed"); if (!j || ["done", "cancelled"].includes(j.state)) return dwkNo("state"); if (!l) return dwkNo("no_list"); if (this.tasks[job]?.items.some((x) => x.done)) return dwkNo("started"); this.tasks[job] = { list: l.name, items: l.items.map((x) => ({ ...x, done: null })) }; return { ok: true }; }
  tick(by: string, job: string, i: number, on = true): DsRes { const j = this.X.D.job(job), x = this.tasks[job]?.items[i]; if (!j || j.driver !== by) return dwkNo("not_yours"); if (!x) return dwkNo("no_items"); if (["done", "cancelled", "failed"].includes(j.state)) return dwkNo("state"); if (j.state === "on_the_way") return dwkNo("driving"); x.done = on ? { by, t: this.X.D.now() } : null; return { ok: true }; }
  /** The tasks that must still be done before this job can be marked done. */
  open(job: string): string[] { return (this.tasks[job]?.items ?? []).filter((x) => x.must && !x.done).map((x) => x.text); }

  // ---- papers from the driver ----
  send(by: string, job: string, x: { kind: DwkPaper; name: string; data: Uint8Array; sha: string }): DsRes {
    const j = this.X.D.job(job); if (!j || j.driver !== by) return dwkNo("not_yours"); if (["offered", "cancelled"].includes(j.state)) return dwkNo("state"); if (j.state === "on_the_way") return dwkNo("driving"); if (!(DWK.paper_kinds as readonly string[]).includes(x.kind)) return dwkNo("kind"); const type = dwkType(x.data); if (!type || !(DWK.paper_types as readonly string[]).includes(type)) return dwkNo("type"); if (x.data.length > DWK.paper_bytes) return dwkNo("too_big");
    const mine = this.papers.filter((p) => p.job === job); if (mine.some((p) => p.sha === x.sha)) return dwkNo("already_there"); if (mine.length >= DWK.papers_most) return dwkNo("too_many"); const id = `d${++this.n}`; this.papers.push({ id, job, kind: x.kind, name: x.name.trim(), type, bytes: x.data.length, sha: x.sha, by, t: this.X.D.now() }); return { ok: true, id };
  }
  read(who: string, job: string): DwkSent[] { const j = this.X.D.job(job); return j && (this.boss(who) || j.driver === who) ? this.papers.filter((p) => p.job === job) : []; }
  tidy(): number { const now = this.X.D.now(), n = this.papers.length; this.papers = this.papers.filter((p) => { const j = this.X.D.job(p.job); return j && !(["done", "cancelled", "failed"].includes(j.state) && now - j.log.at(-1)!.t > DWK.keep_days * 86_400); }); return n - this.papers.length; }
}
