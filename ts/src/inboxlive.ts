/** LynkChat's one inbox and contact centre (enterprise step 7a, requirement ENG-001; Johnny's CHT-01; rules in catalog/service.v1.json
 *  inbox and contact_centre, read through ts/src/service.generated.ts). Conversations on chat, email, the portal, phone, text and
 *  in-app; notes that only the organisation's people see; saved replies in every language with placeholders and actions; the
 *  collision guard; one answer per customer message (no two people ever answer the same message); people with one status across
 *  channels, idle away and per-channel capacity; queues with conditions, primary and fallback groups, required and optional skills;
 *  live conversations offered and passed on when not accepted; transfers; service levels for the first reply, the next reply, the
 *  periodic update and resolution in business minutes of a calendar (ts/src/bizcal.ts) with waiting and solved stopping every
 *  clock; and the live board. LynkChat works on its own; LynkCRM's cases link to these conversations (ts/src/servicelive.ts) and
 *  read them only through here. Times are whole minutes since 1970 (UTC); a message's words stay in this engine and never go into
 *  an event. Routing never reads a customer's value. */
import { SERVICE } from "./service.generated.js";
import { ALWAYS, bizAdd, bizMinutes } from "./bizcal.js";
import type { BizCalendar } from "./bizcal.js";

const IN = SERVICE.inbox;
const CC = SERVICE.contact_centre;
export type InChannel = (typeof SERVICE.channels)[number];
export type InKind = (typeof IN.message_kinds)[number];
export type CcStatus = (typeof CC.statuses)[number];
export type CcState = (typeof CC.conversation_states)[number];
export type CcPriority = (typeof CC.priorities)[number];
export type CcMetric = keyof typeof CC.metrics;
export type CcRole = (typeof CC.agent_roles)[number];
export type CcMode = (typeof CC.assignment)[number];
export const CC_METRICS = Object.keys(CC.metrics) as CcMetric[];
export interface InRes { ok: boolean; why?: string; id?: string; held?: boolean; answered?: number }
export interface InMessage { id: string; conv: string; kind: InKind; author: string; fromCustomer: boolean; text: string; at: number; channel: InChannel; answers: string[]; answeredBy: string | null }
export interface Conversation {
  id: string; seq: number; channel: InChannel; customer: string; org: string; lang: string; assignee: string | null; subject: string; opened: number; last: number;
  state: CcState; priority: CcPriority; tags: string[]; group: string | null; calendar: string; offered: { to: string; at: number } | null; declined: string[];
  waitingSince: number; log: { state: CcState; at: number }[]; solvedAt: number | null; history: { at: number; what: string; by: string }[];
}
export interface SavedReply { id: string; title: string; text: string; variants: Record<string, string>; owner: string | null; state: CcState | null; tags: string[]; uses: number }
export interface CcAgent { id: string; name: string; role: CcRole; groups: string[]; skills: string[]; langs: string[]; status: CcStatus; custom: string | null; capacity: Record<InChannel, number>; lastAssigned: Partial<Record<InChannel, number>>; lastActive: number }
export interface CcQueue { id: string; name: string; channels: InChannel[]; langs: string[]; tags: string[]; priorities: CcPriority[]; primary: string[]; fallback: string[]; skills: string[]; optional: string[]; mode: CcMode; rr: number }
export interface CcTarget { metric: CcMetric; start: number; end: number | null; target: number; elapsed: number; state: "running" | "at_risk" | "missed" | "met" | "paused"; due: number | null }

/** LynkChat's assistant as the author of a message (ts/src/chatassist.ts): never a person, so never a person's reply in the clocks. */
export const IN_ASSISTANT = "assistant";
const OPEN_STATES: readonly CcState[] = ["new", "open", "on_hold"];
const CC_RANK: Record<CcPriority, number> = { low: 0, normal: 1, high: 2, urgent: 3 };

