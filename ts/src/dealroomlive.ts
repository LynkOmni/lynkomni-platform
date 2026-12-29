/** LynkCRM's deal room (enterprise step 11, Johnny's CRM-03B, requirement COL-001; rules in catalog/crm.v1.json deal_room): the
 *  deal team's notes with mentions, tasks with an owner and a day, meetings and emails, on LynkCRM's deals (ts/src/deallive.ts).
 *  Each person connects their own email and calendar with their own consent; only the provider's answer, written by the cloud,
 *  makes a connection live, and only meetings and emails with the account's contacts come in, once. The provider is a door
 *  (MailCalendar; ledger item mail_calendar). */
import { CRM } from "./crm.generated.js";
import type { Deal, LiveDeals, PlanStep } from "./deallive.js";

const DR = (CRM as unknown as { deal_room: { scopes: string[]; note_max: number; task_max: number; title_max: number; meeting_minutes_max: number; messages: { mention: string; task: string } } }).deal_room;
export type DrScope = "calendar" | "email";
export interface DrRes { ok: boolean; why?: string; id?: string }
export interface DrNote { id: string; deal: string; by: string; at: string; text: string; mentions: string[]; back: boolean }
export interface DrTask { id: string; deal: string; text: string; owner: string; due: string; by: string; at: string; done: string | null; doneBy: string | null }
/** One message for one person: which deal and which note or task, never the words. */
export interface DrAlert { id: string; to: string; message: string; deal: string; ref: string; at: string; read: boolean }
export interface DrConn { id: string; who: string; scope: DrScope; state: "asked" | "live" | "refused" | "ended"; ref: string; from: string; endedOn: string | null }
/** What the provider hands over about one meeting or email. uid is the same for everyone who has it; seq rises when it changes. */
export interface DrRaw { uid: string; seq: number; subject: string; at: string; minutes?: number; people: string[]; private?: boolean; cancelled?: boolean }
/** What LynkOmni keeps of it: the subject, the time and the contacts who took part. */
export interface DrItem { id: string; kind: "meeting" | "email"; uid: string; seq: number; deal: string; subject: string; at: string; minutes: number; contacts: string[]; via: string[]; planned: boolean; cancelled: boolean }
export interface DrWaiting { id: string; who: string; kind: DrItem["kind"]; raw: { uid: string; seq: number; subject: string; at: string; minutes: number; cancelled: boolean }; contacts: string[]; deals: string[] }
export interface DrPull { id: string; who: string; at: string; joined: number; already: number; updated: number; waiting: number; left: number }
export interface DrEvent { uid: string; title: string; at: string; minutes: number; cancelled: boolean }
/** The email and calendar provider. It answers "pending"; its real answer reaches the cloud as a signed notice. */
export interface MailCalendar {
  ask(requestId: string, scope: DrScope): { ok: boolean; state?: string };
  end(consentRef: string): { ok: boolean };
  /** null when the provider did not answer in full: then nothing counts as read. */
  items(consentRef: string, scope: DrScope, since: string): DrRaw[] | null;
  put(consentRef: string, e: DrEvent): { ok: boolean };
}
/** SANDBOX: accepts a request, never claims a consent, hands over only the sample items put in it and keeps what is put in a calendar. */
export class SandboxMailCalendar implements MailCalendar {
  sample: Record<string, DrRaw[]> = {}; calendars: Record<string, DrEvent[]> = {}; ended: string[] = [];
  ask(requestId: string, scope: DrScope): { ok: boolean; state?: string } { return requestId && DR.scopes.includes(scope) ? { ok: true, state: "pending" } : { ok: false }; }
  end(consentRef: string): { ok: boolean } { this.ended.push(consentRef); return { ok: !!consentRef }; }
  items(consentRef: string, _scope: DrScope, since: string): DrRaw[] { return (this.sample[consentRef] ?? []).filter((x) => x.at.slice(0, 10) >= since).map((x) => ({ ...x, people: [...x.people] })); }
  put(consentRef: string, e: DrEvent): { ok: boolean } { const c = (this.calendars[consentRef] ??= []), i = c.findIndex((x) => x.uid === e.uid); if (i >= 0) c[i] = { ...e }; else c.push({ ...e }); return { ok: true }; }
}
const drDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
/** A day and a time of day, in UTC: 2027-01-12T09:30Z. */
const drTimeOk = (t: string): boolean => /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\dZ$/.test(t) && drDayOk(t.slice(0, 10));

