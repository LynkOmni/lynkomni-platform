/** LynkCRM's daily work (claude/lynkomni-options-lynkcrm.md piece 1): what was said and done with a customer, and what comes next.
 *  Notes, calls, meetings and letters, and kinds of the business's own; one note may be pinned on top. Tasks with a day, an hour, an
 *  owner, a repeat and a reminder; each person's day and a month's calendar. Labels, files kept with a customer, following a customer,
 *  and which details are still missing. It works on LynkCRM's own records (ts/src/crmlive.ts): what belongs to a merged record goes on
 *  under the one that stays, and what was kept about a person who is erased is erased with them. Nothing here records a call, follows
 *  a person or counts what a member of staff does. */
import type { LiveCRM } from "./crmlive.js";

export const CD_TYPES = ["note", "call", "meeting", "email", "letter"] as const;
export const CD_LIMITS = { text: 2000, labels: 12, label: 40, files: 50, file_bytes: 10_485_760, repeat: 366, remind_days: 60, kinds: 20 } as const;
export const CD_REPEATS = ["day", "week", "month", "year"] as const;
export type CdRepeat = { unit: typeof CD_REPEATS[number]; n: number };
export interface CdEntry { id: number; rec: string; type: string; text: string; day: string; by: string; at: string; pinned: boolean; changed?: string }
export interface CdTask { id: number; rec: string | null; text: string; owner: string; due: string; time: string; repeat: CdRepeat | null; remind: number | null; by: string; done: string | null; doneBy?: string }
export interface CdFile { name: string; size: number; by: string; at: string }
export interface CdRes { ok: boolean; why?: string; id?: number }

const cdDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const cdPlus = (s: string, n: number): string => new Date(Date.parse(`${s}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const cdWhole = (n: number, max: number): boolean => Number.isSafeInteger(n) && n >= 1 && n <= max;
/** The day a repeat falls on, counted from its first day, so the 31st comes back after a shorter month. */
export function cdStep(first: string, times: number, r: CdRepeat): string {
  if (r.unit === "day" || r.unit === "week") return cdPlus(first, times * r.n * (r.unit === "week" ? 7 : 1));
  const [y, m, d] = first.split("-").map(Number) as [number, number, number], k = m - 1 + times * r.n * (r.unit === "year" ? 12 : 1), yy = y + Math.floor(k / 12), mm = k % 12;
  return new Date(Date.UTC(yy, mm, Math.min(d, new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate()))).toISOString().slice(0, 10);
}

export class LiveCrmDay {
  entries: CdEntry[] = []; tasks: CdTask[] = []; kinds: string[] = [];
  private labels = new Map<string, string[]>(); private kept = new Map<string, CdFile[]>(); private follows = new Map<string, Map<string, number>>(); private n = 0; private firsts = new Map<number, string>();
  constructor(private crm: LiveCRM, private today: () => string, /** A deal's id is known and may be seen by this person. */ private dealFor: (id: string, who: string) => boolean = () => false) {}

  /** The record that stays, when this one was merged into another; "" when the person was erased. */
  private live(rec: string): string {
    for (let i = 0; i < 20; i++) { const x = this.crm.accounts.find((a) => a.id === rec) ?? this.crm.contacts.find((c) => c.id === rec); if (!x?.gone || x.gone === "off") return rec; if (x.gone === "erased") return ""; rec = x.gone; }
    return rec;
  }
  /** What was kept about an erased person goes for good. */
  private sweep(): void {
    this.entries = this.entries.filter((e) => this.live(e.rec)); this.tasks = this.tasks.filter((t) => !t.rec || this.live(t.rec));
    for (const m of [this.labels, this.kept] as Map<string, unknown>[]) for (const k of [...m.keys()]) if (!this.live(k)) m.delete(k);
    for (const m of this.follows.values()) for (const k of [...m.keys()]) if (!this.live(k)) m.delete(k);
  }
  known(rec: string, who: string): boolean { return !!(this.crm.account(rec) ?? this.crm.contact(rec)) || (rec.startsWith("LODEAL-") && this.dealFor(rec, who)); }
  private person = (who: string): boolean => this.crm.people.some((p) => p.id === who);
  private leads = (who: string): boolean => ["owner", "manager"].includes(this.crm.people.find((p) => p.id === who)?.role ?? "");

  // ---- what happened -----------------------------------------------------------------------------------------------------------
  setKinds(names: readonly string[], who: string): CdRes {
    if (!this.leads(who)) return { ok: false, why: "crd_why_role" };
    const k = [...new Set(names.map((x) => x.trim()).filter(Boolean))]; if (k.length > CD_LIMITS.kinds || k.some((x) => x.length > CD_LIMITS.label)) return { ok: false, why: "crd_why_kinds" };
    this.kinds = k; return { ok: true };
  }
  write(o: { rec: string; type: string; text: string; day?: string }, who: string): CdRes {
    const day = o.day || this.today(), text = o.text.trim(); if (!this.known(o.rec, who)) return { ok: false, why: "crl_why_missing" };
    if (!(CD_TYPES as readonly string[]).includes(o.type) && !this.kinds.includes(o.type)) return { ok: false, why: "crd_why_type" };
    if (!text || text.length > CD_LIMITS.text) return { ok: false, why: "crd_why_text" }; if (!cdDay(day) || day > this.today()) return { ok: false, why: "crd_why_past" };
    this.entries.push({ id: ++this.n, rec: o.rec, type: o.type, text, day, by: who, at: this.today(), pinned: false }); this.crm.record(who, "day_entry", o.rec, { field: o.type }); return { ok: true, id: this.n };
  }
  /** Only the person who wrote it changes it; the owner or a manager may take it away. */
  rewrite(id: number, text: string, who: string): CdRes {
    const e = this.entries.find((x) => x.id === id), s = text.trim(); if (!e) return { ok: false, why: "crl_why_missing" }; if (e.by !== who) return { ok: false, why: "crd_why_writer" }; if (!s || s.length > CD_LIMITS.text) return { ok: false, why: "crd_why_text" };
    e.text = s; e.changed = this.today(); return { ok: true, id };
  }
  remove(id: number, who: string): CdRes { const e = this.entries.find((x) => x.id === id); if (!e) return { ok: false, why: "crl_why_missing" }; if (e.by !== who && !this.leads(who)) return { ok: false, why: "crd_why_writer" }; this.entries = this.entries.filter((x) => x !== e); this.crm.record(who, "day_removed", this.live(e.rec), { field: e.type }); return { ok: true }; }
  /** One entry on top for each record; pinning another lets the first go. */
  pin(id: number, who: string): CdRes { const e = this.entries.find((x) => x.id === id); if (!e || !this.known(this.live(e.rec), who)) return { ok: false, why: "crl_why_missing" }; const on = !e.pinned, r = this.live(e.rec); for (const x of this.entries) if (this.live(x.rec) === r) x.pinned = false; e.pinned = on; return { ok: true, id }; }
  /** What was written about these records, the pinned one first, then the newest; by kind, by person and by words. */
  about(recs: readonly string[], f: { type?: string; by?: string; words?: string } = {}): CdEntry[] {
    this.sweep(); const w = (f.words ?? "").trim().toLowerCase();
    return this.entries.filter((e) => recs.includes(this.live(e.rec)) && (!f.type || e.type === f.type) && (!f.by || e.by === f.by) && (!w || e.text.toLowerCase().includes(w))).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.day.localeCompare(a.day) || b.id - a.id);
  }

  // ---- what comes next ---------------------------------------------------------------------------------------------------------
  private taskWhy(o: { rec: string | null; text: string; owner: string; due: string; time: string; repeat: CdRepeat | null; remind: number | null }, who: string): string | null {
    if (o.rec && !this.known(o.rec, who)) return "crl_why_missing"; if (!o.text.trim() || o.text.length > CD_LIMITS.text) return "crd_why_text"; if (!this.person(o.owner)) return "crd_why_owner";
    if (!cdDay(o.due)) return "crd_why_day"; if (o.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(o.time)) return "crd_why_time";
    if (o.repeat && (!(CD_REPEATS as readonly string[]).includes(o.repeat.unit) || !cdWhole(o.repeat.n, CD_LIMITS.repeat))) return "crd_why_repeat";
    return o.remind !== null && (!Number.isSafeInteger(o.remind) || o.remind < 0 || o.remind > CD_LIMITS.remind_days) ? "crd_why_remind" : null;
  }
  addTask(o: { rec?: string | null; text: string; owner?: string; due: string; time?: string; repeat?: CdRepeat | null; remind?: number | null }, who: string): CdRes {
    const t = { rec: o.rec || null, text: o.text.trim(), owner: o.owner || who, due: o.due, time: o.time ?? "", repeat: o.repeat ?? null, remind: o.remind ?? null }, why = this.taskWhy(t, who); if (why) return { ok: false, why };
    this.tasks.push({ id: ++this.n, ...t, by: who, done: null }); this.firsts.set(this.n, t.due); if (t.rec) this.crm.record(who, "day_task", t.rec); return { ok: true, id: this.n };
  }
  changeTask(id: number, o: Partial<Pick<CdTask, "text" | "owner" | "due" | "time" | "repeat" | "remind">>, who: string): CdRes {
    const t = this.tasks.find((x) => x.id === id); if (!t || t.done) return { ok: false, why: "crl_why_missing" }; if (![t.owner, t.by].includes(who) && !this.leads(who)) return { ok: false, why: "crd_why_mine" };
    const next = { ...t, ...o }, why = this.taskWhy(next, who); if (why) return { ok: false, why }; Object.assign(t, next); if (o.due || o.repeat) this.firsts.set(id, next.due); return { ok: true, id };
  }
  /** Done; a task that repeats comes back on its next day that has not passed yet. */
  finish(id: number, who: string): CdRes & { next?: string } {
    const t = this.tasks.find((x) => x.id === id); if (!t || t.done) return { ok: false, why: "crl_why_missing" }; if (![t.owner, t.by].includes(who) && !this.leads(who)) return { ok: false, why: "crd_why_mine" };
    t.done = this.today(); t.doneBy = who; if (t.rec) this.crm.record(who, "day_done", this.live(t.rec) || t.rec); if (!t.repeat) return { ok: true, id };
    const first = this.firsts.get(id) ?? t.due; let k = 1, due = cdStep(first, k, t.repeat); while (due <= t.due || due < this.today()) due = cdStep(first, ++k, t.repeat);
    this.tasks.push({ id: ++this.n, rec: t.rec, text: t.text, owner: t.owner, due, time: t.time, repeat: { ...t.repeat }, remind: t.remind, by: t.by, done: null }); this.firsts.set(this.n, first); return { ok: true, id: this.n, next: due };
  }
  dropTask(id: number, who: string): CdRes { const t = this.tasks.find((x) => x.id === id); if (!t) return { ok: false, why: "crl_why_missing" }; if (t.by !== who && !this.leads(who)) return { ok: false, why: "crd_why_mine" }; this.tasks = this.tasks.filter((x) => x !== t); return { ok: true }; }
  open(f: { owner?: string; recs?: readonly string[] } = {}): CdTask[] { this.sweep(); return this.tasks.filter((t) => !t.done && (!f.owner || t.owner === f.owner) && (!f.recs || (!!t.rec && f.recs.includes(this.live(t.rec))))).sort((a, b) => a.due.localeCompare(b.due) || (a.time || "99").localeCompare(b.time || "99") || a.id - b.id); }
  /** One person's day: what is late, what is for today, what comes in the next seven days, and what they asked to be reminded of. */
  mine(who: string): { late: CdTask[]; today: CdTask[]; next: CdTask[]; soon: CdTask[] } {
    const d = this.today(), L = this.open({ owner: who }), end = cdPlus(d, 7);
    return { late: L.filter((t) => t.due < d), today: L.filter((t) => t.due === d), next: L.filter((t) => t.due > d && t.due <= end), soon: L.filter((t) => t.remind !== null && t.due > d && cdPlus(t.due, -t.remind) <= d) };
  }
  /** A month as whole weeks from the given first day of the week (0 Sunday, 1 Monday, 6 Saturday), each day with its open tasks. */
  month(ym: string, weekStart = 1, who?: string): { day: string; inMonth: boolean; tasks: CdTask[] }[] {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return []; const first = `${ym}-01`, back = (new Date(`${first}T00:00:00Z`).getUTCDay() - weekStart + 7) % 7, L = this.open(who ? { owner: who } : {}), out: { day: string; inMonth: boolean; tasks: CdTask[] }[] = [];
    for (let day = cdPlus(first, -back); out.length % 7 !== 0 || out.length === 0 || day.slice(0, 7) <= ym; day = cdPlus(day, 1)) out.push({ day, inMonth: day.startsWith(ym), tasks: L.filter((t) => t.due === day) });
    return out;
  }
  /** Give everything one person still has to do to another. */
  giveAll(from: string, to: string, who: string): CdRes { if (!this.leads(who)) return { ok: false, why: "crd_why_role" }; if (!this.person(to) || from === to) return { ok: false, why: "crd_why_owner" }; const L = this.open({ owner: from }); for (const t of L) t.owner = to; return { ok: true, id: L.length }; }

  // ---- labels, files, following ------------------------------------------------------------------------------------------------
  labelsOf(rec: string): string[] { this.sweep(); return [...new Set([...this.labels].filter(([k]) => this.live(k) === rec).flatMap(([, v]) => v))]; }
  setLabels(rec: string, list: readonly string[], who: string): CdRes {
    if (!this.known(rec, who)) return { ok: false, why: "crl_why_missing" }; const L: string[] = []; for (const x of list.map((y) => y.trim()).filter(Boolean)) if (!L.some((y) => y.toLowerCase() === x.toLowerCase())) L.push(this.allLabels().find((y) => y.toLowerCase() === x.toLowerCase()) ?? x);
    if (L.length > CD_LIMITS.labels || L.some((x) => x.length > CD_LIMITS.label)) return { ok: false, why: "crd_why_labels" }; for (const k of [...this.labels.keys()]) if (this.live(k) === rec) this.labels.delete(k); if (L.length) this.labels.set(rec, L); return { ok: true };
  }
  allLabels(): string[] { return [...new Set([...this.labels.values()].flat())].sort((a, b) => a.localeCompare(b)); }
  filesOf(rec: string): CdFile[] { this.sweep(); return [...this.kept].filter(([k]) => this.live(k) === rec).flatMap(([, v]) => v); }
  keepFile(rec: string, f: { name: string; size: number; program: boolean }, who: string): CdRes {
    if (!this.known(rec, who)) return { ok: false, why: "crl_why_missing" }; if (f.program || f.size < 1 || f.size > CD_LIMITS.file_bytes) return { ok: false, why: "ivd_why_file" }; if (this.filesOf(rec).length >= CD_LIMITS.files) return { ok: false, why: "crd_why_files" };
    this.kept.set(rec, [...(this.kept.get(rec) ?? []), { name: f.name.slice(0, 120), size: f.size, by: who, at: this.today() }]); this.crm.record(who, "day_file", rec); return { ok: true };
  }
  dropFile(rec: string, name: string, who: string): CdRes { for (const [k, v] of this.kept) { const f = this.live(k) === rec ? v.find((x) => x.name === name) : undefined; if (!f) continue; if (f.by !== who && !this.leads(who)) return { ok: false, why: "crd_why_writer" }; this.kept.set(k, v.filter((x) => x !== f)); return { ok: true }; } return { ok: false, why: "crl_why_missing" }; }
  following(rec: string, who: string): boolean { this.sweep(); return this.follows.get(who)?.has(rec) ?? false; }
  /** Follow a customer: from now on what others change is shown to this person; never to anybody else. */
  follow(rec: string, who: string): CdRes { if (!this.known(rec, who)) return { ok: false, why: "crl_why_missing" }; const m = this.follows.get(who) ?? new Map<string, number>(); if (m.has(rec)) m.delete(rec); else m.set(rec, this.crm.log.at(-1)?.n ?? 0); this.follows.set(who, m); return { ok: true }; }
  /** What others changed on the customers this person follows since they last looked. */
  news(who: string): { rec: string; n: number; last: string }[] {
    this.sweep(); return [...(this.follows.get(who) ?? new Map<string, number>())].flatMap(([rec, seen]) => { const L = this.crm.timeline(rec).filter((e) => e.n > seen && e.who !== who); return L.length ? [{ rec, n: L.length, last: L[0]!.at }] : []; });
  }
  looked(rec: string, who: string): void { const m = this.follows.get(who); if (m?.has(rec)) m.set(rec, this.crm.log.at(-1)?.n ?? 0); }

  // ---- what is missing -----------------------------------------------------------------------------------------------------------
  missing(rec: string): string[] {
    const a = this.crm.account(rec), c = this.crm.contact(rec);
    return a ? (["country", "address", "industry", "territory"] as const).filter((k) => !a[k]).concat(this.crm.contactsAt(a.id).length ? [] : ["contact" as never]) : c ? (["email", "phone", "title", "lang"] as const).filter((k) => !c[k]) : [];
  }
}