export class LiveInbox {
  convs: Conversation[] = [];
  messages: InMessage[] = [];
  saved: SavedReply[] = [];
  agents: CcAgent[] = [];
  queues: CcQueue[] = [];
  calendars: BizCalendar[] = [ALWAYS];
  customStatuses: string[] = [];
  /** The organisation's own targets, in business minutes, starting from the register's sample defaults. */
  targets: Record<CcPriority, Record<CcMetric, number>> = JSON.parse(JSON.stringify(CC.targets));
  /** who opened or started answering each conversation, and when (the collision guard) */
  private seen = new Map<string, { person: string; at: number }[]>();
  private n = 0;
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }

  // ---- conversations ------------------------------------------------------------------------------------------------------------
  open(channel: InChannel, customer: string, org: string, lang: string, subject: string, at: number, o: { priority?: CcPriority; tags?: string[]; group?: string | null; calendar?: string } = {}): InRes {
    if (!(SERVICE.channels as readonly string[]).includes(channel)) return { ok: false, why: "channel" };
    const id = this.id("cv");
    this.convs.push({ id, seq: this.convs.length, channel, customer, org, lang, assignee: null, subject, opened: at, last: at, state: "new", priority: o.priority ?? "normal", tags: [...(o.tags ?? [])],
      group: o.group ?? null, calendar: o.calendar ?? this.calendars[0]!.id, offered: null, declined: [], waitingSince: at, log: [{ state: "new", at }], solvedAt: null, history: [{ at, what: "opened", by: "customer" }] });
    return { ok: true, id };
  }
  conv(id: string): Conversation | undefined { return this.convs.find((c) => c.id === id); }
  /** Assignment by a person or by LynkCRM's routing. */
  assign(conv: string, person: string | null, at?: number): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    c.assignee = person; c.offered = null;
    const a = this.agent(person);
    if (a && at !== undefined) a.lastAssigned[c.channel] = at;
    return { ok: true };
  }

  /** The customer writes (on the conversation's channel or another one LynkOmni carries); waiting or solved conversations open again. */
  fromCustomer(conv: string, text: string, at: number, channel?: InChannel): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (!text.trim()) return { ok: false, why: "empty" };
    if (c.state === "closed") return { ok: false, why: "closed" };
    if (c.state === "solved" && at - (c.solvedAt ?? at) > CC.reopen_days * 1440) return { ok: false, why: "closed" };
    const id = this.id("m");
    this.messages.push({ id, conv, kind: "public", author: c.customer, fromCustomer: true, text, at, channel: channel ?? c.channel, answers: [], answeredBy: null });
    c.last = at;
    if (c.state === "pending" || c.state === "on_hold" || c.state === "solved") this.move(c, "open", at, "customer");
    if (!c.assignee && !c.offered && c.state !== "new") c.waitingSince = Math.min(c.waitingSince, at);
    return { ok: true, id };
  }
  /** Someone of the organisation opens the conversation or starts answering: the guard remembers it for collision_seconds. */
  look(conv: string, person: string, at: number): void {
    const list = (this.seen.get(conv) ?? []).filter((x) => x.person !== person && at - x.at < IN.collision_seconds / 60 + 1);
    list.push({ person, at }); this.seen.set(conv, list);
    this.active(person, at);
  }
  /** Others looking at the same conversation within the guard's time. */
  others(conv: string, person: string, at: number): string[] {
    return (this.seen.get(conv) ?? []).filter((x) => x.person !== person && (at - x.at) * 60 < IN.collision_seconds).map((x) => x.person);
  }
  /** Customer messages nobody has answered yet. */
  unanswered(conv: string): InMessage[] { return this.messages.filter((m) => m.conv === conv && m.fromCustomer && !m.answeredBy); }
  /** An answer (public) or a note. A public answer is held until its writer confirms when someone else is on the conversation, when it
   *  is assigned to someone else, or when another person's answer arrived after `seenId` (the last message the writer saw). Each public
   *  answer answers only the customer messages nobody has answered yet: no two people ever answer the same message. */
  write(conv: string, person: string, kind: InKind, text: string, at: number, confirm = false, seenId?: string): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (!(IN.message_kinds as readonly string[]).includes(kind)) return { ok: false, why: "kind" };
    if (!text.trim()) return { ok: false, why: "empty" };
    if (/\{\w+\}/.test(text)) return { ok: false, why: "placeholder" };
    if (c.state === "closed") return { ok: false, why: "closed" };
    if (kind === "public" && this.agent(person)?.role === "observer") return { ok: false, why: "observer" };
    if (kind === "public" && !confirm) {
      if (this.others(conv, person, at).length) return { ok: false, why: "someone_else", held: true };
      if (c.assignee && c.assignee !== person) return { ok: false, why: "assigned_to_other", held: true };
      if (seenId !== undefined && this.answeredSince(conv, seenId, person)) return { ok: false, why: "answered_meanwhile", held: true };
    }
    this.look(conv, person, at);
    const id = this.id("m");
    const answers = kind === "public" ? this.unanswered(conv).map((m) => m.id) : [];
    for (const m of this.messages) if (answers.includes(m.id)) m.answeredBy = id;
    this.messages.push({ id, conv, kind, author: person, fromCustomer: false, text, at, channel: c.channel, answers, answeredBy: null });
    c.last = at;
    if (kind === "public" && c.state === "new") this.move(c, "open", at, person);
    return { ok: true, id, answered: answers.length };
  }
  /** The assistant's answer, only on a conversation no person has, was offered, is looking at or has answered; it then waits on the customer. */
  assist(conv: string, text: string, at: number, answering: boolean): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (!text.trim() || /\{\w+\}/.test(text)) return { ok: false, why: "placeholder" };
    if (c.state === "solved" || c.state === "closed") return { ok: false, why: "closed" };
    if (this.withPerson(conv, at)) return { ok: false, why: "person_has_it" };
    const id = this.id("m"), answers = answering ? this.unanswered(conv).map((m) => m.id) : [];
    for (const m of this.messages) if (answers.includes(m.id)) m.answeredBy = id;
    this.messages.push({ id, conv, kind: "public", author: IN_ASSISTANT, fromCustomer: false, text, at, channel: c.channel, answers, answeredBy: null });
    c.last = at; if (answering) this.move(c, "pending", at, IN_ASSISTANT);
    return { ok: true, id, answered: answers.length };
  }
  /** Does a person have this conversation: assigned, offered, being looked at, or already answered by one? */
  withPerson(conv: string, at: number): boolean {
    const c = this.conv(conv); return !!c && (!!c.assignee || !!c.offered || this.others(conv, "", at).length > 0 || this.firstAnswer(conv) !== null);
  }
  /** The assistant could not settle it: the customer's last question counts as unanswered again and the conversation goes to routing. */
  toPeople(conv: string, at: number, urgent: boolean): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    const last = this.messages.filter((m) => m.conv === conv && m.fromCustomer).at(-1), by = last && this.messages.find((m) => m.id === last.answeredBy);
    if (last && by?.author === IN_ASSISTANT) { last.answeredBy = null; by.answers = by.answers.filter((x) => x !== last.id); }
    if (urgent) c.priority = "urgent";
    if (c.state !== "new") this.move(c, "open", at, IN_ASSISTANT);
    c.history.push({ at, what: "to_people", by: IN_ASSISTANT });
    return { ok: true };
  }
  private answeredSince(conv: string, seenId: string, person: string): boolean {
    const i = this.messages.findIndex((m) => m.id === seenId);
    return this.messages.some((m, j) => j > i && m.conv === conv && !m.fromCustomer && m.kind === "public" && m.author !== person);
  }
  /** What the organisation's people see: every message, notes marked. */
  staffView(conv: string): InMessage[] { return this.messages.filter((m) => m.conv === conv); }
  /** What the customer sees on any channel or the portal: never a note. */
  customerView(conv: string): InMessage[] { return this.messages.filter((m) => m.conv === conv && m.kind === "public"); }
  /** The first public answer from the organisation, if any. */
  firstAnswer(conv: string): number | null { const m = this.messages.find((x) => x.conv === conv && x.kind === "public" && !x.fromCustomer && x.author !== IN_ASSISTANT); return m ? m.at : null; }

  /** Moves a conversation between its states; pending (waiting on the customer) and solved stop every clock. */
  setState(conv: string, state: CcState, by: string, at: number): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (c.state === "closed") return { ok: false, why: "closed" };
    if (state === "closed" && c.state !== "solved") return { ok: false, why: "solve_first" };
    if (state === "new") return { ok: false, why: "state" };
    this.move(c, state, at, by); this.active(by, at);
    return { ok: true };
  }
  private move(c: Conversation, state: CcState, at: number, by: string): void {
    if (c.state === state) return;
    c.state = state; c.log.push({ state, at }); c.history.push({ at, what: state, by });
    if (state === "solved") c.solvedAt = at;
  }
  tag(conv: string, tags: string[]): InRes { const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" }; for (const t of tags) if (!c.tags.includes(t)) c.tags.push(t); return { ok: true }; }

  // ---- saved replies ------------------------------------------------------------------------------------------------------------
  addSaved(title: string, text: string, o: { owner?: string | null; state?: CcState | null; tags?: string[]; variants?: Record<string, string> } = {}): InRes {
    if (!title.trim() || !text.trim()) return { ok: false, why: "empty" };
    if (o.state === "new") return { ok: false, why: "state" };
    const id = this.id("sr");
    this.saved.push({ id, title, text, variants: { ...(o.variants ?? {}) }, owner: o.owner ?? null, state: o.state ?? null, tags: [...(o.tags ?? [])], uses: 0 });
    return { ok: true, id };
  }
  /** The saved replies a person may use: the shared ones and their own. */
  savedFor(person: string): SavedReply[] { return this.saved.filter((s) => s.owner === null || s.owner === person); }
  /** A saved reply with its placeholders filled, in the given language when it has that variant; refused while any placeholder is left. */
  fill(id: string, vars: Record<string, string>, lang?: string): { ok: boolean; why?: string; text?: string; missing?: string[] } {
    const s = this.saved.find((x) => x.id === id); if (!s) return { ok: false, why: "saved_reply" };
    const missing: string[] = [];
    const base = (lang && s.variants[lang]) || s.text;
    const text = base.replace(/\{(\w+)\}/g, (m, k: string) => { const v = vars[k]; if (v === undefined || !v.trim()) { missing.push(k); return m; } return v; });
    return missing.length ? { ok: false, why: "placeholder", missing } : { ok: true, text };
  }
  /** Sends a saved reply on a conversation in its language, then applies the reply's state and tags. */
  useSaved(conv: string, id: string, person: string, vars: Record<string, string>, at: number, confirm = false): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    const s = this.savedFor(person).find((x) => x.id === id); if (!s) return { ok: false, why: "saved_reply" };
    const f = this.fill(id, vars, c.lang); if (!f.ok) return { ok: false, why: f.why! };
    const r = this.write(conv, person, "public", f.text!, at, confirm); if (!r.ok) return r;
    s.uses += 1; this.tag(conv, s.tags);
    if (s.state) this.move(c, s.state, at, person);
    return r;
  }

  // ---- people, statuses and capacity --------------------------------------------------------------------------------------------
  agent(id: string | null): CcAgent | undefined { return this.agents.find((a) => a.id === id); }
  addAgent(a: { id: string; name: string; role?: CcRole; groups?: string[]; skills?: string[]; langs?: string[]; capacity?: Partial<Record<InChannel, number>> }): CcAgent {
    const x: CcAgent = { id: a.id, name: a.name, role: a.role ?? "agent", groups: [...(a.groups ?? [])], skills: [...(a.skills ?? [])], langs: [...(a.langs ?? [])], status: "offline", custom: null,
      capacity: { ...CC.capacity, ...(a.capacity ?? {}) } as Record<InChannel, number>, lastAssigned: {}, lastActive: 0 };
    this.agents.push(x); return x;
  }
  addCustomStatus(by: string, name: string): InRes {
    if (!this.lead(by)) return { ok: false, why: "role" };
    if (!name.trim()) return { ok: false, why: "empty" };
    if (this.customStatuses.length >= CC.custom_statuses_max) return { ok: false, why: "limit" };
    if (!this.customStatuses.includes(name)) this.customStatuses.push(name);
    return { ok: true };
  }
  private lead(by: string): boolean { const a = this.agent(by); return !!a && (a.role === "lead" || a.role === "admin"); }
  private active(person: string, at: number): void { const a = this.agent(person); if (a) a.lastActive = Math.max(a.lastActive, at); }
  /** One status across every channel. A custom status counts as away. Going away or offline gives offered and live conversations back. */
  setStatus(agent: string, status: CcStatus, at: number, custom: string | null = null): InRes {
    const a = this.agent(agent); if (!a) return { ok: false, why: "agent" };
    if (custom !== null && (status !== "away" || !this.customStatuses.includes(custom))) return { ok: false, why: "custom" };
    a.status = status; a.custom = custom; if (status === "online") a.lastActive = at;
    if (status !== "online") this.giveBack(a, at);
    return { ok: true };
  }
  private giveBack(a: CcAgent, at: number): void {
    for (const c of this.convs) {
      if (c.offered?.to === a.id) { c.offered = null; c.history.push({ at, what: "returned", by: a.id }); }
      if (c.assignee === a.id && OPEN_STATES.includes(c.state) && (CC.live_channels as readonly string[]).includes(c.channel)) { c.assignee = null; c.history.push({ at, what: "returned", by: a.id }); }
    }
  }
  /** Open conversations a person carries on a channel: offered ones and assigned ones that are not waiting; a live one quiet for
   *  inactive_minutes no longer counts. */
  load(agent: string, ch: InChannel, now: number): number {
    const live = (CC.live_channels as readonly string[]).includes(ch);
    return this.convs.filter((c) => c.channel === ch && (c.offered?.to === agent || (c.assignee === agent && (c.state === "new" || c.state === "open") && !(live && now - c.last >= CC.inactive_minutes)))).length;
  }
  spare(agent: string, ch: InChannel, now: number): number { const a = this.agent(agent); return a ? a.capacity[ch] - this.load(agent, ch, now) : 0; }

  // ---- queues and routing -------------------------------------------------------------------------------------------------------
  addQueue(by: string, q: { id: string; name: string; channels?: InChannel[]; langs?: string[]; tags?: string[]; priorities?: CcPriority[]; primary: string[]; fallback?: string[]; skills?: string[]; optional?: string[]; mode?: CcMode }): InRes {
    if (!this.lead(by)) return { ok: false, why: "role" };
    if (!q.primary.length) return { ok: false, why: "group" };
    if (this.queues.some((x) => x.id === q.id)) return { ok: false, why: "exists" };
    this.queues.push({ id: q.id, name: q.name, channels: [...(q.channels ?? [])], langs: [...(q.langs ?? [])], tags: [...(q.tags ?? [])], priorities: [...(q.priorities ?? [])], primary: [...q.primary],
      fallback: [...(q.fallback ?? [])], skills: [...(q.skills ?? [])], optional: [...(q.optional ?? [])], mode: q.mode ?? "spare_capacity", rr: 0 });
    return { ok: true, id: q.id };
  }
  /** The first queue whose conditions a conversation meets; none means the standard queue (its group, or everyone). */
  queueOf(c: Conversation): CcQueue | null {
    return this.queues.find((q) => (!q.channels.length || q.channels.includes(c.channel)) && (!q.langs.length || q.langs.includes(c.lang))
      && (!q.tags.length || q.tags.some((t) => c.tags.includes(t))) && (!q.priorities.length || q.priorities.includes(c.priority))) ?? null;
  }
  /** Conversations waiting for someone, in the register's order: soonest reply due, then priority, then oldest wait. */
  waiting(now: number): Conversation[] {
    const due = (c: Conversation): number => { const t = this.reply(c, now); return t?.due ?? Number.MAX_SAFE_INTEGER; };
    return this.convs.filter((c) => !c.assignee && !c.offered && (c.state === "new" || c.state === "open"))
      .sort((x, y) => due(x) - due(y) || CC_RANK[y.priority] - CC_RANK[x.priority] || x.waitingSince - y.waitingSince || x.seq - y.seq);
  }
  private eligible(a: CcAgent, c: Conversation, q: CcQueue | null, now: number): boolean {
    if (a.role === "observer" || a.status !== "online" || c.declined.includes(a.id)) return false;
    if (a.langs.length && !a.langs.includes(c.lang)) return false;
    const need = [...(q?.skills ?? []), ...(q && now - c.waitingSince < CC.skills_timeout_minutes ? q.optional : [])];
    if (!need.every((s) => a.skills.includes(s))) return false;
    return this.spare(a.id, c.channel, now) > 0;
  }
  private pool(c: Conversation, q: CcQueue | null, now: number): CcAgent[] {
    const inGroups = (gs: string[]): CcAgent[] => this.agents.filter((a) => a.groups.some((g) => gs.includes(g)) && this.eligible(a, c, q, now));
    if (q) { const p = inGroups(q.primary); return p.length ? p : inGroups(q.fallback); }
    return c.group ? inGroups([c.group]) : this.agents.filter((a) => this.eligible(a, c, null, now));
  }
  /** Offers that were not accepted in time pass on, then every waiting conversation is routed: live ones are offered, others assigned. */
  route(now: number): number {
    for (const c of this.convs) if (c.offered && now - c.offered.at >= CC.offer_minutes) { c.declined.push(c.offered.to); c.history.push({ at: now, what: "not_accepted", by: c.offered.to }); c.offered = null; }
    let n = 0;
    for (const c of this.waiting(now)) {
      const q = this.queueOf(c), pool = this.pool(c, q, now);
      if (!pool.length) continue;
      let pick: CcAgent;
      if (q?.mode === "round_robin") { const s = [...pool].sort((x, y) => (x.id < y.id ? -1 : 1)); pick = s[q.rr % s.length]!; q.rr += 1; }
      else pick = [...pool].sort((x, y) => this.spare(y.id, c.channel, now) - this.spare(x.id, c.channel, now)
        || (x.lastAssigned[c.channel] ?? -1) - (y.lastAssigned[c.channel] ?? -1) || (x.id < y.id ? -1 : 1))[0]!;
      pick.lastAssigned[c.channel] = now;
      if ((CC.live_channels as readonly string[]).includes(c.channel)) { c.offered = { to: pick.id, at: now }; c.history.push({ at: now, what: "offered", by: pick.id }); }
      else { c.assignee = pick.id; c.history.push({ at: now, what: "assigned", by: "routing" }); }
      n++;
    }
    return n;
  }
  accept(conv: string, agent: string, now: number): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (c.offered?.to !== agent) return { ok: false, why: "not_offered" };
    if (now - c.offered.at >= CC.offer_minutes) return { ok: false, why: "too_late" };
    c.assignee = agent; c.offered = null; c.history.push({ at: now, what: "accepted", by: agent }); this.active(agent, now);
    return { ok: true };
  }
  decline(conv: string, agent: string, now: number): InRes {
    const c = this.conv(conv); if (!c || c.offered?.to !== agent) return { ok: false, why: "not_offered" };
    c.declined.push(agent); c.offered = null; c.history.push({ at: now, what: "declined", by: agent }); this.active(agent, now);
    return { ok: true };
  }
  /** Hands a conversation to another group, with a note for them; it goes back to routing. */
  transfer(conv: string, group: string, by: string, note: string, at: number): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (!this.agent(by)) return { ok: false, why: "agent" };
    if (!note.trim()) return { ok: false, why: "note" };
    const w = this.write(conv, by, "note", note, at); if (!w.ok) return w;
    c.group = group; c.assignee = null; c.offered = null; c.declined = []; c.waitingSince = at; c.history.push({ at, what: "transferred", by });
    return { ok: true };
  }
  /** People who stayed idle for idle_minutes go away; then routing runs. */
  tick(now: number): { away: number; routed: number } {
    let away = 0;
    for (const a of this.agents) if (a.status === "online" && now - a.lastActive >= CC.idle_minutes) { this.setStatus(a.id, "away", now); away++; }
    return { away, routed: this.route(now) };
  }

  // ---- service levels -----------------------------------------------------------------------------------------------------------
  cal(id: string): BizCalendar { return this.calendars.find((c) => c.id === id) ?? this.calendars[0]!; }
  /** Business minutes in [a, b) spent in the states a metric counts. */
  counted(c: Conversation, metric: CcMetric, a: number, b: number): number {
    const states = CC.metrics[metric] as readonly string[], cal = this.cal(c.calendar);
    let sum = 0;
    c.log.forEach((s, i) => {
      const end = i + 1 < c.log.length ? c.log[i + 1]!.at : Number.MAX_SAFE_INTEGER;
      if (states.includes(s.state)) sum += bizMinutes(cal, Math.max(a, s.at), Math.min(b, end));
    });
    return sum;
  }
  /** Every time the metric's clock ran, from start to end (null while still running). */
  spans(c: Conversation, metric: CcMetric): { start: number; end: number | null }[] {
    const ms = this.messages.filter((m) => m.conv === c.id && m.kind === "public" && m.author !== IN_ASSISTANT);
    const answers = ms.filter((m) => !m.fromCustomer);
    const first = answers[0];
    const solvedEnd = c.state === "solved" || c.state === "closed" ? c.solvedAt : null;
    if (metric === "first_reply" && !first && solvedEnd !== null) return [];   // settled without a person: no person's first reply was due
    if (metric === "first_reply") return [{ start: c.opened, end: first ? first.at : null }];
    if (metric === "resolution") return [{ start: c.opened, end: solvedEnd }];
    const out: { start: number; end: number | null }[] = [];
    if (!first) return out;
    if (metric === "next_reply") {
      let open: number | null = null;
      for (const m of ms) {
        if (m.at < first.at || m === first) continue;
        if (m.fromCustomer && open === null) open = m.at;
        else if (!m.fromCustomer && open !== null) { out.push({ start: open, end: m.at }); open = null; }
      }
      if (open !== null) out.push({ start: open, end: null });
      return out;
    }
    answers.forEach((m, i) => out.push({ start: m.at, end: answers[i + 1]?.at ?? solvedEnd }));   // periodic update
    return out;
  }
  private judge(c: Conversation, metric: CcMetric, s: { start: number; end: number | null }, now: number): CcTarget {
    const target = this.targets[c.priority][metric];
    const elapsed = this.counted(c, metric, s.start, s.end ?? now);
    let state: CcTarget["state"];
    if (s.end !== null) state = elapsed <= target ? "met" : "missed";
    else if (elapsed > target) state = "missed";
    else if (!(CC.metrics[metric] as readonly string[]).includes(c.state)) state = "paused";
    else state = elapsed * 10000 >= target * SERVICE.sla.at_risk_bp ? "at_risk" : "running";
    const due = state === "running" || state === "at_risk" ? bizAdd(this.cal(c.calendar), now, target - elapsed) : null;
    return { metric, start: s.start, end: s.end, target, elapsed, state, due };
  }
  /** The metric's latest clock on a conversation (null when it never ran). */
  sla(conv: string, metric: CcMetric, now: number): CcTarget | null {
    const c = this.conv(conv); if (!c) return null;
    const s = this.spans(c, metric); return s.length ? this.judge(c, metric, s[s.length - 1]!, now) : null;
  }
  /** Every clock the metric ran on a conversation. */
  slaAll(conv: string, metric: CcMetric, now: number): CcTarget[] { const c = this.conv(conv); return c ? this.spans(c, metric).map((s) => this.judge(c, metric, s, now)) : []; }
  /** The reply clock now running: the first reply until answered, then the next reply. */
  reply(c: Conversation, now: number): CcTarget | null {
    for (const m of ["first_reply", "next_reply"] as const) { const t = this.sla(c.id, m, now); if (t && t.end === null) return t; }
    return null;
  }

  // ---- the live board and reports ----------------------------------------------------------------------------------------------
  board(now: number): { queues: { id: string; name: string; waiting: number; offered: number; longest: number; atRisk: number; missed: number }[]; agents: { id: string; name: string; status: CcStatus; custom: string | null; load: number; capacity: number }[]; open: number; solved: number } {
    const byQ = new Map<string, Conversation[]>();
    for (const c of this.convs) if (!c.assignee && (c.state === "new" || c.state === "open")) { const k = this.queueOf(c)?.id ?? "standard"; byQ.set(k, [...(byQ.get(k) ?? []), c]); }
    const names = [...this.queues.map((q) => [q.id, q.name] as const), ["standard", ""] as const];
    const queues = names.filter(([id]) => id !== "standard" || byQ.has("standard")).map(([id, name]) => {
      const cs = byQ.get(id) ?? [], wait = cs.filter((c) => !c.offered), rs = cs.map((c) => this.reply(c, now)).filter((t): t is CcTarget => !!t);
      return { id, name, waiting: wait.length, offered: cs.length - wait.length, longest: wait.length ? now - Math.min(...wait.map((c) => c.waitingSince)) : 0, atRisk: rs.filter((t) => t.state === "at_risk").length, missed: rs.filter((t) => t.state === "missed").length };
    });
    const ch = SERVICE.channels as readonly InChannel[];
    const agents = this.agents.filter((a) => a.role !== "observer").map((a) => ({ id: a.id, name: a.name, status: a.status, custom: a.custom, load: ch.reduce((s, x) => s + this.load(a.id, x, now), 0), capacity: ch.reduce((s, x) => s + a.capacity[x], 0) }));
    return { queues, agents, open: this.convs.filter((c) => OPEN_STATES.includes(c.state)).length, solved: this.convs.filter((c) => c.state === "solved" || c.state === "closed").length };
  }
  /** Met, missed and still running for each metric, over every clock that ran. */
  report(now: number): Record<CcMetric, { met: number; missed: number; running: number }> {
    const out = {} as Record<CcMetric, { met: number; missed: number; running: number }>;
    for (const m of CC_METRICS) {
      const r = { met: 0, missed: 0, running: 0 };
      for (const c of this.convs) for (const t of this.slaAll(c.id, m, now)) { if (t.state === "met") r.met++; else if (t.state === "missed") r.missed++; else r.running++; }
      out[m] = r;
    }
    return out;
  }
}