export class LiveDealRoom {
  notes: DrNote[] = []; tasks: DrTask[] = []; alerts: DrAlert[] = []; conns: DrConn[] = []; items: DrItem[] = []; waiting: DrWaiting[] = []; pulls: DrPull[] = [];
  log: { at: string; what: string; ref: string; by: string }[] = [];
  /** Items a person took out or left out: `kind:uid` for everyone, `who|kind:uid` for one person. */
  private out = new Set<string>(); private n = 0;
  /** `available` says whether an email and calendar provider is signed; `now` is the time in UTC (2027-01-12T09:30Z). */
  constructor(private D: LiveDeals, private door: MailCalendar, private now: () => string, public available: () => boolean = () => true) {
    D.roomTasks = (d): PlanStep[] => this.tasks.filter((t) => t.deal === d.id).map((t, i) => ({ n: d.plan.length + i + 1, side: "seller", text: t.text, due: t.due, owner: t.owner, done: t.done }));
  }
  private today = (): string => this.now().slice(0, 10);
  private id = (p: string): string => `${p}-${1000 + ++this.n}`;
  private say(what: string, ref: string, by: string): void { this.log.push({ at: this.now(), what, ref, by }); }
  private onTeam = (d: Deal, who: string): boolean => d.team.some((m) => m.who === who);
  private open = (d: Deal): boolean => d.stage !== "won" && d.stage !== "lost";
  private room(deal: string, who: string): Deal | null { const d = this.D.byId(deal); return d && this.D.maySee(who, d) ? d : null; }
  private tell(to: string, message: string, deal: string, ref: string): void { this.alerts.push({ id: this.id("AL"), to, message, deal, ref, at: this.now(), read: false }); }

  // ---- notes and mentions ------------------------------------------------------------------------------------------------------
  /** A note, mentioning people of the deal team only. Each is told once; nobody is told of their own note. */
  note(deal: string, text: string, mentions: readonly string[], who: string): DrRes {
    const d = this.room(deal, who); if (!d) return { ok: false, why: "dl_why_access" };
    const x = text.trim(), m = [...new Set(mentions)];
    if (!x || [...x].length > DR.note_max) return { ok: false, why: "dr_why_note" };
    if (m.some((p) => !this.onTeam(d, p))) return { ok: false, why: "dr_why_mention" };
    const id = this.id("NT");
    this.notes.push({ id, deal, by: who, at: this.now(), text: x, mentions: m, back: false }); this.say("note", id, who);
    for (const p of m) if (p !== who) this.tell(p, DR.messages.mention, deal, id);
    return { ok: true, id };
  }
  /** The writer takes a note back: its words go, and so do mentions nobody has read yet. */
  takeBack(noteId: string, who: string): DrRes {
    const x = this.notes.find((y) => y.id === noteId);
    if (!x || x.back) return { ok: false, why: "fa_why_state" };
    if (x.by !== who || !this.room(x.deal, who)) return { ok: false, why: "dr_why_own_note" };
    x.back = true; x.text = ""; x.mentions = []; this.alerts = this.alerts.filter((a) => a.ref !== noteId || a.read);
    this.say("note_back", noteId, who); return { ok: true, id: noteId };
  }
  /** A person's own messages, newest first; only for deals they are still on. */
  alertsFor(who: string): DrAlert[] { return this.alerts.filter((a) => a.to === who && !!this.room(a.deal, who)).reverse(); }
  read(alertId: string, who: string): DrRes {
    const a = this.alerts.find((x) => x.id === alertId && x.to === who); if (!a) return { ok: false, why: "fa_why_state" };
    if (!a.read) { a.read = true; this.say("mention_read", a.ref, who); } return { ok: true, id: a.id };
  }

