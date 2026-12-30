/** LynkProj's working task list (EVERY OPTION; rules in catalog/project.v1.json work, moves, my_work and guests, read through
 *  ts/src/project.generated.ts) on the project portfolio engine (ts/src/portlive.ts): the same projects, people, plan, time and
 *  bills, never a second list. Tasks with an owner, days, priority, helpers, steps, tasks below them, what they wait on, notes with
 *  mentions and their own history; the board, the list, the calendar and the timeline are views of these records. Time on a task is
 *  a time entry of the portfolio (approved by somebody else, billed once). A change request that is accepted moves the plan and
 *  prepares the next budget version for somebody else's approval. A guest is invited to one project until a day and never sees
 *  money, time or another project. Days are ISO days, time whole minutes, money whole minor units. */
import { PROJECT } from "./project.generated.js";
import { atRiskTasks, guestSees, lateTasks, myWork, taskMoveOk, waitOk } from "./project.js";
import type { ProjectRegister, Task } from "./project.js";
import { dayNumber, fromDayNumber } from "./books.js";
import type { Actual, LivePortfolio, PfRes, PfTask } from "./portlive.js";

const TKR = PROJECT as unknown as ProjectRegister, TKW = TKR.work;
export const TK_STATES = ["todo", "doing", "waiting", "done", "cancelled"] as const;
export const TK_TYPES: readonly string[] = TKW.types;
export const TK_PRIOS: readonly string[] = TKR.priorities;
export const TK_REPEATS: readonly string[] = TKW.repeats;
export type TkState = (typeof TK_STATES)[number];

export interface TkStep { text: string; done: boolean }
export interface TkCard {
  id: string; project: string; wbs: string;
  /** The task of the plan this is, when it is one: its days then come from the plan. */
  plan: string | null;
  title: string; text: string; type: string; state: TkState; priority: string; owner: string | null; helpers: string[];
  start: string | null; due: string | null; estimate: number; waits: string[]; parent: string | null; steps: TkStep[]; tags: string[]; /** The clock time it is due, or null for the whole day. */ time: string | null; /** Own fields of the project: field id to value. */ fields: Record<string, string>; /** Own column of the board, or null for the state's first one. */ col: string | null;
  /** Guests of the project may see it. */
  guests: boolean; repeat: string; by: string; made: string; doneOn: string | null; rank: number;
}
export interface TkNote { id: string; card: string; by: string; day: string; text: string; mentions: string[]; guests: boolean; back: boolean }
export interface TkChange { card: string; project: string; by: string; day: string; what: string; was: string; now: string }
export interface TkAsk { id: string; project: string; wbs: string; title: string; why: string; cost: number; days: number; task: string | null; by: string; day: string; state: "raised" | "accepted" | "refused"; answeredBy: string | null; answer: string; version: number | null }
export interface TkGuest { id: string; project: string; name: string; email: string; until: string; stopped: boolean; by: string }
export interface TkField { id: string; name: string; kind: string; options: string[] }
export interface TkColumn { id: string; name: string; state: TkState; limit: number }
export interface TkTemplate { id: string; name: string; tasks: { title: string; from: number; days: number; estimate: number; priority: string; type: string; tags: string[]; steps: string[]; waits: number[]; parent: number | null }[] }
export interface TkSaved { id: string; who: string; name: string; f: Record<string, string> }
export interface TkUpdate { id: string; project: string; by: string; day: string; colour: string; text: string }
export interface TkFilter { project?: string; text?: string; owner?: string; state?: string; priority?: string; type?: string; tag?: string; when?: "" | "late" | "week" | "none" | "risk"; open?: boolean }
export interface TkNews { card: string; project: string; by: string; day: string; what: "given" | "mentioned" | "note" | "ready"; n: number }
export type TkPatch = Partial<Pick<TkCard, "title" | "text" | "type" | "priority" | "owner" | "start" | "due" | "estimate" | "parent" | "guests" | "repeat" | "wbs" | "tags" | "helpers" | "time" | "fields">>;

export const tkDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const tkOver = (c: TkCard): boolean => c.state === "done" || c.state === "cancelled";
/** The same day a month later, or the month's last day where it has no such day. */
export function tkMonthOn(d: string): string {
  const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)), ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  const last = dayNumber(nm === 12 ? `${ny + 1}-01-01` : `${ny}-${String(nm + 1).padStart(2, "0")}-01`) - 1, want = dayNumber(`${ny}-${String(nm).padStart(2, "0")}-01`) + Number(d.slice(8)) - 1;
  return fromDayNumber(Math.min(last, want));
}
export const tkNext = (d: string, repeat: string): string => repeat === "daily" ? fromDayNumber(dayNumber(d) + 1) : repeat === "weekly" ? fromDayNumber(dayNumber(d) + 7) : tkMonthOn(d);

export class LiveTasks {
  cards: TkCard[] = []; notes: TkNote[] = []; changes: TkChange[] = []; asks: TkAsk[] = []; guests: TkGuest[] = []; updates: TkUpdate[] = [];
  /** Removed tasks, until they are brought back; own fields and columns of each project; templates; each person's saved filters; what a project is for. */
  bin: { card: TkCard; by: string; day: string }[] = []; fields = new Map<string, TkField[]>(); columns = new Map<string, TkColumn[]>(); templates: TkTemplate[] = []; saved: TkSaved[] = []; goals = new Map<string, string>();
  /** The running timer of each person: which task, and the minute it was started. */
  timers = new Map<string, { card: string; from: number }>();
  /** What a person has read, as the number of changes and notes they had then. */
  private seen = new Map<string, Set<string>>();
  private base = new Map<string, Record<string, string | null>>(); private seq = 0; private n = 0;
  constructor(readonly P: LivePortfolio) {}
  private nid(p: string): string { this.seq += 1; return `${p}${this.seq}`; }
  private get today(): string { return this.P.today; }