  // ---- tasks -------------------------------------------------------------------------------------------------------------------
  task(deal: string, o: { text: string; owner: string; due: string }, who: string): DrRes {
    const d = this.room(deal, who); if (!d) return { ok: false, why: "dl_why_access" };
    const x = o.text.trim();
    if (!x || [...x].length > DR.task_max) return { ok: false, why: "dr_why_task" };
    if (!this.onTeam(d, o.owner)) return { ok: false, why: "dr_why_owner" };
    if (!drDayOk(o.due) || o.due < this.today()) return { ok: false, why: "dr_why_due" };
    const t: DrTask = { id: this.id("DT"), deal, text: x, owner: o.owner, due: o.due, by: who, at: this.now(), done: null, doneBy: null };
    this.tasks.push(t); this.say("task", t.id, who); if (o.owner !== who) this.tell(o.owner, DR.messages.task, deal, t.id);
    this.push(t, false); return { ok: true, id: t.id };
  }
  private mayTask = (t: DrTask, d: Deal, who: string): boolean => t.owner === who || t.by === who || d.owner === who;
  /** Gives an open task to another person of the team, with a new day if wanted. */
  give(taskId: string, owner: string, who: string, due?: string): DrRes {
    const t = this.tasks.find((x) => x.id === taskId), d = t && this.room(t.deal, who);
    if (!t || t.done) return { ok: false, why: "fa_why_state" };
    if (!d || !this.mayTask(t, d, who)) return { ok: false, why: "dl_why_access" };
    if (!this.onTeam(d, owner)) return { ok: false, why: "dr_why_owner" };
    if (due !== undefined && (!drDayOk(due) || due < this.today())) return { ok: false, why: "dr_why_due" };
    const was = t.owner; if (was !== owner) this.push(t, true);
    t.owner = owner; if (due) t.due = due;
    if (was !== owner && owner !== who) this.tell(owner, DR.messages.task, t.deal, t.id);
    this.push(t, false); this.say("task_given", t.id, who); return { ok: true, id: t.id };
  }
  done(taskId: string, who: string, open = false): DrRes {
    const t = this.tasks.find((x) => x.id === taskId), d = t && this.room(t.deal, who);
    if (!t || !!t.done !== open) return { ok: false, why: "fa_why_state" };
    if (!d || !this.mayTask(t, d, who)) return { ok: false, why: "dl_why_access" };
    if (open && !this.onTeam(d, t.owner)) return { ok: false, why: "dr_why_owner" };
    t.done = open ? null : this.today(); t.doneBy = open ? null : who; this.push(t, !open); this.say(open ? "task_open" : "task_done", t.id, who); return { ok: true, id: t.id };
  }
  /** Open tasks of one person over all their deals, the nearest day first. */
  mine(who: string): DrTask[] { return this.tasks.filter((t) => t.owner === who && !t.done && !!this.room(t.deal, who)).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id)); }
  late = (t: DrTask): boolean => !t.done && t.due < this.today();
  /** A person leaves the deal team once their open tasks have another owner; the room and its mentions close to them at once. */
  removeMember(deal: string, member: string, who: string): DrRes {
    const d = this.room(deal, who); if (!d) return { ok: false, why: "dl_why_access" };
    if (this.tasks.some((t) => t.deal === deal && t.owner === member && !t.done)) return { ok: false, why: "dr_why_open_tasks" };
    const r = this.D.removeMember(d.n, member, who); if (!r.ok) return { ok: false, why: r.why ?? "dl_why_person" };
    this.alerts = this.alerts.filter((a) => a.to !== member || a.deal !== deal);
    for (const w of this.waiting) if (w.who === member) w.deals = w.deals.filter((x) => x !== deal);
    this.waiting = this.waiting.filter((w) => w.deals.length);
    this.say("member_out", deal, who); return { ok: true, id: deal };
  }

  // ---- a person's own email and calendar -----------------------------------------------------------------------------------------
  conn(who: string, scope: DrScope): DrConn | null { return this.conns.filter((c) => c.who === who && c.scope === scope).at(-1) ?? null; }
  private live(who: string, scope: DrScope): DrConn | null { const c = this.conn(who, scope); return c?.state === "live" ? c : null; }
  /** A person asks to connect their own email or calendar; nobody asks for somebody else. */
  ask(who: string, scope: DrScope, by: string): DrRes {
    if (by !== who) return { ok: false, why: "dr_why_own" };
    if (!this.available()) return { ok: false, why: "dr_soon" };
    const c = this.conn(who, scope);
    if (c?.state === "asked" || c?.state === "live" || !DR.scopes.includes(scope)) return { ok: false, why: "fa_why_state" };
    const id = this.id("DC"); if (!this.door.ask(id, scope).ok) return { ok: false, why: "dr_soon" };
    this.conns.push({ id, who, scope, state: "asked", ref: "", from: "", endedOn: null }); this.say("asked", id, by); return { ok: true, id };
  }
  /** The provider's answer, written by the cloud alone. A calendar that goes live receives the person's open tasks. */
  answer(id: string, a: { granted: boolean; ref?: string }): DrRes {
    const c = this.conns.find((x) => x.id === id);
    if (!c || c.state !== "asked" || (a.granted && !a.ref)) return { ok: false, why: "fa_why_state" };
    if (!a.granted) { c.state = "refused"; this.say("refused", id, "cloud"); return { ok: true, id }; }
    c.state = "live"; c.ref = a.ref!; c.from = this.today(); this.say("granted", id, "cloud");
    if (c.scope === "calendar") for (const t of this.mine(c.who)) this.push(t, false);
    return { ok: true, id };
  }
  /** The person ends a connection: nothing more comes in or goes out, what waited for their choice is dropped, and the provider is told. */
  end(who: string, scope: DrScope, by: string): DrRes {
    if (by !== who) return { ok: false, why: "dr_why_own" };
    const c = this.conn(who, scope); if (!c || (c.state !== "live" && c.state !== "asked")) return { ok: false, why: "fa_why_state" };
    if (c.ref) this.door.end(c.ref);
    c.state = "ended"; c.endedOn = this.today(); this.waiting = this.waiting.filter((w) => w.who !== who || w.kind !== (scope === "calendar" ? "meeting" : "email"));
    this.say("ended", c.id, by); return { ok: true, id: c.id };
  }
  /** A person's own task in their own calendar, only while it is connected. */
  private push(t: DrTask, cancelled: boolean): void {
    const c = this.live(t.owner, "calendar"); if (!c) return;
    this.door.put(c.ref, { uid: `task:${t.id}`, title: t.text, at: t.due, minutes: 0, cancelled });
  }
  /** Contacts among an item's people, and the open deals of their accounts this person is on. */
  private fit(people: readonly string[], who: string): { contacts: string[]; deals: Deal[] } {
    const mail = new Set(people.map((p) => p.trim().toLowerCase())), cs = this.D.crm.contacts.filter((c) => !c.gone && c.email && mail.has(c.email.toLowerCase())), acc = new Set(cs.flatMap((c) => c.accounts.map((a) => a.account)));
    return { contacts: cs.filter((c, i) => cs.findIndex((x) => x.email.toLowerCase() === c.email.toLowerCase()) === i).map((c) => c.id), deals: this.D.deals.filter((d) => this.open(d) && this.onTeam(d, who) && acc.has(d.account)) };
  }
  private join(kind: DrItem["kind"], raw: DrWaiting["raw"], contacts: string[], d: Deal, who: string, planned = false): DrItem {
    const x: DrItem = { id: this.id("DI"), kind, uid: raw.uid, seq: raw.seq, deal: d.id, subject: raw.subject, at: raw.at, minutes: raw.minutes, contacts, via: [who], planned, cancelled: raw.cancelled };
    this.items.push(x); this.waiting = this.waiting.filter((w) => w.kind !== kind || w.raw.uid !== raw.uid);
    this.D.crm.record(who, `deal_${kind}`, d.account); this.say("joined", x.id, who); return x;
  }
  /** Reads what is new in the person's own connected email and calendar (they ask, or the cloud does on its schedule). */
  pull(who: string, by: string): DrRes & { pull?: DrPull } {
    const live = (["calendar", "email"] as const).map((s) => this.live(who, s)).filter((c): c is DrConn => !!c);
    if (by !== who && by !== "cloud") return { ok: false, why: "dr_why_own" };
    if (!live.length) { this.say("pull_refused", who, by); return { ok: false, why: "dr_why_connect" }; }
    const came = live.map((c) => this.door.items(c.ref, c.scope, c.from)); if (came.every((x) => x === null)) { this.say("pull_refused", who, by); return { ok: false, why: "mq_s_unknown" }; }
    const p: DrPull = { id: this.id("DP"), who, at: this.now(), joined: 0, already: 0, updated: 0, waiting: 0, left: 0 };
    for (const [i, c] of live.entries()) {
      const kind = c.scope === "calendar" ? "meeting" as const : "email" as const;
      for (const r of came[i] ?? []) {
        if (r.uid.startsWith("task:")) continue;                                             // a task LynkCRM put there itself
        const key = `${kind}:${r.uid}`, had = this.items.find((x) => x.kind === kind && x.uid === r.uid);
        if (!drTimeOk(r.at) || !r.uid || this.out.has(key) || this.out.has(`${who}|${key}`)) { p.left++; continue; }
        if (had) {
          const hd = this.D.byId(had.deal); if (!hd || !this.onTeam(hd, who)) { p.left++; continue; }          // no longer on that deal's team
          if (!had.via.includes(who)) had.via.push(who);
          if (r.seq > had.seq) { had.seq = r.seq; if (!r.private) had.subject = r.subject.trim(); had.at = r.at; had.minutes = r.minutes ?? 0; had.cancelled = !!r.cancelled; p.updated++; this.say("updated", had.id, who); } else p.already++;
          continue;
        }
        const f = this.fit(r.people, who);
        if (r.private || !f.deals.length) { p.left++; continue; }
        const raw = { uid: r.uid, seq: r.seq, subject: r.subject.trim(), at: r.at, minutes: r.minutes ?? 0, cancelled: !!r.cancelled };
        if (f.deals.length === 1) { this.join(kind, raw, f.contacts, f.deals[0]!, who); p.joined++; continue; }
        const w = this.waiting.find((x) => x.who === who && x.kind === kind && x.raw.uid === r.uid);
        if (w) { w.raw = raw; w.deals = f.deals.map((d) => d.id); } else this.waiting.push({ id: this.id("DW"), who, kind, raw, contacts: f.contacts, deals: f.deals.map((d) => d.id) });
        p.waiting++;
      }
    }
    this.pulls.push(p); this.say("pulled", p.id, by); return { ok: true, id: p.id, pull: p };
  }
  /** The person says which deal an item belongs to, or leaves it out ("" as the deal). Only they see it until then. */
  choose(waitId: string, deal: string, who: string): DrRes {
    const w = this.waiting.find((x) => x.id === waitId && x.who === who); if (!w) return { ok: false, why: "fa_why_state" };
    if (!deal) { this.out.add(`${who}|${w.kind}:${w.raw.uid}`); this.waiting = this.waiting.filter((x) => x !== w); this.say("left_out", w.id, who); return { ok: true, id: w.id }; }
    const d = w.deals.includes(deal) ? this.D.byId(deal) : undefined;
    if (!d || !this.onTeam(d, who)) return { ok: false, why: "dl_why_access" };
    const x = this.join(w.kind, w.raw, w.contacts, d, who); this.say("chosen", x.id, who); return { ok: true, id: x.id };
  }
  /** Someone who brought an item in takes it out again; it never comes back. */
  takeOut(itemId: string, who: string): DrRes {
    const x = this.items.find((y) => y.id === itemId); if (!x) return { ok: false, why: "fa_why_state" };
    if (!x.via.includes(who) || !this.room(x.deal, who)) return { ok: false, why: "dr_why_brought" };
    this.items = this.items.filter((y) => y !== x); this.out.add(`${x.kind}:${x.uid}`); this.say("taken_out", itemId, who); return { ok: true, id: itemId };
  }
  /** Plans a meeting in the room with contacts of the account. It goes to the planner's own calendar only while that is
   *  connected; LynkOmni invites nobody by itself. */
  plan(deal: string, o: { title: string; at: string; minutes: number; contacts: string[] }, who: string): DrRes {
    const d = this.room(deal, who); if (!d) return { ok: false, why: "dl_why_access" };
    const title = o.title.trim(), known = new Set(this.D.crm.contactsAt(d.account).map((c) => c.id));
    if (!title || [...title].length > DR.title_max || !drTimeOk(o.at) || o.at < this.now() || !Number.isInteger(o.minutes) || o.minutes < 1 || o.minutes > DR.meeting_minutes_max) return { ok: false, why: "dr_why_meeting" };
    if (o.contacts.some((c) => !known.has(c))) return { ok: false, why: "crl_why_missing" };
    const uid = `lynk:${this.id("MT")}`, x = this.join("meeting", { uid, seq: 0, subject: title, at: o.at, minutes: o.minutes, cancelled: false }, [...new Set(o.contacts)], d, who, true), c = this.live(who, "calendar");
    if (c) this.door.put(c.ref, { uid, title, at: o.at, minutes: o.minutes, cancelled: false });
    this.say("planned", x.id, who); return { ok: true, id: x.id };
  }

  // ---- the room ------------------------------------------------------------------------------------------------------------------
  /** Everything in a deal's room for someone who may see the deal, newest first; null for anyone else. */
  view(deal: string, who: string): { notes: DrNote[]; tasks: DrTask[]; items: DrItem[] } | null {
    if (!this.room(deal, who)) return null;
    return { notes: this.notes.filter((n) => n.deal === deal).reverse(), tasks: this.tasks.filter((t) => t.deal === deal).sort((a, b) => Number(!!a.done) - Number(!!b.done) || a.due.localeCompare(b.due)), items: this.items.filter((i) => i.deal === deal).sort((a, b) => b.at.localeCompare(a.at)) };
  }
}