  // ---- who may ----------------------------------------------------------------------------------------------------------------
  /** Everybody with a role over all projects sees all; a team member and a project manager see the projects they are in. */
  sees(project: string, who: string): boolean {
    const r = this.P.role(who); if (!r) return false;
    if (r !== "team_member" && r !== "project_manager") return true;
    return this.P.project(project)?.pm === who || this.team(project).includes(who);
  }
  /** A task without a project is private: only the person who made it ever sees it. */
  seesCard(c: TkCard, who: string): boolean { return c.project ? this.sees(c.project, who) : c.by === who; }
  /** The people of a project: its manager, who is put on its tasks and whoever was added. */
  private extra = new Map<string, Set<string>>();
  team(project: string): string[] {
    const p = this.P.project(project); if (!p) return [];
    const out = new Set<string>([p.pm, ...(this.extra.get(p.id) ?? [])]);
    for (const c of this.cards) if (c.project === p.id) { if (c.owner) out.add(c.owner); for (const h of c.helpers) out.add(h); }
    for (const t of this.P.tasks) if (t.project === p.id) for (const a of t.assign) { const q = this.P.resource(a.resource)?.person; if (q) out.add(q); }
    return [...out].filter((x) => !!this.P.role(x));
  }
  addToTeam(project: string, person: string, by: string): PfRes {
    const p = this.P.project(project); if (!p) return { ok: false, why: "project" };
    if (!this.P.mayPlan(p.id, by)) return { ok: false, why: "role" };
    if (!this.P.role(person)) return { ok: false, why: "dl_why_person" };
    const s = this.extra.get(p.id) ?? new Set<string>(); s.add(person); this.extra.set(p.id, s); return { ok: true };
  }
  /** Changing a task: whoever plans the project, its owner, a helper, or anybody of the project while nobody has it. */
  mayChange(c: TkCard, who: string): boolean { if (!c.project) return c.by === who; return this.P.mayPlan(c.project, who) || c.owner === who || c.helpers.includes(who) || (!c.owner && this.team(c.project).includes(who)); }
  private ended(project: string): boolean { if (!project) return false; const p = this.P.project(project); return !p || this.P.ended(p); }

  // ---- the records ------------------------------------------------------------------------------------------------------------
  /** The plan's own tasks join the list by themselves, once each, with their owner, links and days. */
  sync(): void {
    if (this.n !== this.P.tasks.length) {
      const have = new Set(this.cards.map((c) => c.plan));
      for (const t of this.P.tasks) if (!have.has(t.id)) this.cards.push(this.blank(t.project, t.wbs, t.name, this.P.project(t.project)!.by, { id: t.id, plan: t.id, guests: t.days === 0 }));
      this.n = this.P.tasks.length;
    }
    for (const c of this.cards) if (c.plan) this.fromPlan(c, this.P.task(c.plan)!);
  }
  private fromPlan(c: TkCard, t: PfTask): void {
    c.start = this.P.startDay(t.id); c.due = this.P.finishDay(t.id); c.wbs = t.wbs;
    if (!c.owner) c.owner = t.assign.map((a) => this.P.resource(a.resource)?.person).find(Boolean) ?? null;
    if (t.done && c.state !== "done") { c.state = "done"; c.doneOn = this.today; } else if (!t.done && c.state === "done") { c.state = "doing"; c.doneOn = null; }
    c.waits = [...new Set([...c.waits.filter((w) => !this.card(w)?.plan), ...t.links.filter((l) => l.kind === "finish_start").map((l) => l.from)])];
  }
  private blank(project: string, wbs: string, title: string, by: string, o: Partial<TkCard> & { id: string }): TkCard {
    return { project, wbs, plan: null, title, text: "", type: "task", state: "todo", priority: "normal", owner: null, helpers: [], start: null, due: null, estimate: 0, waits: [], parent: null, steps: [], tags: [], guests: false, repeat: "", time: null, fields: {}, col: null,
      by, made: this.today, doneOn: null, rank: this.cards.length, ...o };
  }
  card(id: string): TkCard | undefined { return this.cards.find((c) => c.id === id); }
  children(id: string): TkCard[] { return this.cards.filter((c) => c.parent === id); }
  private depth(id: string | null): number { let n = 0; for (let x = id; x && n < 20; x = this.card(x)?.parent ?? null) n++; return n; }
  private put(c: TkCard, by: string, what: string, was: string, now: string): void { if (was !== now) this.changes.push({ card: c.id, project: c.project, by, day: this.today, what, was, now }); }

  add(o: { project: string; title: string; parent?: string | null } & TkPatch, by: string): PfRes {
    const p = this.P.project(o.project); if (o.project ? !p || !this.sees(p.id, by) : !this.P.role(by)) return { ok: false, why: "project" };
    if (p && !this.P.mayPlan(p.id, by) && !this.team(p.id).includes(by)) return { ok: false, why: "role" };
    if (p && this.ended(p.id)) return { ok: false, why: "ended" };
    const title = o.title.trim(); if (!title || title.length > TKW.title_max) return { ok: false, why: "name" };
    const c = this.blank(p?.id ?? "", p ? o.wbs ?? this.P.leaves(p.id).find((e) => !e.closed)?.code ?? "" : "", title, by, { id: this.nid("TK"), ...(p ? {} : { owner: by }) });
    const { project: _p, title: _t, ...rest } = o; void _p; void _t;
    const why = this.check(c, rest, by); if (why) return { ok: false, why };
    Object.assign(c, this.clean(rest)); this.cards.push(c);
    this.changes.push({ card: c.id, project: c.project, by, day: this.today, what: "added", was: "", now: c.title });
    if (c.owner && c.owner !== by) this.put(c, by, "owner", "", c.owner);
    return { ok: true, id: c.id };
  }
  private clean(o: TkPatch): TkPatch { const x = { ...o }; if (x.title !== undefined) x.title = x.title.trim(); if (x.tags) x.tags = [...new Set(x.tags.map((t) => t.trim()).filter(Boolean))]; if (x.helpers) x.helpers = [...new Set(x.helpers)]; return x; }
  private check(c: TkCard, o: TkPatch, by: string): string {
    if (o.title !== undefined && (!o.title.trim() || o.title.trim().length > TKW.title_max)) return "name";
    if (o.text !== undefined && o.text.length > TKW.text_max) return "tv_why_limit";
    if (o.type !== undefined && !TK_TYPES.includes(o.type)) return "kind";
    if (o.priority !== undefined && !TK_PRIOS.includes(o.priority)) return "kind";
    if (o.repeat !== undefined && !TK_REPEATS.includes(o.repeat)) return "kind";
    if (o.wbs !== undefined && o.wbs !== "" && (!this.P.isLeaf(c.project, o.wbs) || c.plan)) return "wbs_leaf";
    for (const d of [o.start, o.due]) if (d && !tkDayOk(d)) return "day";
    if (c.plan && (o.start !== undefined || o.due !== undefined)) return "tv_why_plan_days";
    const st = o.start !== undefined ? o.start : c.start, du = o.due !== undefined ? o.due : c.due;
    if (st && du && st > du) return "cpq_why_dates";
    if ((o.repeat ?? c.repeat) && !du) return "tv_why_repeat";
    if (o.estimate !== undefined && (!Number.isSafeInteger(o.estimate) || o.estimate < 0 || o.estimate > 600_000)) return "minutes";
    if (o.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(o.time)) return "tv_why_field";
    if ((o.time ?? c.time) && !du) return "tv_why_repeat";
    if (o.fields) for (const [id, v] of Object.entries(o.fields)) { const f = (this.fields.get(c.project) ?? []).find((x) => x.id === id); if (!f) return "kind"; if (v && !tkFieldOk(f, v)) return f.kind === "date" ? "day" : "tv_why_field"; }
    if (!c.project && ((o.owner && o.owner !== c.by) || o.guests || o.helpers?.length)) return "role";
    if (o.tags && o.tags.length > TKW.tags_max) return "tv_why_limit";
    for (const q of [o.owner, ...(o.helpers ?? [])]) if (q && !this.P.role(q)) return "dl_why_person";
    // somebody of the team takes work for themselves; giving it to another person is the planner's
    if (o.owner !== undefined && o.owner && o.owner !== by && o.owner !== c.owner && !this.P.mayPlan(c.project, by) && c.by !== by) return "tv_why_give";
    if (o.parent) {
      const up = this.card(o.parent); if (!up || up.project !== c.project || up.id === c.id) return "task";
      for (let x: string | null = up.id; x; x = this.card(x)?.parent ?? null) if (x === c.id) return "circle";
      if (this.depth(up.id) > TKW.depth_max) return "tv_why_limit";
    }
    return "";
  }
  edit(id: string, o: TkPatch, by: string): PfRes {
    const c = this.card(id); if (!c) return { ok: false, why: "task" };
    if (!this.mayChange(c, by)) return { ok: false, why: "role" };
    if (this.ended(c.project)) return { ok: false, why: "ended" };
    const why = this.check(c, o, by); if (why) return { ok: false, why };
    const x = this.clean(o) as Record<string, unknown>, y = c as unknown as Record<string, unknown>;
    if (o.fields) { for (const [id, v] of Object.entries(o.fields)) { const was = c.fields[id] ?? ""; if (was !== v) { c.fields[id] = v; this.put(c, by, `field:${id}`, was, v); } } delete x["fields"]; }
    for (const k of Object.keys(x)) { const was = tkText(y[k]), now = tkText(x[k]); if (was === now) continue; y[k] = x[k]; this.put(c, by, k, k === "text" ? "" : was, k === "text" ? "…" : now); }
    return { ok: true };
  }
  /** Moving: done only when what it waits on and the tasks below it are finished; a repeating task makes the next one. */
  move(id: string, to: string, by: string): PfRes {
    const c = this.card(id); if (!c) return { ok: false, why: "task" };
    if (!this.mayChange(c, by)) return { ok: false, why: "role" };
    if (this.ended(c.project)) return { ok: false, why: "ended" };
    if (!taskMoveOk(TKR, c.state, to)) return { ok: false, why: "state" };
    if (to === "done" && this.blockers(c).length) return { ok: false, why: "tv_why_waits" };
    if (to === "done" && this.children(c.id).some((k) => !tkOver(k))) return { ok: false, why: "tv_why_waits" };
    if (c.plan) {
      if (to === "cancelled") return { ok: false, why: "tv_why_plan_days" };
      if (to === "done") { const r = this.P.markDone(c.plan, by); if (!r.ok && !(c.owner === by)) return r; if (!r.ok) this.P.task(c.plan)!.done = true; }
      else if (c.state === "done") { const r = this.P.reopen(c.plan, by); if (!r.ok && c.owner !== by) return r; if (!r.ok) this.P.task(c.plan)!.done = false; }
    }
    const was = c.state; c.state = to as TkState; if (c.col && this.columnsOf(c.project).find((x) => x.id === c.col)?.state !== to) c.col = null; c.doneOn = to === "done" ? this.today : null; this.put(c, by, "state", was, to);
    let next: string | undefined;
    if (to === "done" && c.repeat && c.due) {
      const due = tkNext(c.due, c.repeat), n = this.blank(c.project, c.wbs, c.title, c.by, { id: this.nid("TK"), text: c.text, type: c.type, priority: c.priority, owner: c.owner, helpers: [...c.helpers], estimate: c.estimate, tags: [...c.tags], guests: c.guests, repeat: c.repeat, parent: c.parent, due,
        start: c.start ? fromDayNumber(dayNumber(due) - (dayNumber(c.due) - dayNumber(c.start))) : null, steps: c.steps.map((s) => ({ text: s.text, done: false })), time: c.time, fields: { ...c.fields } });
      c.repeat = ""; this.cards.push(n); next = n.id; this.changes.push({ card: n.id, project: n.project, by, day: this.today, what: "added", was: "", now: n.title });
    }
    return { ok: true, ...(next ? { id: next } : {}) };
  }
  /** One change to many tasks: each is checked by itself, and how many were changed is said. */
  many(ids: readonly string[], o: { patch?: TkPatch; to?: string }, by: string): PfRes {
    if (!ids.length) return { ok: false, why: "acl_why_choose_first" };
    let n = 0, why = "";
    for (const id of ids.slice(0, TKW.bulk_max)) { const r = o.to ? this.move(id, o.to, by) : this.edit(id, o.patch ?? {}, by); if (r.ok) n++; else why = why || r.why!; }
    return n ? { ok: true, value: n, ...(n < ids.length ? { why } : {}) } : { ok: false, why };
  }
  remove(id: string, by: string): PfRes {
    const c = this.card(id); if (!c) return { ok: false, why: "task" };
    if (c.plan) return { ok: false, why: "tv_why_plan_days" };
    if (!this.P.mayPlan(c.project, by) && c.by !== by) return { ok: false, why: "role" };
    if (this.timeOf(id).length) return { ok: false, why: "tv_why_has_time" };
    for (const k of this.children(id)) k.parent = c.parent;
    this.bin.push({ card: c, by, day: this.today }); this.cards = this.cards.filter((x) => x.id !== id);
    for (const [q, t] of this.timers) if (t.card === id) this.timers.delete(q);
    return { ok: true };
  }
  /** Brings a removed task back with its comments and history. */
  restore(id: string, by: string): PfRes {
    const i = this.bin.findIndex((x) => x.card.id === id), b = this.bin[i]; if (!b || !this.seesCard(b.card, by)) return { ok: false, why: "task" };
    if (b.by !== by && !(b.card.project && this.P.mayPlan(b.card.project, by))) return { ok: false, why: "role" };
    if (b.card.parent && !this.card(b.card.parent)) b.card.parent = null;
    this.bin.splice(i, 1); this.cards.push(b.card); return { ok: true, id };
  }
  /** To another project, with the tasks below it. Not a task of the plan and not one with time on it: both belong to their project's money. */
  moveTo(id: string, project: string, by: string): PfRes {
    const c = this.card(id), p = this.P.project(project); if (!c || !p || c.project === p.id) return { ok: false, why: "project" };
    const all = [c]; for (let i = 0; i < all.length; i++) all.push(...this.children(all[i]!.id));
    if (all.some((x) => x.plan)) return { ok: false, why: "tv_why_plan_days" }; if (all.some((x) => this.timeOf(x.id).length)) return { ok: false, why: "tv_why_has_time" };
    if (!this.mayChange(c, by) || !(this.P.mayPlan(p.id, by) || this.team(p.id).includes(by))) return { ok: false, why: "role" }; if (this.ended(p.id)) return { ok: false, why: "ended" };
    const wbs = this.P.leaves(p.id).find((e) => !e.closed)?.code ?? "", was = this.P.project(c.project)?.name ?? ""; c.parent = null;
    for (const x of all) { x.project = p.id; x.wbs = wbs; x.col = null; x.fields = {}; } this.put(c, by, "project", was, p.name); return { ok: true, value: all.length };
  }
  /** The same task again, with its steps, not yet begun. */
  copy(id: string, by: string): PfRes {
    const c = this.card(id); if (!c) return { ok: false, why: "task" };
    const r = this.add({ project: c.project, title: c.title, text: c.text, type: c.type, priority: c.priority, estimate: c.estimate, tags: [...c.tags], guests: c.guests, wbs: c.wbs, parent: c.parent, ...(c.plan ? {} : { start: c.start, due: c.due }) }, by);
    if (r.ok) this.card(r.id!)!.steps = c.steps.map((s) => ({ text: s.text, done: false }));
    return r;
  }

  // ---- steps, waiting and notes ------------------------------------------------------------------------------------------------
  step(id: string, o: { add?: string; turn?: number; drop?: number }, by: string): PfRes {
    const c = this.card(id); if (!c) return { ok: false, why: "task" }; if (!this.mayChange(c, by)) return { ok: false, why: "role" };
    if (o.add !== undefined) { const x = o.add.trim(); if (!x || x.length > TKW.title_max) return { ok: false, why: "name" }; if (c.steps.length >= TKW.checklist_max) return { ok: false, why: "tv_why_limit" }; c.steps.push({ text: x, done: false }); }
    else if (o.turn !== undefined) { const s = c.steps[o.turn]; if (!s) return { ok: false, why: "task" }; s.done = !s.done; }
    else if (o.drop !== undefined) { if (!c.steps[o.drop]) return { ok: false, why: "task" }; c.steps.splice(o.drop, 1); }
    return { ok: true };
  }
  /** A step grown too big becomes a task below this one. */
  stepToTask(id: string, i: number, by: string): PfRes {
    const c = this.card(id), s = c?.steps[i]; if (!c || !s) return { ok: false, why: "task" };
    const r = this.add({ project: c.project, title: s.text, parent: c.id, wbs: c.wbs }, by); if (r.ok) c.steps.splice(i, 1); return r;
  }
  blockers(c: TkCard): TkCard[] { return c.waits.map((w) => this.card(w)).filter((x): x is TkCard => !!x && !tkOver(x)); }
  /** What waits on this task. */
  waiters(id: string): TkCard[] { return this.cards.filter((c) => c.waits.includes(id)); }
  wait(id: string, on: string, by: string): PfRes {
    const c = this.card(id), o = this.card(on); if (!c || !o) return { ok: false, why: "task" };
    if (!this.mayChange(c, by)) return { ok: false, why: "role" };
    if (c.waits.includes(on)) return { ok: false, why: "link_twice" };
    if (!waitOk(Object.fromEntries(this.cards.map((x) => [x.id, x.waits])), id, on)) return { ok: false, why: "circle" };
    if (c.plan && o.plan) { const r = this.P.link(c.plan, o.plan, "finish_start", 0, by); if (!r.ok) return r; }
    c.waits.push(on); this.put(c, by, "waits", "", o.title); return { ok: true };
  }
  unwait(id: string, on: string, by: string): PfRes {
    const c = this.card(id); if (!c || !c.waits.includes(on)) return { ok: false, why: "task" }; if (!this.mayChange(c, by)) return { ok: false, why: "role" };
    if (c.plan && this.card(on)?.plan) { const r = this.P.unlink(c.plan, on, by); if (!r.ok) return r; }
    c.waits = c.waits.filter((w) => w !== on); this.put(c, by, "waits", this.card(on)?.title ?? on, ""); return { ok: true };
  }
  note(id: string, text: string, mentions: readonly string[], guests: boolean, by: string): PfRes {
    const c = this.card(id); if (!c || !this.seesCard(c, by)) return { ok: false, why: "task" };
    const x = text.trim(); if (!x) return { ok: false, why: "dr_why_note" }; if (x.length > TKW.text_max) return { ok: false, why: "tv_why_limit" };
    if (guests && !c.guests) return { ok: false, why: "state" };
    if (mentions.some((m) => !this.seesCard(c, m))) return { ok: false, why: "dl_why_person" };
    const n = this.nid("TN"); this.notes.push({ id: n, card: id, by, day: this.today, text: x, mentions: [...new Set(mentions)], guests, back: false }); return { ok: true, id: n };
  }
  /** Only the writer takes a note back: its words go. */
  takeBack(note: string, by: string): PfRes { const n = this.notes.find((x) => x.id === note); if (!n || n.back) return { ok: false, why: "task" }; if (n.by !== by) return { ok: false, why: "role" }; n.back = true; n.text = ""; n.mentions = []; return { ok: true }; }

  // ---- views -------------------------------------------------------------------------------------------------------------------
  /** The tasks as the shared rules read them: days as numbers. */
  asRules(list: readonly TkCard[] = this.cards): Task[] {
    return list.map((c) => ({ id: c.id, state: c.state, waits_on: c.waits, days: c.start && c.due ? dayNumber(c.due) - dayNumber(c.start) + 1 : 0, due: c.due ? dayNumber(c.due) : null, ...(c.owner ? { owner: c.owner } : {}) }));
  }
  late(): Set<string> { return new Set(lateTasks(TKR, this.asRules(), dayNumber(this.today))); }
  atRisk(): Set<string> { return new Set(atRiskTasks(TKR, this.asRules(), dayNumber(this.today))); }
  mine(who: string): Record<string, TkCard[]> {
    const m = myWork(TKR, this.asRules(this.cards.filter((c) => !this.ended(c.project) && this.seesCard(c, who))), who, dayNumber(this.today));
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.map((id) => this.card(id)!).sort((a, b) => (a.due ?? "9") < (b.due ?? "9") ? -1 : 1)]));
  }
  find(f: TkFilter, who: string): TkCard[] {
    this.sync(); const late = this.late(), risk = f.when === "risk" ? this.atRisk() : new Set<string>(), q = (f.text ?? "").trim().toLowerCase(), week = fromDayNumber(dayNumber(this.today) + TKR.my_work.week_days);
    return this.cards.filter((c) => this.seesCard(c, who) && (!f.project || c.project === f.project) && (!f.owner || (f.owner === "-" ? !c.owner : c.owner === f.owner || c.helpers.includes(f.owner))) && (!f.state || c.state === f.state) && (!f.open || !tkOver(c))
      && (!f.priority || c.priority === f.priority) && (!f.type || c.type === f.type) && (!f.tag || c.tags.includes(f.tag)) && (!q || `${c.title} ${c.text} ${c.tags.join(" ")}`.toLowerCase().includes(q))
      && (!f.when || (f.when === "late" ? late.has(c.id) : f.when === "risk" ? risk.has(c.id) : f.when === "none" ? !c.due : !!c.due && !tkOver(c) && c.due >= this.today && c.due < week)));
  }
  sort(list: TkCard[], by: string): TkCard[] {
    const key = (c: TkCard): string => by === "priority" ? String(9 - TK_PRIOS.indexOf(c.priority)) : by === "title" ? c.title.toLowerCase() : by === "state" ? String(TK_STATES.indexOf(c.state)) : by === "owner" ? (c.owner ?? "~") : by === "own" ? String(c.rank).padStart(8, "0") : (c.due ?? "9999");
    return [...list].sort((a, b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : a.rank - b.rank; });
  }
  /** Put a task before or after its neighbour in its column (the team's own order). */
  shift(id: string, up: boolean, among: readonly string[], by: string): PfRes {
    const c = this.card(id); if (!c) return { ok: false, why: "task" }; if (!this.mayChange(c, by)) return { ok: false, why: "role" };
    const i = among.indexOf(id), o = this.card(among[i + (up ? -1 : 1)] ?? ""); if (i < 0 || !o) return { ok: false, why: "state" };
    const r = c.rank; c.rank = o.rank; o.rank = r; if (c.rank === o.rank) c.rank += up ? -1 : 1; return { ok: true };
  }
  /** Planned minutes of each person in the seven days from a day: open tasks shared out over their own days. */
  load(from: string, who: string): { person: string; planned: number; can: number; over: number; cards: number }[] {
    const a = dayNumber(from), b = a + 7, out = new Map<string, { planned: number; cards: number }>();
    for (const c of this.cards) {
      if (tkOver(c) || !c.owner || !c.due || !c.estimate || !this.seesCard(c, who) || this.ended(c.project)) continue;
      const e = dayNumber(c.due), s = Math.min(c.start ? dayNumber(c.start) : e, e), n = e - s + 1;
      let m = 0; for (let d = Math.max(s, a); d <= Math.min(e, b - 1); d++) { const i = d - s; m += Math.floor(c.estimate * (i + 1) / n) - Math.floor(c.estimate * i / n); }
      if (m) { const x = out.get(c.owner) ?? { planned: 0, cards: 0 }; x.planned += m; x.cards++; out.set(c.owner, x); }
    }
    let days = 0; for (let d = a; d < b; d++) if (this.P.cal.isWork(fromDayNumber(d))) days++;
    return [...out].map(([person, x]) => { const can = (this.P.resources.find((r) => r.person === person)?.capacity ?? 480) * days; return { person, planned: x.planned, can, over: Math.max(0, x.planned - can), cards: x.cards }; }).sort((x, y) => y.over - x.over || y.planned - x.planned);
  }
  /** What is new for a person: work given to them, mentions, notes on their work, and work that may start now. */
  news(who: string): TkNews[] {
    const out: TkNews[] = [], ok = (c: TkCard | undefined): c is TkCard => !!c && this.seesCard(c, who);
    this.changes.forEach((x, i) => { const c = this.card(x.card); if (x.by === who || !ok(c)) return;
      if (x.what === "owner" && x.now === who) out.push({ card: c.id, project: c.project, by: x.by, day: x.day, what: "given", n: i });
      if (x.what === "state" && x.now === "done") for (const w of this.waiters(c.id)) if (w.owner === who && !tkOver(w) && !this.blockers(w).length) out.push({ card: w.id, project: w.project, by: x.by, day: x.day, what: "ready", n: i }); });
    this.notes.forEach((x, i) => { const c = this.card(x.card); if (x.by === who || x.back || !ok(c)) return; if (x.mentions.includes(who)) out.push({ card: c.id, project: c.project, by: x.by, day: x.day, what: "mentioned", n: 100_000 + i }); else if (c.owner === who) out.push({ card: c.id, project: c.project, by: x.by, day: x.day, what: "note", n: 100_000 + i }); });
    const s = this.seen.get(who); return out.filter((x) => !s?.has(`${x.what}${x.n}`)).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.n - a.n));
  }
  read(who: string, card?: string): void { const s = this.seen.get(who) ?? new Set<string>(); for (const x of this.news(who)) if (!card || x.card === card) s.add(`${x.what}${x.n}`); this.seen.set(who, s); }
  share(project: string): { done: number; all: number } { const l = this.cards.filter((c) => c.project === project && c.state !== "cancelled"); return { done: l.filter((c) => c.state === "done").length, all: l.length }; }

  // ---- own fields, own columns, templates, saved filters and what a project is for ---------------------------------------------------
  addField(project: string, name: string, kind: string, options: readonly string[], by: string): PfRes {
    if (!this.P.mayPlan(project, by)) return { ok: false, why: "role" }; const l = this.fields.get(project) ?? [], n = name.trim(), o = [...new Set(options.map((x) => x.trim()).filter(Boolean))];
    if (!n || n.length > 60) return { ok: false, why: "name" }; if (l.some((f) => f.name.toLowerCase() === n.toLowerCase())) return { ok: false, why: "prp_name_already_used_here" };
    if (!TKW.field_kinds.includes(kind)) return { ok: false, why: "kind" }; if (kind === "choice" && o.length < 2) return { ok: false, why: "tv_why_options" }; if (l.length >= TKW.fields_max) return { ok: false, why: "tv_why_limit" };
    const id = this.nid("TF"); this.fields.set(project, [...l, { id, name: n, kind, options: kind === "choice" ? o : [] }]); return { ok: true, id };
  }
  dropField(project: string, id: string, by: string): PfRes {
    if (!this.P.mayPlan(project, by)) return { ok: false, why: "role" }; this.fields.set(project, (this.fields.get(project) ?? []).filter((f) => f.id !== id));
    for (const c of this.cards) if (c.project === project) delete c.fields[id]; return { ok: true };
  }
  /** The board's columns: the project's own, or one for each state. */
  columnsOf(project: string): TkColumn[] { return this.columns.get(project) ?? (["todo", "doing", "waiting", "done"] as const).map((s) => ({ id: s, name: "", state: s, limit: 0 })); }
  colOf(c: TkCard): string { const l = this.columnsOf(c.project); return l.find((x) => x.id === c.col && x.state === c.state)?.id ?? l.find((x) => x.state === c.state)?.id ?? ""; }
  /** Adds a column after the last one of its state. Every state keeps at least one, so no task ever falls off the board. */
  addColumn(project: string, name: string, state: TkState, limit: number, by: string): PfRes {
    if (!this.P.mayPlan(project, by)) return { ok: false, why: "role" }; const l = [...this.columnsOf(project)], n = name.trim(); if (!n || n.length > 40) return { ok: false, why: "name" };
    if (state === "cancelled" || !Number.isSafeInteger(limit) || limit < 0 || limit > 999) return { ok: false, why: "tv_why_field" }; if (l.length >= TKW.columns_max) return { ok: false, why: "tv_why_limit" };
    const id = this.nid("TO"); let at = l.length; l.forEach((x, i) => { if (x.state === state) at = i + 1; }); l.splice(at, 0, { id, name: n, state, limit }); this.columns.set(project, l); return { ok: true, id };
  }
  setLimit(project: string, col: string, limit: number, by: string): PfRes {
    if (!this.P.mayPlan(project, by)) return { ok: false, why: "role" }; if (!Number.isSafeInteger(limit) || limit < 0 || limit > 999) return { ok: false, why: "tv_why_field" };
    const l = this.columnsOf(project).map((x) => (x.id === col ? { ...x, limit } : x)); this.columns.set(project, l); return { ok: true };
  }
  dropColumn(project: string, col: string, by: string): PfRes {
    if (!this.P.mayPlan(project, by)) return { ok: false, why: "role" }; const l = this.columnsOf(project), x = l.find((y) => y.id === col); if (!x) return { ok: false, why: "task" };
    if (l.filter((y) => y.state === x.state).length < 2) return { ok: false, why: "state" }; this.columns.set(project, l.filter((y) => y.id !== col)); return { ok: true };
  }
  /** Puts a task in a column: the state follows the column, by the same checks as every other move. */
  putIn(id: string, col: string, by: string): PfRes {
    const c = this.card(id), x = c && this.columnsOf(c.project).find((y) => y.id === col); if (!c || !x) return { ok: false, why: "task" };
    if (!this.mayChange(c, by)) return { ok: false, why: "role" }; if (this.colOf(c) === col) return { ok: true };
    if (c.state !== x.state) { const r = this.move(id, x.state, by); if (!r.ok) return r; c.col = x.id; return r; } c.col = x.id; return { ok: true };
  }
  /** Keeps a project's tasks as a template: their order in days, never who did them. */
  toTemplate(project: string, name: string, by: string): PfRes {
    const p = this.P.project(project); if (!p || !this.P.mayPlan(p.id, by)) return { ok: false, why: "role" }; const n = name.trim(); if (!n) return { ok: false, why: "name" };
    if (this.templates.some((t) => t.name.toLowerCase() === n.toLowerCase())) return { ok: false, why: "prp_name_already_used_here" };
    this.sync(); const l = this.cards.filter((c) => c.project === p.id && c.state !== "cancelled"); if (!l.length) return { ok: false, why: "lines" };
    const days = l.flatMap((c) => [c.start, c.due]).filter((d): d is string => !!d).map(dayNumber), a = days.length ? Math.min(...days) : dayNumber(p.start), at = (id: string): number => l.findIndex((c) => c.id === id);
    const id = this.nid("TT"); this.templates.push({ id, name: n, tasks: l.map((c) => { const s = c.start ?? c.due, from = s ? dayNumber(s) - a : 0;
      return { title: c.title, from, days: s && c.due ? dayNumber(c.due) - dayNumber(s) + 1 : 0, estimate: c.estimate, priority: c.priority, type: c.type, tags: [...c.tags], steps: c.steps.map((x) => x.text), waits: c.waits.map(at).filter((i) => i >= 0), parent: c.parent && at(c.parent) >= 0 ? at(c.parent) : null }; }) });
    return { ok: true, id };
  }
  /** Fills a project from a template, counted from a day. */
  fill(project: string, t: TkTemplate["tasks"], start: string, by: string): PfRes {
    if (!this.P.mayPlan(project, by)) return { ok: false, why: "role" }; if (!tkDayOk(start)) return { ok: false, why: "day" }; const a = dayNumber(start), ids: string[] = [];
    for (const x of t) { const r = this.add({ project, title: x.title, estimate: x.estimate, priority: x.priority, type: x.type, tags: x.tags, ...(x.days ? { start: fromDayNumber(a + x.from), due: fromDayNumber(a + x.from + x.days - 1) } : {}) }, by); if (!r.ok) return r; ids.push(r.id!); this.card(r.id!)!.steps = x.steps.map((s) => ({ text: s, done: false })); }
    t.forEach((x, i) => { const c = this.card(ids[i]!)!; c.parent = x.parent === null ? null : ids[x.parent] ?? null; c.waits = x.waits.map((w) => ids[w]!).filter(Boolean); }); return { ok: true, value: ids.length };
  }
  save(name: string, f: Record<string, string>, by: string): PfRes {
    const n = name.trim(), l = this.saved.filter((x) => x.who === by); if (!n) return { ok: false, why: "name" }; if (l.some((x) => x.name.toLowerCase() === n.toLowerCase())) return { ok: false, why: "prp_name_already_used_here" }; if (l.length >= TKW.filters_max) return { ok: false, why: "tv_why_limit" };
    const id = this.nid("TS"); this.saved.push({ id, who: by, name: n, f: { ...f } }); return { ok: true, id };
  }
  unsave(id: string, by: string): void { this.saved = this.saved.filter((x) => x.id !== id || x.who !== by); }
  setGoal(project: string, text: string, by: string): PfRes { if (!this.P.mayPlan(project, by)) return { ok: false, why: "role" }; if (text.length > TKW.text_max) return { ok: false, why: "tv_why_limit" }; this.goals.set(project, text.trim()); return { ok: true }; }
  /** Open tasks at the end of each of the last days, today last. */
  burn(project: string, days: number): { day: string; open: number }[] {
    const t = dayNumber(this.today), l = this.cards.filter((c) => c.project === project && c.state !== "cancelled");
    return Array.from({ length: days }, (_, i) => { const day = fromDayNumber(t - days + 1 + i); return { day, open: l.filter((c) => c.made <= day && !(c.state === "done" && c.doneOn && c.doneOn <= day)).length }; });
  }
  /** How many tasks for each owner, state or priority. */
  count(list: readonly TkCard[], by: "state" | "owner" | "priority"): [string, number][] { const m = new Map<string, number>(); for (const c of list) { const k = c[by] ?? ""; m.set(k, (m.get(k) ?? 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); }

  // ---- the plan as it was agreed ------------------------------------------------------------------------------------------------
  /** Keeps the days as they are now, to see later what moved. */
  keepPlan(project: string, by: string): PfRes {
    if (!this.P.mayPlan(project, by)) return { ok: false, why: "role" }; this.sync();
    this.base.set(project, Object.fromEntries(this.cards.filter((c) => c.project === project).map((c) => [c.id, c.due]))); return { ok: true };
  }
  hasPlan(project: string): boolean { return this.base.has(project); }
  /** Days later (or earlier, below nothing) than the kept plan; null when there is nothing to compare. */
  moved(c: TkCard): number | null { const b = this.base.get(c.project)?.[c.id]; return b && c.due ? dayNumber(c.due) - dayNumber(b) : null; }
  /** Moves the days of a task, and of everything of its own project that waits on it, by the same number of days. */
  slide(id: string, days: number, by: string): PfRes {
    const c = this.card(id); if (!c) return { ok: false, why: "task" }; if (c.plan) return { ok: false, why: "tv_why_plan_days" };
    if (!this.mayChange(c, by)) return { ok: false, why: "role" }; if (!Number.isSafeInteger(days) || !days || Math.abs(days) > 2000) return { ok: false, why: "days" };
    const go = [c], seen = new Set([c.id]); let n = 0;
    while (go.length) { const x = go.shift()!; if (!x.plan && !tkOver(x) && x.due) { const was = x.due; x.due = fromDayNumber(dayNumber(x.due) + days); if (x.start) x.start = fromDayNumber(dayNumber(x.start) + days); this.put(x, by, "due", was, x.due); n++; }
      for (const w of this.waiters(x.id)) if (!seen.has(w.id) && w.project === c.project) { seen.add(w.id); go.push(w); } }
    return n ? { ok: true, value: n } : { ok: false, why: "day" };
  }

  // ---- time --------------------------------------------------------------------------------------------------------------------
  private tied = new Map<string, string>();
  timeOf(card: string): Actual[] { return this.P.actuals.filter((a) => this.tied.get(a.id) === card); }
  spent(card: string): number { return this.timeOf(card).filter((a) => !a.refusedBy).reduce((n, a) => n + a.minutes, 0); }
  cardOf(actual: string): TkCard | undefined { const c = this.tied.get(actual); return c ? this.card(c) : undefined; }
  log(o: { card: string; day: string; minutes: number; billable: boolean }, by: string): PfRes {
    const c = this.card(o.card); if (!c) return { ok: false, why: "task" };
    const r = this.P.resources.find((x) => x.person === by); if (!r) return { ok: false, why: "tv_why_no_rate" };
    if (!this.P.mayPlan(c.project, by) && !this.team(c.project).includes(by)) return { ok: false, why: "role" };
    const x = this.P.logWork({ project: c.project, wbs: c.wbs, text: c.title, resource: r.id, day: o.day, minutes: o.minutes, billable: o.billable }, by);
    if (x.ok) this.tied.set(x.id!, c.id); return x;
  }
  /** A timer the person starts and stops themselves; one at a time, whole minutes, at least one. */
  start(card: string, now: number, by: string): PfRes { const c = this.card(card); if (!c || tkOver(c)) return { ok: false, why: "task" }; if (this.timers.has(by)) return { ok: false, why: "tv_why_timer" }; if (!this.P.resources.some((x) => x.person === by)) return { ok: false, why: "tv_why_no_rate" }; this.timers.set(by, { card, from: now }); return { ok: true }; }
  stop(now: number, billable: boolean, by: string): PfRes {
    const t = this.timers.get(by); if (!t) return { ok: false, why: "state" };
    const r = this.log({ card: t.card, day: this.today, minutes: Math.min(1440, Math.max(1, now - t.from)), billable }, by); if (r.ok) this.timers.delete(by); return r;
  }
  dropTimer(by: string): void { this.timers.delete(by); }
  /** The week's time of a person, by task and day (Monday first). */
  sheet(person: string, monday: string): { rows: { title: string; days: number[]; total: number }[]; days: number[]; total: number; waiting: number } {
    const res = new Set(this.P.resources.filter((r) => r.person === person).map((r) => r.id)), a = dayNumber(monday), rows = new Map<string, number[]>(), days = [0, 0, 0, 0, 0, 0, 0]; let waiting = 0;
    for (const x of this.P.actuals) { if (x.source !== "time" || x.refusedBy || !x.resource || !res.has(x.resource)) continue; const i = dayNumber(x.day) - a; if (i < 0 || i > 6) continue;
      const k = `${this.P.project(x.project)?.code ?? ""} · ${x.text}`, r = rows.get(k) ?? [0, 0, 0, 0, 0, 0, 0]; r[i]! += x.minutes; days[i]! += x.minutes; rows.set(k, r); if (!x.approvedBy) waiting++; }
    return { rows: [...rows].map(([title, d]) => ({ title, days: d, total: d.reduce((p, q) => p + q, 0) })), days, total: days.reduce((p, q) => p + q, 0), waiting };
  }

  // ---- change requests ------------------------------------------------------------------------------------------------------------
  /** Anybody of the project asks for a change with what it costs and how many days it takes. */
  ask(o: { project: string; wbs: string; title: string; why: string; cost: number; days: number; task?: string | null }, by: string): PfRes {
    const p = this.P.project(o.project); if (!p || !this.sees(p.id, by)) return { ok: false, why: "project" };
    if (this.ended(p.id)) return { ok: false, why: "ended" }; if (!o.title.trim()) return { ok: false, why: "name" }; if (!o.why.trim()) return { ok: false, why: "reason" };
    if (!Number.isSafeInteger(o.cost) || o.cost < 0) return { ok: false, why: "amount" }; if (!Number.isSafeInteger(o.days) || o.days < 0 || o.days > 2000) return { ok: false, why: "days" };
    if (!this.P.isLeaf(p.id, o.wbs)) return { ok: false, why: "wbs_leaf" };
    if (o.days && !(o.task && this.P.task(o.task)?.project === p.id)) return { ok: false, why: "task" };
    const id = this.nid("TC"); this.asks.push({ id, project: p.id, wbs: o.wbs, title: o.title.trim(), why: o.why.trim(), cost: o.cost, days: o.days, task: o.days ? o.task! : null, by, day: this.today, state: "raised", answeredBy: null, answer: "", version: null }); return { ok: true, id };
  }
  /** Whoever plans the project answers, never the person who asked. Accepted: the task takes longer, and a new budget version waits for approval by somebody else. */
  answer(id: string, yes: boolean, text: string, by: string): PfRes {
    const a = this.asks.find((x) => x.id === id); if (!a || a.state !== "raised") return { ok: false, why: "done_already" };
    if (a.by === by) return { ok: false, why: "own_work" }; if (!this.P.mayPlan(a.project, by)) return { ok: false, why: "role" };
    if (!yes && !text.trim()) return { ok: false, why: "reason" };
    if (yes && a.cost) {
      const now = this.P.budget(a.project); if (!now) return { ok: false, why: "tv_why_no_budget" };
      const r = this.P.prepareBudget(a.project, [...now.lines, { wbs: a.wbs, kind: "other", amount: a.cost }], by, a.title); if (!r.ok) return r; a.version = r.value!;
    }
    if (yes && a.days) { const t = this.P.task(a.task!)!; this.P.setDays(t.id, t.days + a.days, by); }
    a.state = yes ? "accepted" : "refused"; a.answeredBy = by; a.answer = text.trim(); return { ok: true };
  }

  // ---- guests ----------------------------------------------------------------------------------------------------------------------
  invite(o: { project: string; name: string; email: string; until: string }, by: string): PfRes {
    const p = this.P.project(o.project); if (!p) return { ok: false, why: "project" }; if (!this.P.mayPlan(p.id, by)) return { ok: false, why: "role" };
    if (!o.name.trim()) return { ok: false, why: "name" }; if (!o.email.includes("@")) return { ok: false, why: "of_send_why_email" };
    if (!tkDayOk(o.until) || o.until <= this.today || dayNumber(o.until) - dayNumber(this.today) > TKW.guest_days_max) return { ok: false, why: "tv_why_until" };
    if (this.guests.some((g) => g.project === p.id && g.email.toLowerCase() === o.email.trim().toLowerCase() && this.guestOn(g))) return { ok: false, why: "prp_name_already_used_here" };
    const id = this.nid("TG"); this.guests.push({ id, project: p.id, name: o.name.trim(), email: o.email.trim(), until: o.until, stopped: false, by }); return { ok: true, id };
  }
  guestOn(g: TkGuest): boolean { return !g.stopped && g.until >= this.today && !this.ended(g.project); }
  stopGuest(id: string, by: string): PfRes { const g = this.guests.find((x) => x.id === id); if (!g || g.stopped) return { ok: false, why: "done_already" }; if (!this.P.mayPlan(g.project, by)) return { ok: false, why: "role" }; g.stopped = true; return { ok: true }; }
  /** Exactly what a guest sees: tasks marked for guests, their notes for guests and the milestones; nothing else of any kind. */
  guestView(guest: string): { project: string; name: string; done: number; all: number; tasks: { title: string; state: TkState; due: string | null; notes: { by: string; day: string; text: string }[] }[]; milestones: { title: string; day: string | null; done: boolean }[] } | null {
    const g = this.guests.find((x) => x.id === guest); if (!g || !this.guestOn(g)) return null; this.sync();
    const see = (part: string): boolean => guestSees(TKR, part, [g.project], g.project), l = see("tasks") ? this.cards.filter((c) => c.project === g.project && c.guests && c.state !== "cancelled") : [];
    const ms = (c: TkCard): boolean => !!c.plan && this.P.task(c.plan)!.days === 0;
    return { project: g.project, name: this.P.project(g.project)!.name, done: l.filter((c) => c.state === "done").length, all: l.length,
      tasks: l.filter((c) => !ms(c)).map((c) => ({ title: c.title, state: c.state, due: c.due, notes: see("comments") ? this.notes.filter((n) => n.card === c.id && n.guests && !n.back).map((n) => ({ by: n.by, day: n.day, text: n.text })) : [] })),
      milestones: see("milestones") ? l.filter(ms).map((c) => ({ title: c.title, day: c.due, done: c.state === "done" })) : [] };
  }

  // ---- how a project is going, in the manager's own words ----------------------------------------------------------------------------
  update(project: string, colour: string, text: string, by: string): PfRes {
    if (!this.P.mayPlan(project, by)) return { ok: false, why: "role" }; if (!TKW.update_colours.includes(colour)) return { ok: false, why: "kind" };
    const x = text.trim(); if (!x) return { ok: false, why: "dr_why_note" }; if (x.length > TKW.text_max) return { ok: false, why: "tv_why_limit" };
    const id = this.nid("TU"); this.updates.push({ id, project, by, day: this.today, colour, text: x }); return { ok: true, id };
  }
  lastUpdate(project: string): TkUpdate | undefined { return [...this.updates].reverse().find((u) => u.project === project); }
}
function tkText(v: unknown): string { return v === null || v === undefined ? "" : Array.isArray(v) ? v.join(", ") : String(v); }
export function tkFieldOk(f: TkField, v: string): boolean {
  return f.kind === "number" ? /^-?\d{1,15}([.,]\d{1,6})?$/.test(v) : f.kind === "date" ? tkDayOk(v) : f.kind === "yesno" ? v === "1" || v === "0" : f.kind === "choice" ? f.options.includes(v) : v.length <= 500;
}
