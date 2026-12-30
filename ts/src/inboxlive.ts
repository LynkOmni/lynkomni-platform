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
import { ALWAYS, bizAdd, bizMinutes, bizProblems } from "./bizcal.js";
import { cvLine } from "./chatvisit.js";
import { caTokens } from "./chatplain.js";
import type { BizCalendar } from "./bizcal.js";
import { CHAT } from "./chat.generated.js";
import { mask } from "./chat.js";
import { dkBackWhy, dkFixWhy, dkHide, dkJoinWhy, dkLabel, dkLabelWhy, dkNamed, dkPlain } from "./chatdesk.js";
import type { DkMsg } from "./chatdesk.js";

const IN = SERVICE.inbox;
const IN_CODE_WORDS = SERVICE.code_words as Record<string, readonly string[]>;
const CC = SERVICE.contact_centre;
const IN_DESK = { ...CC.desk, fix_minutes: CHAT.edit.window_minutes };
export type InChannel = (typeof SERVICE.channels)[number];
export type InKind = (typeof IN.message_kinds)[number];
export type CcStatus = (typeof CC.statuses)[number];
export type CcState = (typeof CC.conversation_states)[number];
export type CcPriority = (typeof CC.priorities)[number];
export type CcMetric = keyof typeof CC.metrics;
export type CcRole = (typeof CC.agent_roles)[number];
export type CcMode = (typeof CC.assignment)[number];
export const CC_METRICS = Object.keys(CC.metrics) as CcMetric[];
export interface InRes { ok: boolean; why?: string; id?: string; held?: boolean; answered?: number; /** This answer came before: nothing was added. */ again?: boolean; /** Customer messages that came after the writer looked and still wait. */ newer?: number; /** Card numbers or codes that were hidden. */ masked?: string[]; /** The customer waits for an answer again. */ waits?: boolean; /** The colleagues a note names. */ named?: string[]; /** The conversation the message joined, when the old one was closed. */ conv?: string }
export interface InMessage { id: string; conv: string; kind: InKind; author: string; fromCustomer: boolean; text: string; at: number; channel: InChannel; answers: string[]; answeredBy: string | null; /** The channel's own number for the message: a second delivery is the same message. */ ref?: string; /** When its writer corrected it, or took it back. */ edited?: number; removed?: number; /** When a lead hid a part of it for good. */ hidden?: number; replyTo?: string; files?: InFile[] }
/** A photo or a file with an answer: what it is called and how big it is; the file itself stays with the page or the cloud. */
export interface InFile { id: string; kind: "photo" | "file"; name: string; size: number }
export interface InList { id: string; owner: string; name: string; ask: { words: string; channel: string; state: string } }
export interface Conversation {
  /** Since when it waits, and the place in line its customer was shown last: it never goes back. */ place?: [number, number]; /** Proposed labels somebody refused for this chat. */ noLabels?: string[];
  id: string; seq: number; /** The business's own name for its state. */ own: string | null; channel: InChannel; customer: string; org: string; lang: string; assignee: string | null; subject: string; opened: number; last: number;
  state: CcState; priority: CcPriority; tags: string[]; group: string | null; calendar: string; offered: { to: string; at: number } | null; declined: string[];
  waitingSince: number; log: { state: CcState; at: number }[]; solvedAt: number | null; history: { at: number; what: string; by: string }[];
  /** The group it was handed to; it wins over every queue's conditions. */ handed?: string | null; /** The closed conversation this one continues. */ follows?: string | null; /** The chat this one went into. */ joined?: string;
}
export interface SavedReply { id: string; title: string; text: string; variants: Record<string, string>; owner: string | null; state: CcState | null; tags: string[]; uses: number }
export interface CcAgent { id: string; name: string; role: CcRole; groups: string[]; skills: string[]; langs: string[]; status: CcStatus; custom: string | null; capacity: Record<InChannel, number>; lastAssigned: Partial<Record<InChannel, number>>; lastActive: number; /** Working hours (contact_centre.work): a calendar, or LynkHR's shifts; at work when last looked; no new chats any more; LynkChat is open on their device; online as soon as they open it; who changed their status. */ hours?: BizCalendar | null; shifts?: [number, number][] | null; on?: boolean | null; ending?: boolean; here?: boolean; waitOn?: boolean; told?: { by: string; status: CcStatus; custom: string | null; at: number } | null; /** Left the organisation: never routed to again. */ gone?: boolean }
export interface CcQueue { id: string; name: string; channels: InChannel[]; langs: string[]; tags: string[]; priorities: CcPriority[]; primary: string[]; fallback: string[]; skills: string[]; optional: string[]; mode: CcMode; last: string }
export interface CcTarget { metric: CcMetric; start: number; end: number | null; target: number; elapsed: number; state: "running" | "at_risk" | "missed" | "met" | "paused"; due: number | null }

/** LynkChat's assistant as the author of a message (ts/src/chatassist.ts): never a person, so never a person's reply in the clocks. */
export const IN_ASSISTANT = "assistant";
const OPEN_STATES: readonly CcState[] = ["new", "open", "on_hold"];
const isLive = (ch: InChannel): boolean => (CC.live_channels as readonly string[]).includes(ch);
const inBase = (l: string): string => l.toLowerCase().split("-")[0]!;
const CC_RANK: Record<CcPriority, number> = { low: 0, normal: 1, high: 2, urgent: 3 };

export class LiveInbox {
  convs: Conversation[] = [];
  messages: InMessage[] = [];
  saved: SavedReply[] = [];
  /** Who was named in a note and has not opened that chat since. */
  /** The business's own names for LynkChat's states; every clock stays that of the state behind the name. */
  states: { id: string; name: string; base: CcState }[] = [];
  named: { to: string; conv: string; msg: string; by: string; at: number }[] = [];
  agents: CcAgent[] = [];
  queues: CcQueue[] = [];
  calendars: BizCalendar[] = [ALWAYS];
  customStatuses: string[] = []; /** The business's own words for a label. */ labelWords: { label: string; words: string[] }[] = [];
  /** The organisation's own targets, in business minutes, starting from the register's sample defaults. */
  targets: Record<CcPriority, Record<CcMetric, number>> = JSON.parse(JSON.stringify(CC.targets));
  /** who opened or started answering each conversation, and when (the collision guard) */
  private byId = new Map<string, Conversation>(); private byConv = new Map<string, InMessage[]>(); private byMsg = new Map<string, InMessage>(); private refs = new Map<string, InMessage>();
  private agentOf = new Map<string, CcAgent>(); private held = new Map<string, Set<Conversation>>();
  /** Who carries a conversation now: the one place an assignee or an offer changes. */
  private give(c: Conversation, assignee: string | null, offered: Conversation["offered"] = null): void {
    for (const p of [c.assignee, c.offered?.to]) if (p) this.held.get(p)?.delete(c);
    c.assignee = assignee; c.offered = offered;
    for (const p of [assignee, offered?.to]) if (p) (this.held.get(p) ?? this.held.set(p, new Set()).get(p)!).add(c);
  }
  /** Asked before a customer's message comes in, and told once it is (ts/src/chatcover.ts). */
  guard: { may: (c: Conversation, text: string, at: number) => string; heard: (c: Conversation, m: InMessage) => void } | null = null;
  /** Card numbers always, and codes and passwords beside a word for them, are hidden before anything is kept. */
  private hide(c: Conversation, text: string): { text: string; found: string[] } {
    const w = IN_CODE_WORDS; return mask(CHAT, text, [...(w[c.lang] ?? w[inBase(c.lang)] ?? []), ...w["en"]!]);
  }
  /** Words kept for later, with card numbers and codes hidden as in any message. */
  clean(conv: string, text: string): string { const c = this.conv(conv); return c ? this.hide(c, text).text : ""; }
  private keep(m: InMessage): void { this.messages.push(m); this.byMsg.set(m.id, m); (this.byConv.get(m.conv) ?? this.byConv.set(m.conv, []).get(m.conv)!).push(m); }
  /** The messages of one conversation, in the order they reached LynkChat. */
  of(conv: string): readonly InMessage[] { return this.byConv.get(conv) ?? []; }
  private seen = new Map<string, { person: string; at: number }[]>();
  private n = 0;
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }

  // ---- conversations ------------------------------------------------------------------------------------------------------------
  open(channel: InChannel, customer: string, org: string, lang: string, subject: string, at: number, o: { priority?: CcPriority; tags?: string[]; group?: string | null; calendar?: string } = {}): InRes {
    if (!(SERVICE.channels as readonly string[]).includes(channel)) return { ok: false, why: "channel" };
    const id = this.id("cv");
    const c: Conversation = { id, seq: this.convs.length, channel, customer, org, lang, assignee: null, subject, opened: at, last: at, state: "new", priority: o.priority ?? "normal", tags: [...(o.tags ?? [])],
      group: o.group ?? null, calendar: o.calendar ?? this.calendars[0]!.id, offered: null, declined: [], waitingSince: at, log: [{ state: "new", at }], solvedAt: null, history: [{ at, what: "opened", by: "customer" }], handed: null, follows: null, own: null };
    this.convs.push(c); this.byId.set(id, c);
    return { ok: true, id };
  }
  conv(id: string): Conversation | undefined { return this.byId.get(id); }
  /** Assignment by a person or by LynkCRM's routing. */
  assign(conv: string, person: string | null, at?: number): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    const a = this.agent(person);
    if (a && (a.role === "observer" || a.gone)) return { ok: false, why: "agent" };
    if (person === null && c.assignee && at !== undefined) c.waitingSince = this.unanswered(conv)[0]?.at ?? at;
    this.give(c, person);
    if (a && at !== undefined) a.lastAssigned[c.channel] = at;
    return { ok: true };
  }

  /** The customer writes (on the conversation's channel or another one LynkOmni carries); waiting or solved conversations open again. */
  /** ref is the channel's own number for the message: the same one delivered again changes nothing. A conversation that is closed, or
   *  solved longer ago than reopen_days, stays closed and the message opens a new one that names it: no customer's words are lost. */
  fromCustomer(conv: string, text: string, at: number, channel?: InChannel, ref?: string, files: InFile[] = []): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (c.joined) return this.fromCustomer(c.joined, text, at, channel, ref, files);     // the chat went into another one
    if (!text.trim() && !files.length) return { ok: false, why: "empty" }; if (files.length > IN_DESK.files_max) return { ok: false, why: "files" };
    const key = ref ? `${channel ?? c.channel}|${ref}` : "", had = key ? this.refs.get(key) : undefined;
    if (had) return { ok: true, id: had.id, conv: had.conv };
    const wait = this.guard?.may(c, text, at); if (wait) return { ok: false, why: wait };
    if (c.state === "closed" || (c.state === "solved" && at - (c.solvedAt ?? at) > CC.reopen_days * 1440)) {
      const next = this.convs.find((x) => x.follows === conv && x.state !== "closed"), to = next?.id ?? this.open(channel ?? c.channel, c.customer, c.org, c.lang, c.subject, at, { priority: c.priority, tags: c.tags, group: c.group, calendar: c.calendar }).id!;
      this.conv(to)!.follows = conv; return { ...this.fromCustomer(to, text, at, channel, ref, files), why: "closed" };
    }
    const id = this.id("m"), safe = this.hide(c, text), m: InMessage = { id, conv, kind: "public", author: c.customer, fromCustomer: true, text: safe.text, at, channel: channel ?? c.channel, answers: [], answeredBy: null, ...(ref ? { ref } : {}), ...(files.length ? { files } : {}) };
    this.keep(m); if (key) this.refs.set(key, m);
    c.last = Math.max(c.last, at);
    const again = c.state === "pending" || c.state === "on_hold" || c.state === "solved"; if (again) this.move(c, "open", at, "customer");
    if (!c.assignee && !c.offered && c.state !== "new") c.waitingSince = Math.min(c.waitingSince, at);
    // a live conversation opened again never waits for someone who is not there
    if (again && c.assignee && isLive(c.channel) && this.agent(c.assignee) && this.agent(c.assignee)!.status !== "online") { this.give(c, null); c.waitingSince = at; c.history.push({ at, what: "returned", by: "customer" }); }
    this.guard?.heard(c, m);
    return { ok: true, id, conv, ...(safe.found.length ? { masked: safe.found } : {}) };
  }
  /** Someone of the organisation opens the conversation or starts answering: the guard remembers it for collision_seconds. */
  look(conv: string, person: string, at: number): void {
    const list = (this.seen.get(conv) ?? []).filter((x) => x.person !== person && at - x.at < IN.collision_seconds / 60 + 1);
    list.push({ person, at }); this.seen.set(conv, list); this.named = this.named.filter((x) => !(x.to === person && x.conv === conv));
    this.active(person, at);
  }
  /** Others looking at the same conversation within the guard's time. */
  others(conv: string, person: string, at: number): string[] {
    return (this.seen.get(conv) ?? []).filter((x) => x.person !== person && (at - x.at) * 60 < IN.collision_seconds).map((x) => x.person);
  }
  /** Someone who may answer; an observer looking on never holds anyone back. */
  private answering(conv: string, person: string, at: number): boolean { return this.others(conv, person, at).some((p) => this.agent(p)?.role !== "observer"); }
  /** Customer messages nobody has answered yet. */
  unanswered(conv: string): InMessage[] { return this.of(conv).filter((m) => m.fromCustomer && !m.answeredBy); }
  /** An answer (public) or a note. A public answer is held until its writer confirms when someone else is on the conversation, when it
   *  is assigned to someone else, or when another person's answer arrived after `seenId` (the last message the writer saw). Each public
   *  answer answers only the customer messages nobody has answered yet: no two people ever answer the same message. A customer message
   *  that came after `seenId` was not read by the writer: it stays to be answered and its clock runs on. */
  write(conv: string, person: string, kind: InKind, text: string, at: number, confirm = false, seenId?: string, ref?: string, more: { files?: InFile[]; replyTo?: string; /** The way it goes out, when not the chat's own. */ way?: InChannel } = {}): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" }; const way = more.way || c.channel, short = way === "text" || way === "phone";
    const own = ref ? `answer|${ref}` : "", had = own ? this.refs.get(own) : undefined; if (had) return { ok: true, id: had.id, again: true };   // the same answer came before: once is enough
    if (!(IN.message_kinds as readonly string[]).includes(kind)) return { ok: false, why: "kind" };
    const files = more.files ?? [], q = more.replyTo ? this.byMsg.get(more.replyTo) : undefined;
    if (!text.trim() && !files.length) return { ok: false, why: "empty" };
    if (/\{\w+\}/.test(text)) return { ok: false, why: "placeholder" };
    if (c.state === "closed") return { ok: false, why: "closed" };
    if (files.length > IN_DESK.files_max) return { ok: false, why: "files" };
    if (kind === "public" && way !== c.channel && !this.ways(conv).includes(way)) return { ok: false, why: "way" };
    if (files.length && short) return { ok: false, why: "way_files" };
    if (more.replyTo && (!q || q.conv !== conv || q.removed)) return { ok: false, why: "reply" };
    if (kind === "public" && this.agent(person)?.role === "observer") return { ok: false, why: "observer" };
    if (kind === "public" && !confirm) {
      if (this.answering(conv, person, at)) return { ok: false, why: "someone_else", held: true };
      if (c.assignee && c.assignee !== person) return { ok: false, why: "assigned_to_other", held: true };
      if (seenId !== undefined && this.answeredSince(conv, seenId, person)) return { ok: false, why: "answered_meanwhile", held: true };
    }
    this.look(conv, person, at);
    const id = this.id("m"), open = kind === "public" ? this.unanswered(conv) : [], all = this.of(conv), upTo = seenId === undefined ? -1 : all.findIndex((m) => m.id === seenId);
    const read = upTo < 0 ? open : open.filter((m) => all.indexOf(m) <= upTo), answers = read.map((m) => m.id), newer = open.length - read.length;
    for (const m of read) m.answeredBy = id;
    const safe = this.hide(c, text);
    const m: InMessage = { id, conv, kind, author: person, fromCustomer: false, text: kind === "public" && short ? dkPlain(safe.text) : safe.text, at, channel: kind === "public" ? way : c.channel, answers, answeredBy: null, ...(files.length ? { files } : {}), ...(more.replyTo ? { replyTo: more.replyTo } : {}) };
    this.keep(m); if (own) this.refs.set(own, m);
    c.last = Math.max(c.last, at);
    if (kind === "public" && c.state === "new") this.move(c, "open", at, person);
    const told = kind === "note" ? dkNamed(safe.text, this.agents.filter((a) => !a.gone)).filter((a) => a !== person) : []; for (const to of told) this.named.push({ to, conv, msg: id, by: person, at });
    return { ok: true, id, answered: answers.length, ...(told.length ? { named: told } : {}), ...(newer ? { newer } : {}), ...(safe.found.length ? { masked: safe.found } : {}) };
  }
  /** Did this answer (by its own reference) already come in? */
  hasAnswer(ref: string): boolean { return this.refs.has(`answer|${ref}`); }
  /** The assistant's answer, only on a conversation no person has, was offered, is looking at or has answered; it then waits on the customer. */
  assist(conv: string, text: string, at: number, answering: boolean): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (!text.trim() || /\{\w+\}/.test(text)) return { ok: false, why: "placeholder" };
    if (c.state === "solved" || c.state === "closed") return { ok: false, why: "closed" };
    if (this.withPerson(conv, at)) return { ok: false, why: "person_has_it" };
    const id = this.id("m"), answers = answering ? this.unanswered(conv).map((m) => m.id) : [];
    for (const x of answers) this.byMsg.get(x)!.answeredBy = id;
    this.keep({ id, conv, kind: "public", author: IN_ASSISTANT, fromCustomer: false, text, at, channel: c.channel, answers, answeredBy: null });
    c.last = Math.max(c.last, at); if (answering) this.move(c, "pending", at, IN_ASSISTANT);
    return { ok: true, id, answered: answers.length };
  }
  /** Does a person have this conversation: assigned, offered, being looked at, or already answered by one? */
  withPerson(conv: string, at: number): boolean {
    const c = this.conv(conv); return !!c && (!!c.assignee || !!c.offered || this.answering(conv, "", at) || this.firstAnswer(conv) !== null);
  }
  /** The assistant could not settle it: the customer's last question counts as unanswered again and the conversation goes to routing. */
  toPeople(conv: string, at: number, urgent: boolean): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    const last = this.of(conv).filter((m) => m.fromCustomer).at(-1), by = last?.answeredBy ? this.byMsg.get(last.answeredBy) : undefined;
    if (last && by?.author === IN_ASSISTANT) { last.answeredBy = null; by.answers = by.answers.filter((x) => x !== last.id); }
    if (urgent) c.priority = "urgent";
    if (c.state !== "new") this.move(c, "open", at, IN_ASSISTANT);
    c.history.push({ at, what: "to_people", by: IN_ASSISTANT });
    return { ok: true };
  }
  /** One reminder while a conversation waits on a quiet customer: once for each wait, in open hours only. It answers nothing and moves nothing. */
  remind(conv: string, text: string, at: number): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (!text.trim() || /\{\w+\}/.test(text)) return { ok: false, why: "placeholder" };
    const since = c.log[c.log.length - 1]!.at;
    if (c.state !== "pending" || this.unanswered(conv).length || c.history.some((h) => h.what === "reminded" && h.at >= since)) return { ok: false, why: "not_waiting" };
    if (bizMinutes(this.cal(c.calendar), at, at + 1) === 0) return { ok: false, why: "closed_hours" };
    const id = this.id("m"); this.keep({ id, conv, kind: "public", author: IN_ASSISTANT, fromCustomer: false, text, at, channel: c.channel, answers: [], answeredBy: null });
    c.last = Math.max(c.last, at); c.history.push({ at, what: "reminded", by: IN_ASSISTANT });
    return { ok: true, id };
  }
  private answeredSince(conv: string, seenId: string, person: string): boolean {
    const all = this.of(conv), i = all.findIndex((m) => m.id === seenId);
    return all.some((m, j) => j > i && !m.fromCustomer && m.kind === "public" && m.author !== person);
  }
  /** A person asks for their words to go (CHAT 51): every text, subject and name of theirs in these conversations is emptied, on both sides; that a conversation took place stays as a number. */
  forget(convs: readonly string[]): number { let n = 0; for (const id of new Set(convs.map((x) => this.conv(x)?.joined ?? x))) { const c = this.conv(id); if (!c || !c.customer) continue; for (const m of this.of(id)) { m.text = ""; delete m.files; if (m.fromCustomer) m.author = ""; } if (c.state !== "solved" && c.state !== "closed") c.state = "closed"; for (const m of this.of(id)) if (m.fromCustomer && !m.answeredBy) m.answeredBy = m.id; for (const h of c.history) if (h.by === c.customer) h.by = ""; c.customer = ""; c.subject = ""; n++; } return n; }
  /** What the organisation's people see: every message, notes marked. */
  staffView(conv: string): InMessage[] { return [...this.of(conv)]; }
  /** Messages the team keeps at the top of a chat, a note included: seen by the team only, a few at most, by anyone who answers there. */
  pins = new Map<string, { msg: string; by: string; at: number }[]>();
  pin(conv: string, msg: string, by: string, at: number, most: number): InRes {
    const list = this.pins.get(conv) ?? []; if (!this.of(conv).some((m) => m.id === msg)) return { ok: false, why: "conversation" }; const a = this.agents.find((x) => x.id === by); if (!a || a.gone || a.role === "observer") return { ok: false, why: "role" };
    if (list.some((p) => p.msg === msg)) return { ok: true, again: true }; if (list.length >= most) return { ok: false, why: "pins" }; this.pins.set(conv, [...list, { msg, by, at }]); return { ok: true };
  }
  unpin(conv: string, msg: string): void { this.pins.set(conv, (this.pins.get(conv) ?? []).filter((p) => p.msg !== msg)); }
  /** What the customer sees on any channel or the portal: never a note. */
  customerView(conv: string): InMessage[] { return this.of(conv).filter((m) => m.kind === "public"); }
  /** The first public answer from the organisation, if any. */
  firstAnswer(conv: string): number | null { const m = this.of(conv).find((x) => x.kind === "public" && !x.fromCustomer && x.author !== IN_ASSISTANT && !x.removed); return m ? m.at : null; }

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
    c.own = null; if (c.state === state) return;
    c.state = state; c.log.push({ state, at }); c.history.push({ at, what: state, by });
    if (state === "solved") c.solvedAt = at;
    if (c.offered && !OPEN_STATES.includes(state)) this.give(c, c.assignee);   // an offer ends with the conversation
  }
  addState(by: string, name: string, base: CcState): InRes {
    const n = dkLabel(name), len = [...n].length;
    if (!this.lead(by)) return { ok: false, why: "role" };
    if (len < 1 || len > IN_DESK.label_chars) return { ok: false, why: "name" };
    if (!["open", "pending", "on_hold", "solved"].includes(base)) return { ok: false, why: "state" };
    if (this.states.some((x) => x.name.toLowerCase() === n.toLowerCase())) return { ok: false, why: "exists" };
    if (this.states.length >= CC.custom_statuses_max) return { ok: false, why: "limit" };
    const id = this.id("st"); this.states.push({ id, name: n, base }); return { ok: true, id };
  }
  /** The name goes; the chats stay in the state behind it. */
  dropState(by: string, id: string): InRes {
    if (!this.lead(by)) return { ok: false, why: "role" };
    const n = this.states.length; this.states = this.states.filter((x) => x.id !== id); if (this.states.length === n) return { ok: false, why: "state" };
    for (const c of this.convs) if (c.own === id) c.own = null; return { ok: true };
  }
  useState(conv: string, id: string, by: string, at: number): InRes {
    const x = this.states.find((s) => s.id === id); if (!x) return { ok: false, why: "state" };
    const r = this.setState(conv, x.base, by, at); if (r.ok) this.conv(conv)!.own = id; return r;
  }
  /** The business's opening days. A chat already open keeps the days it was promised with. */
  setHours(by: string, cal: Omit<BizCalendar, "id">): InRes {
    if (!this.lead(by)) return { ok: false, why: "role" };
    const bad = bizProblems(cal); if (bad) return { ok: false, why: bad };
    const id = this.id("hours"); this.calendars.unshift({ offset: cal.offset, days: [...cal.days], open: cal.open, close: cal.close, holidays: [...new Set(cal.holidays)].sort(), changes: [...(cal.changes ?? [])], id }); return { ok: true, id };
  }
  private used(customer: string): Set<InChannel> { const out = new Set<InChannel>(); if (customer) for (const c of this.convs) if (c.customer === customer) for (const m of this.of(c.id)) if (m.fromCustomer) out.add(m.channel); return out; }
  /** The ways an answer may go out: this chat's own, and those the customer has written on themself. A call is not a way to write. */
  ways(conv: string): InChannel[] { const c = this.conv(conv); if (!c) return []; const used = this.used(c.customer); return (SERVICE.channels as readonly InChannel[]).filter((ch) => ch === c.channel || (used.has(ch) && ch !== "phone")); }
  /** The business writes first: only to someone who wrote to it before, on a way they used themself, and never beside a chat that is still open. */
  start(by: string, channel: InChannel, customer: string, org: string, lang: string, text: string, at: number): InRes {
    const a = this.agent(by), used = this.used(customer), open = this.convs.find((c) => customer && c.customer === customer && c.state !== "solved" && c.state !== "closed");
    if (!a || a.gone || a.role === "observer") return { ok: false, why: "observer" };
    if (!used.size) return { ok: false, why: "unknown" };
    if (open) return { ok: false, why: "has_chat", conv: open.id };
    if (!used.has(channel) || channel === "phone") return { ok: false, why: "way" };
    if (!text.trim()) return { ok: false, why: "empty" };
    if (/\{\w+\}/.test(text)) return { ok: false, why: "placeholder" };
    const id = this.open(channel, customer, org, lang, "", at).id!, c = this.conv(id)!; c.history[0]!.by = by; this.assign(id, by, at);
    const r = this.write(id, by, "public", text, at, true); this.move(c, "pending", at, by); return { ...r, conv: id };
  }
  private step(conv: string, by: string, live = true): InRes | null {
    const c = this.conv(conv), a = this.agent(by);
    return !c ? { ok: false, why: "conversation" } : a && (a.role === "observer" || a.gone) ? { ok: false, why: "observer" } : live && (c.state === "solved" || c.state === "closed") ? { ok: false, why: "closed" } : null;
  }
  /** A person takes a chat, or gives it to a colleague by name. An offer to someone else ends with it. */
  giveTo(conv: string, person: string, by: string, at: number): InRes {
    const why = this.step(conv, by), a = this.agent(person); if (why) return why;
    if (!a || a.role === "observer" || a.gone) return { ok: false, why: "agent" };
    const c = this.conv(conv)!; if (c.assignee === person) return { ok: true };
    this.assign(conv, person, at); c.history.push({ at, what: "given", by }); this.active(by, at); return { ok: true };
  }
  setPriority(conv: string, priority: CcPriority, by: string, at: number): InRes {
    const why = this.step(conv, by); if (why) return why;
    if (!(CC.priorities as readonly string[]).includes(priority)) return { ok: false, why: "priority" };
    const c = this.conv(conv)!; if (c.priority !== priority) { c.priority = priority; c.history.push({ at, what: `priority_${priority}`, by }); }
    return { ok: true };
  }
  addLabel(conv: string, text: string, by: string): InRes {
    const why = this.step(conv, by, false); if (why) return why;
    const c = this.conv(conv)!, bad = dkLabelWhy(text, c.tags, IN_DESK), t = dkLabel(text); if (bad) return { ok: false, why: bad };
    if (!c.tags.some((x) => x.toLowerCase() === t.toLowerCase())) c.tags.push(t);
    return { ok: true };
  }
  dropLabel(conv: string, text: string, by: string): InRes { const why = this.step(conv, by, false); if (why) return why; const c = this.conv(conv)!; c.tags = c.tags.filter((t) => t !== text); return { ok: true }; }
  /** What the rule asks of a message: a customer's message after an answer counts as having answered it. */
  said(m: InMessage, person: string): DkMsg { const ms = this.of(m.conv); return { mine: m.author === person && person !== IN_ASSISTANT && !m.fromCustomer, words: true, at: m.at, removed: !!m.removed, answered: m.kind === "public" && ms.slice(ms.indexOf(m) + 1).some((x) => x.fromCustomer) }; }
  correct(conv: string, msg: string, person: string, text: string, at: number): InRes {
    const why = this.step(conv, person, false), m = this.byMsg.get(msg); if (why) return why;
    if (!m || m.conv !== conv) return { ok: false, why: "conversation" };
    const bad = dkFixWhy(this.said(m, person), text, at, IN_DESK) || (/\{\w+\}/.test(text) ? "placeholder" : ""); if (bad) return { ok: false, why: bad };
    const safe = this.hide(this.conv(conv)!, text); if (safe.text !== m.text) { m.text = safe.text; m.edited = at; }
    return { ok: true, id: msg, ...(safe.found.length ? { masked: safe.found } : {}) };
  }
  /** The words go for both sides; what it answered waits again, unless a later answer of a person stands. */
  takeBack(conv: string, msg: string, person: string, at: number): InRes {
    const why = this.step(conv, person, false), m = this.byMsg.get(msg); if (why) return why;
    if (!m || m.conv !== conv) return { ok: false, why: "conversation" };
    const bad = dkBackWhy(this.said(m, person), at, IN_DESK); if (bad) return { ok: false, why: bad };
    const ms = this.of(conv), next = ms.slice(ms.indexOf(m) + 1).find((x) => x.kind === "public" && !x.fromCustomer && x.author !== IN_ASSISTANT && !x.removed);
    m.text = ""; m.removed = at; delete m.edited; delete m.files;
    for (const i of m.answers) this.byMsg.get(i)!.answeredBy = next?.id ?? null;
    if (next) next.answers = [...m.answers, ...next.answers];
    const waits = m.answers.length > 0 && !next, c = this.conv(conv)!; m.answers = [];
    if (waits && (c.state === "pending" || c.state === "solved")) this.move(c, "open", at, person);
    return { ok: true, id: msg, ...(waits ? { waits: true } : {}) };
  }
  /** Two chats of one customer become one: the messages stand in the order they came, and the other chat closes and points here. */
  join(conv: string, other: string, by: string, at: number): InRes {
    const why = this.step(conv, by) ?? this.step(other, by, false); if (why) return why;
    const c = this.conv(conv)!, o = this.conv(other)!, bad = dkJoinWhy(c, o); if (bad) return { ok: false, why: bad };
    const theirs = this.byConv.get(other) ?? []; for (const m of theirs) m.conv = conv;
    this.byConv.set(conv, [...this.of(conv), ...theirs].sort((a, b) => a.at - b.at)); this.byConv.set(other, []);
    c.opened = c.log[0]!.at = Math.min(c.opened, o.opened); c.last = Math.max(c.last, o.last); c.waitingSince = Math.min(c.waitingSince, o.waitingSince);
    if (CC_RANK[o.priority] > CC_RANK[c.priority]) c.priority = o.priority;
    for (const t of o.tags) if (c.tags.length < IN_DESK.labels_max && !c.tags.some((x) => x.toLowerCase() === t.toLowerCase())) c.tags.push(t);
    if (c.state === "pending" && this.unanswered(conv).length) this.move(c, "open", at, by);
    const pins = [...(this.pins.get(conv) ?? []), ...(this.pins.get(other) ?? [])]; this.pins.delete(other); if (pins.length) this.pins.set(conv, pins.slice(0, 3));
    this.give(o, null); this.move(o, "closed", at, by); o.solvedAt = at; o.joined = conv; c.history.push({ at, what: "joined", by }); return { ok: true, id: conv };
  }
  /** A lead hides a sensitive part of a message for good, on both sides. What it was is kept nowhere, only that it happened and why. */
  hidePart(conv: string, msg: string, part: string, reason: string, by: string, at: number): InRes {
    const c = this.conv(conv), m = this.byMsg.get(msg); if (!c || !m || m.conv !== conv) return { ok: false, why: "conversation" };
    if (!this.lead(by)) return { ok: false, why: "role" };
    if (m.removed) return { ok: false, why: "gone" };
    const h = dkHide(m.text, part, reason, IN_DESK.hide_reasons); if (h.why) return { ok: false, why: h.why };
    m.text = h.text; m.hidden = at; c.history.push({ at, what: `hidden_${reason}`, by }); return { ok: true, id: msg };
  }
  // ---- lists of one's own ---------------------------------------------------------------------------------------------------------
  lists: InList[] = [];
  /** A search kept under a name, only because its owner asks for it; the same name again replaces it. */
  addList(person: string, name: string, ask: Partial<InList["ask"]>): InRes {
    const n = dkLabel(name), len = [...n].length, a = this.agent(person), mine = this.listsFor(person), kept = { words: ask.words ?? "", channel: ask.channel ?? "", state: ask.state ?? "" };
    if (!a || a.gone) return { ok: false, why: "agent" };
    if (len < 1 || len > IN_DESK.list_chars) return { ok: false, why: "name" };
    if (!kept.words.trim() && !kept.channel && !kept.state) return { ok: false, why: "empty" };
    const had = mine.find((x) => x.name.toLowerCase() === n.toLowerCase()); if (had) { had.name = n; had.ask = kept; return { ok: true, id: had.id }; }
    if (mine.length >= IN_DESK.lists_max) return { ok: false, why: "full" };
    const id = this.id("ls"); this.lists.push({ id, owner: person, name: n, ask: kept }); return { ok: true, id };
  }
  dropList(person: string, id: string): InRes { const n = this.lists.length; this.lists = this.lists.filter((x) => !(x.id === id && x.owner === person)); return this.lists.length < n ? { ok: true } : { ok: false, why: "list" }; }
  listsFor(person: string): InList[] { return this.lists.filter((x) => x.owner === person); }
  tag(conv: string, tags: string[]): InRes { const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" }; for (const t of tags) if (!c.tags.includes(t)) c.tags.push(t); return { ok: true }; }

  // ---- saved replies ------------------------------------------------------------------------------------------------------------
  addSaved(title: string, text: string, o: { owner?: string | null; state?: CcState | null; tags?: string[]; variants?: Record<string, string> } = {}): InRes {
    if (!title.trim() || !text.trim()) return { ok: false, why: "empty" };
    if (o.state === "new") return { ok: false, why: "state" };
    const id = this.id("sr");
    this.saved.push({ id, title, text, variants: { ...(o.variants ?? {}) }, owner: o.owner ?? null, state: o.state ?? null, tags: [...(o.tags ?? [])], uses: 0 });
    return { ok: true, id };
  }
  /** The saved reply this person may change: their own, or one of the whole team when they are a lead. */
  private replyOf(by: string, id: string): SavedReply | InRes { const s = this.saved.find((x) => x.id === id); return !s || (s.owner !== null && s.owner !== by) ? { ok: false, why: "saved_reply" } : s.owner === null && !this.lead(by) ? { ok: false, why: "role" } : s; }
  maySave(by: string, id: string): boolean { return !("ok" in this.replyOf(by, id)); }
  setSaved(by: string, id: string, title: string, text: string, variants?: Record<string, string>): InRes {
    const s = this.replyOf(by, id); if ("ok" in s) return s;
    if (!title.trim() || !text.trim()) return { ok: false, why: "empty" };
    s.title = title; s.text = text; if (variants) s.variants = { ...variants }; return { ok: true, id };
  }
  dropSaved(by: string, id: string): InRes { const s = this.replyOf(by, id); if ("ok" in s) return s; this.saved = this.saved.filter((x) => x !== s); return { ok: true }; }
  namedFor(person: string): { conv: string; msg: string; by: string; at: number }[] { return this.named.filter((x) => x.to === person); }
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
  useSaved(conv: string, id: string, person: string, vars: Record<string, string>, at: number, confirm = false, seenId?: string): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    const s = this.savedFor(person).find((x) => x.id === id); if (!s) return { ok: false, why: "saved_reply" };
    const f = this.fill(id, vars, c.lang); if (!f.ok) return { ok: false, why: f.why! };
    const r = this.write(conv, person, "public", f.text!, at, confirm, seenId); if (!r.ok) return r;
    s.uses += 1; this.tag(conv, s.tags);
    if (s.state && !r.newer) this.move(c, s.state, at, person);   // never waiting or solved while a newer question is unread
    return r;
  }

  // ---- people, statuses and capacity --------------------------------------------------------------------------------------------
  agent(id: string | null): CcAgent | undefined { return id ? this.agentOf.get(id) : undefined; }
  addAgent(a: { id: string; name: string; role?: CcRole; groups?: string[]; skills?: string[]; langs?: string[]; capacity?: Partial<Record<InChannel, number>> }): CcAgent {
    const x: CcAgent = { id: a.id, name: a.name, role: a.role ?? "agent", groups: [...(a.groups ?? [])], skills: [...(a.skills ?? [])], langs: [...(a.langs ?? [])], status: "offline", custom: null,
      capacity: { ...CC.capacity, ...(a.capacity ?? {}) } as Record<InChannel, number>, lastAssigned: {}, lastActive: 0 };
    this.agents.push(x); this.agentOf.set(x.id, x); return x;
  }
  addCustomStatus(by: string, name: string): InRes {
    if (!this.lead(by)) return { ok: false, why: "role" };
    if (!name.trim()) return { ok: false, why: "empty" };
    if (this.customStatuses.length >= CC.custom_statuses_max) return { ok: false, why: "limit" };
    if (!this.customStatuses.includes(name)) this.customStatuses.push(name);
    return { ok: true };
  }
  /** Someone leaves the organisation: everything they carried, on every channel, goes back in line, and nothing is routed to them again. */
  leave(agent: string, by: string, at: number): InRes & { returned?: number } {
    const a = this.agent(agent); if (!a || a.gone) return { ok: false, why: "agent" };
    if (!this.lead(by) || agent === by) return { ok: false, why: "role" };
    a.status = "offline"; a.custom = null; a.gone = true; this.lists = this.lists.filter((x) => x.owner !== agent); this.named = this.named.filter((x) => x.to !== agent); this.saved = this.saved.filter((x) => x.owner !== agent); let n = 0;
    for (const c of [...(this.held.get(agent) ?? [])]) {
      const open = c.state !== "solved" && c.state !== "closed", mine = c.offered?.to === agent; if (!mine && c.assignee !== agent) continue;
      this.give(c, null); if (open) { if (!mine) c.waitingSince = this.unanswered(c.id)[0]?.at ?? at; n++; } c.history.push({ at, what: "returned", by });
    }
    return { ok: true, returned: n };
  }
  private lead(by: string): boolean { const a = this.agent(by); return !!a && (a.role === "lead" || a.role === "admin"); }
  private active(person: string, at: number): void { const a = this.agent(person); if (a) a.lastActive = Math.max(a.lastActive, at); }
  /** One status across every channel. A custom status counts as away. Going away or offline gives offered and live conversations back. */
  setStatus(agent: string, status: CcStatus, at: number, custom: string | null = null): InRes {
    const a = this.agent(agent); if (!a || a.gone) return { ok: false, why: "agent" };
    if (custom !== null && (status !== "away" || !this.customStatuses.includes(custom))) return { ok: false, why: "custom" };
    a.status = status; a.custom = custom; a.ending = false; if (status === "online") a.lastActive = at;
    if (status !== "online") this.giveBack(a, at);
    return { ok: true };
  }
  private giveBack(a: CcAgent, at: number): void {
    for (const c of [...(this.held.get(a.id) ?? [])]) {
      if (c.offered?.to === a.id) { this.give(c, null); c.history.push({ at, what: "returned", by: a.id }); }
      if (c.assignee === a.id && OPEN_STATES.includes(c.state) && isLive(c.channel)) { this.give(c, null); c.waitingSince = this.unanswered(c.id)[0]?.at ?? at; c.history.push({ at, what: "returned", by: a.id }); }
    }
  }
  /** Open conversations a person carries on a channel: offered ones and assigned ones that are not waiting; a live one quiet for
   *  inactive_minutes no longer counts, except a phone call, which lasts until it is ended. */
  load(agent: string, ch: InChannel, now: number): number {
    const quiet = isLive(ch) && ch !== "phone"; let n = 0;
    for (const c of this.held.get(agent) ?? []) if (c.channel === ch && (c.offered?.to === agent || (c.assignee === agent && (c.state === "new" || c.state === "open") && !(quiet && now - c.last >= CC.inactive_minutes)))) n++;
    return n;
  }
  spare(agent: string, ch: InChannel, now: number): number { const a = this.agent(agent); return a ? a.capacity[ch] - this.load(agent, ch, now) : 0; }

  // ---- queues and routing -------------------------------------------------------------------------------------------------------
  addQueue(by: string, q: { id: string; name: string; channels?: InChannel[]; langs?: string[]; tags?: string[]; priorities?: CcPriority[]; primary: string[]; fallback?: string[]; skills?: string[]; optional?: string[]; mode?: CcMode }): InRes {
    if (!this.lead(by)) return { ok: false, why: "role" };
    if (!q.primary.length) return { ok: false, why: "group" };
    if (this.queues.some((x) => x.id === q.id)) return { ok: false, why: "exists" };
    this.queues.push({ id: q.id, name: q.name, channels: [...(q.channels ?? [])], langs: [...(q.langs ?? [])], tags: [...(q.tags ?? [])], priorities: [...(q.priorities ?? [])], primary: [...q.primary],
      fallback: [...(q.fallback ?? [])], skills: [...(q.skills ?? [])], optional: [...(q.optional ?? [])], mode: q.mode ?? "spare_capacity", last: "" });
    return { ok: true, id: q.id };
  }
  /** The first queue whose conditions a conversation meets; none means the standard queue (its group, or everyone). */
  queueOf(c: Conversation): CcQueue | null {
    return this.queues.find((q) => (!q.channels.length || q.channels.includes(c.channel)) && (!q.langs.length || q.langs.some((l) => l === c.lang || l === inBase(c.lang)))
      && (!q.tags.length || q.tags.some((t) => c.tags.includes(t))) && (!q.priorities.length || q.priorities.includes(c.priority))) ?? null;
  }
  /** Conversations waiting for someone, in the register's order: soonest reply due, then priority, then oldest wait. */
  waiting(now: number): Conversation[] {
    const due = (c: Conversation): number => { const t = this.reply(c, now); return t?.due ?? Number.MAX_SAFE_INTEGER; };
    const list = this.convs.filter((c) => !c.assignee && !c.offered && (c.state === "new" || c.state === "open")), by = new Map(list.map((c) => [c, due(c)]));
    return list.sort((x, y) => by.get(x)! - by.get(y)! || CC_RANK[y.priority] - CC_RANK[x.priority] || x.waitingSince - y.waitingSince || x.seq - y.seq);
  }
  /** Where a waiting customer stands in line, and about how long; null once somebody has the chat. Only chats that wait for the same people count,
   *  and the place never goes back. */
  place(conv: string, now: number): { place: number; minutes: number | null } | null {
    const had = (id: string): boolean => { const m = this.of(id).filter((x) => x.kind === "public" && !x.removed).at(-1); return !!m && !m.fromCustomer && m.author !== IN_ASSISTANT; };   // the last word is from the team: nobody waits in line then
    const l = this.waiting(now).filter((x) => !had(x.id)), c = l.find((x) => x.id === conv); if (!c) return null; const who = (x: Conversation): string => JSON.stringify(this.groupsFor(x, this.queueFor(x))), mine = who(c);
    const done = this.convs.filter((x) => x.channel === c.channel).flatMap((x) => { const f = this.firstAnswer(x.id); return f === null ? [] : [[f, bizMinutes(this.cal(x.calendar), x.opened, f)] as const]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const r = cvLine(l.filter((x) => who(x) === mine).indexOf(c), done.map((x) => x[1]), bizMinutes(this.cal(c.calendar), c.waitingSince, now), c.place?.[0] === c.waitingSince ? c.place[1] : null);
    c.place = [c.waitingSince, r.place]; return r;
  }
  // ---- working hours, several people at once, proposed labels and the big screen (contact_centre.work; core/inbox.py is the reference)
  /** hours: a calendar, or null for none. */
  workHours(by: string, agent: string, hours: Omit<BizCalendar, "id" | "holidays"> & { holidays?: string[] } | null): InRes {
    const a = this.agent(agent); if (!this.lead(by)) return { ok: false, why: "role" }; if (!a || a.gone) return { ok: false, why: "agent" };
    const cal: BizCalendar | null = hours ? { id: "work", ...hours, holidays: hours.holidays ?? [], changes: hours.changes ?? [] } : null; if (cal && bizProblems(cal)) return { ok: false, why: "hours" };
    a.hours = cal; a.on = null; return { ok: true };
  }
  /** The shifts of LynkHR, when the business has it; they stand before the hours. */
  workShifts(agent: string, shifts: [number, number][] | null): InRes {
    const a = this.agent(agent); if (!a || a.gone) return { ok: false, why: "agent" }; if (shifts && (shifts.length > CC.work.shifts_max || shifts.some(([x, y]) => x >= y))) return { ok: false, why: "hours" };
    a.shifts = shifts ? shifts.map(([x, y]): [number, number] => [x, y]).sort((x, y) => x[0] - y[0] || x[1] - y[1]) : null; return { ok: true };
  }
  /** At work now by their hours; null when nobody set any. */
  works(a: CcAgent, now: number): boolean | null { return a.shifts ? a.shifts.some(([x, y]) => x <= now && now < y) : a.hours ? bizMinutes(a.hours, now, now + 1) > 0 : null; }
  /** LynkChat is open on this person's device, or not any more. */
  here(agent: string, yes: boolean, now: number): InRes & { online?: boolean } {
    const a = this.agent(agent); if (!a || a.gone) return { ok: false, why: "agent" }; a.here = yes; const late = !!(yes && a.waitOn && this.works(a, now)); if (late) { a.waitOn = false; this.setStatus(agent, "online", now); } return { ok: true, online: late };
  }
  private hoursTick(now: number): void {
    for (const a of this.agents) {
      const w = a.gone ? null : this.works(a, now); if (w === null) { a.on = null; a.ending = false; continue; }
      if (typeof a.on === "boolean" && w !== a.on) { a.waitOn = false; if (w) { a.ending = false; if (a.status === "offline") { if (a.here) this.setStatus(a.id, "online", now); else a.waitOn = true; } } else if (a.status !== "offline") a.ending = true; }
      a.on = w; if (!a.ending) continue;
      const mine = [...(this.held.get(a.id) ?? [])]; for (const c of mine) if (c.offered?.to === a.id) { this.give(c, null); c.history.push({ at: now, what: "returned", by: a.id }); }   // an offer nobody took yet goes to a colleague
      if (!mine.some((c) => c.assignee === a.id && isLive(c.channel) && OPEN_STATES.includes(c.state))) this.setStatus(a.id, "offline", now);
    }
  }
  /** A lead sets several people at once; each is told who did it. What could not be done is said. */
  statusMany(by: string, agents: readonly string[], status: CcStatus, at: number, custom: string | null = null): InRes & { done?: string[]; left?: [string, string][] } {
    if (!this.lead(by)) return { ok: false, why: "role" }; if (!(CC.statuses as readonly string[]).includes(status)) return { ok: false, why: "status" }; const done: string[] = [], left: [string, string][] = [];
    for (const i of new Set(agents)) { const r: InRes = this.agent(i)?.role === "observer" ? { ok: false, why: "agent" } : this.setStatus(i, status, at, custom); if (!r.ok) { left.push([i, r.why!]); continue; } done.push(i); if (i !== by) this.agent(i)!.told = { by, status, custom, at }; }
    return { ok: done.length > 0, done, left, ...(done.length ? {} : { why: left[0]?.[1] ?? "empty" }) };
  }
  toldRead(agent: string): InRes { const a = this.agent(agent); if (a) a.told = null; return { ok: !!a }; }
  /** The business's own words for a label; none takes it off the list. */
  setLabelWords(by: string, label: string, words: readonly string[]): InRes {
    const W = CC.work, t = dkLabel(label), ws = [...new Set(words.map((x) => x.split(/\s+/).filter(Boolean).join(" ")).filter(Boolean))]; if (!this.lead(by)) return { ok: false, why: "role" }; if (dkLabelWhy(label, [], IN_DESK)) return { ok: false, why: "label" };
    if (ws.length > W.words_max || ws.some((w) => [...w].length > W.word_chars)) return { ok: false, why: "words" }; const rest = this.labelWords.filter((x) => x.label.toLowerCase() !== t.toLowerCase()); if (ws.length && rest.length >= W.sets_max) return { ok: false, why: "limit" };
    this.labelWords = [...rest, ...(ws.length ? [{ label: t, words: ws }] : [])]; return { ok: true };
  }
  /** Labels whose words the customer wrote lately; a person adds them. */
  proposed(conv: string): string[] {
    const c = this.conv(conv), W = CC.work; if (!c || !this.labelWords.length) return []; const has = new Set([...c.tags, ...(c.noLabels ?? [])].map((x) => x.toLowerCase()));
    const said = this.of(conv).filter((m) => m.fromCustomer && !m.removed).slice(-W.look_back).map((m) => caTokens(m.text, c.lang)), fits = (w: string): boolean => { const p = [...caTokens(w, c.lang)]; return p.length > 0 && said.some((t) => p.every((x) => t.has(x))); };
    return this.labelWords.filter((x) => !has.has(x.label.toLowerCase()) && x.words.some(fits)).map((x) => x.label).slice(0, W.proposed_max);
  }
  notLabel(conv: string, label: string, by: string): InRes { const why = this.step(conv, by, false); if (why) return why; const c = this.conv(conv)!; c.noLabels = [...(c.noLabels ?? []), dkLabel(label)]; return { ok: true }; }
  /** The big screen for the whole team: numbers only, nobody by name. */
  big(now: number): { waiting: number; longest: number; atRisk: number; missed: number; open: number; online: number; away: number; queues: { id: string; name: string; waiting: number; longest: number; state: "missed" | "at_risk" | "ok" }[] } {
    const b = this.board(now), qs = b.queues, sum = (k: "waiting" | "atRisk" | "missed"): number => qs.reduce((s, q) => s + q[k], 0), st = (x: CcStatus): number => b.agents.filter((a) => a.status === x).length;
    return { waiting: sum("waiting"), longest: Math.max(0, ...qs.map((q) => q.longest)), atRisk: sum("atRisk"), missed: sum("missed"), open: b.open, online: st("online"), away: st("away"), queues: qs.map((q) => ({ id: q.id, name: q.name, waiting: q.waiting, longest: q.longest, state: q.missed ? "missed" : q.atRisk ? "at_risk" : "ok" })) };
  }
  private speaks(a: CcAgent, lang: string): boolean { return !a.langs.length || a.langs.some((l) => l === lang || inBase(l) === inBase(lang)); }
  /** Could this person ever take it: their role, language and the skills it needs, whatever they are doing now. */
  private could(a: CcAgent, c: Conversation, q: CcQueue | null): boolean { return a.role !== "observer" && !a.gone && this.speaks(a, c.lang) && (q?.skills ?? []).every((s) => a.skills.includes(s)); }
  private eligible(a: CcAgent, c: Conversation, q: CcQueue | null, now: number): boolean {
    if (a.status !== "online" || a.ending || c.declined.includes(a.id) || !this.could(a, c, q)) return false;
    const need = [...(q?.skills ?? []), ...(q && now - c.waitingSince < CC.skills_timeout_minutes ? q.optional : [])];
    if (!need.every((s) => a.skills.includes(s))) return false;
    return this.spare(a.id, c.channel, now) > 0;
  }
  /** The groups that may take it, first choice first; null is everyone. A hand-over by a person wins over every queue. */
  private groupsFor(c: Conversation, q: CcQueue | null): string[][] | null { return c.handed ? [[c.handed]] : q ? [q.primary, q.fallback] : c.group ? [[c.group]] : null; }
  private pool(c: Conversation, q: CcQueue | null, now: number): CcAgent[] {
    const gs = this.groupsFor(c, q); if (!gs) return this.agents.filter((a) => this.eligible(a, c, null, now));
    for (const g of gs) { const p = this.agents.filter((a) => a.groups.some((x) => g.includes(x)) && this.eligible(a, c, q, now)); if (p.length) return p; }
    return [];
  }
  private queueFor(c: Conversation): CcQueue | null { return c.handed ? null : this.queueOf(c); }
  /** Waiting conversations nobody in the team could ever take, and why: a lead has to add someone or hand them over. */
  nobody(now: number): { conv: string; why: "group" | "language" | "skill" }[] {
    return this.waiting(now).flatMap((c) => {
      const q = this.queueFor(c), gs = this.groupsFor(c, q), team = this.agents.filter((a) => !a.gone && a.role !== "observer" && (!gs || gs.some((g) => a.groups.some((x) => g.includes(x)))));
      return team.some((a) => this.could(a, c, q)) ? [] : [{ conv: c.id, why: !team.length ? "group" as const : !team.some((a) => this.speaks(a, c.lang)) ? "language" as const : "skill" as const }];
    });
  }
  /** Offers that were not accepted in time pass on, then every waiting conversation is routed: live ones are offered, others assigned. */
  route(now: number): number {
    for (const c of this.convs) if (c.offered && now - c.offered.at >= CC.offer_minutes) { c.declined.push(c.offered.to); c.history.push({ at: now, what: "not_accepted", by: c.offered.to }); this.give(c, null); }
    let n = 0;
    for (const c of this.waiting(now)) {
      const q = this.queueFor(c); let pool = this.pool(c, q, now);
      if (!pool.length && c.declined.length) {   // everyone here who could take it let it go once: the round starts again, so no customer is forgotten
        const gs = this.groupsFor(c, q);
        if (!this.agents.some((a) => a.status === "online" && !c.declined.includes(a.id) && this.could(a, c, q) && (!gs || gs.some((g) => a.groups.some((x) => g.includes(x)))))) { c.declined = []; pool = this.pool(c, q, now); }
      }
      if (!pool.length) continue;
      let pick: CcAgent;
      if (q?.mode === "round_robin") { const s = [...pool].sort((x, y) => (x.id < y.id ? -1 : 1)); pick = s.find((a) => a.id > q.last) ?? s[0]!; q.last = pick.id; }   // the next one after the last, whoever comes and goes
      else pick = [...pool].sort((x, y) => this.spare(y.id, c.channel, now) - this.spare(x.id, c.channel, now)
        || (x.lastAssigned[c.channel] ?? -1) - (y.lastAssigned[c.channel] ?? -1) || (x.id < y.id ? -1 : 1))[0]!;
      pick.lastAssigned[c.channel] = now;
      if (isLive(c.channel)) { this.give(c, null, { to: pick.id, at: now }); c.history.push({ at: now, what: "offered", by: pick.id }); }
      else { this.give(c, pick.id); c.history.push({ at: now, what: "assigned", by: "routing" }); }
      n++;
    }
    return n;
  }
  accept(conv: string, agent: string, now: number): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (c.offered?.to !== agent) return { ok: false, why: "not_offered" };
    if (now - c.offered.at >= CC.offer_minutes) return { ok: false, why: "too_late" };
    this.give(c, agent); c.history.push({ at: now, what: "accepted", by: agent }); this.active(agent, now);
    return { ok: true };
  }
  decline(conv: string, agent: string, now: number): InRes {
    const c = this.conv(conv); if (!c || c.offered?.to !== agent) return { ok: false, why: "not_offered" };
    c.declined.push(agent); this.give(c, null); c.history.push({ at: now, what: "declined", by: agent }); this.active(agent, now);
    return { ok: true };
  }
  /** Hands a conversation to another group, with a note for them; it goes back to routing. */
  transfer(conv: string, group: string, by: string, note: string, at: number): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (!this.agent(by)) return { ok: false, why: "agent" };
    if (!note.trim()) return { ok: false, why: "note" };
    if (!this.agents.some((a) => !a.gone && a.groups.includes(group))) return { ok: false, why: "group" };
    const w = this.write(conv, by, "note", note, at); if (!w.ok) return w;
    c.group = group; c.handed = group; this.give(c, null); c.declined = this.agents.some((a) => a.id !== by && !a.gone && a.groups.includes(group)) ? [by] : []; c.waitingSince = at; c.history.push({ at, what: "transferred", by });
    return { ok: true };
  }
  /** A lead who is here, speaks the language and has room takes the chat over. */
  toLead(conv: string, by: string, note: string, at: number): InRes & { to?: string } {
    const c = this.conv(conv), me = this.agent(by); if (!c || c.state === "solved" || c.state === "closed") return { ok: false, why: "conversation" };
    if (!me || me.role === "observer") return { ok: false, why: "role" };
    if (!note.trim()) return { ok: false, why: "note" };
    const room = (a: CcAgent): number => this.spare(a.id, c.channel, at), free = this.agents.filter((a) => a.role === "lead" && a.id !== by && a.id !== c.assignee && a.status === "online" && !a.gone && this.speaks(a, c.lang) && room(a) > 0);
    const lead = free.sort((x, y) => room(y) - room(x) || (x.id < y.id ? -1 : 1))[0]; if (!lead) return { ok: false, why: "lead" };
    const w = this.write(conv, by, "note", note, at); if (!w.ok) return w;
    this.give(c, lead.id); c.history.push({ at, what: "to_lead", by }); return { ok: true, to: lead.id };
  }
  /** People who stayed idle for idle_minutes go away; then routing runs. */
  tick(now: number): { away: number; routed: number } {
    let away = 0; this.hoursTick(now);
    for (const a of this.agents) if (a.status === "online" && now - a.lastActive >= CC.idle_minutes && ![...(this.held.get(a.id) ?? [])].some((c) => c.channel === "phone" && c.assignee === a.id && OPEN_STATES.includes(c.state)))   // on a call is never idle
      { const e = a.ending ?? false; this.setStatus(a.id, "away", now); a.ending = e; away++; }   // idle or not, the end of the hours still counts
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
    if (c.joined) return [];                                   // its clocks run on in the chat it went into
    const ms = this.of(c.id).filter((m) => m.kind === "public" && m.author !== IN_ASSISTANT && !m.removed);
    const answers = ms.filter((m) => !m.fromCustomer);
    const first = answers[0];
    const solvedEnd = c.state === "solved" || c.state === "closed" ? c.solvedAt : null;
    if (metric === "first_reply" && !first && solvedEnd !== null) return [];   // settled without a person: no person's first reply was due
    if (metric === "first_reply") return [{ start: c.opened, end: first ? first.at : null }];
    if (metric === "resolution") return [{ start: c.opened, end: solvedEnd }];
    const out: { start: number; end: number | null }[] = [];
    if (!first) return out;
    if (metric === "next_reply") {
      const pos = new Map(ms.map((m, i) => [m.id, i]));
      // a customer message already there that this answer (or an earlier one) did not answer: its writer had not read it
      const late = (a: InMessage): InMessage | undefined => ms.find((x) => x.fromCustomer && pos.get(x.id)! < pos.get(a.id)! && (!x.answeredBy || (pos.get(x.answeredBy) ?? -1) > pos.get(a.id)!));
      let open: number | null = late(first)?.at ?? null;
      for (const m of ms) {
        if (pos.get(m.id)! <= pos.get(first.id)!) continue;
        if (m.fromCustomer && open === null) open = m.at;
        else if (!m.fromCustomer && open !== null) { out.push({ start: open, end: m.at }); const left = late(m); open = left ? left.at : null; }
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
    for (const c of this.convs) if (!c.assignee && (c.state === "new" || c.state === "open")) { const k = this.queueFor(c)?.id ?? "standard"; (byQ.get(k) ?? byQ.set(k, []).get(k)!).push(c); }
    const names = [...this.queues.map((q) => [q.id, q.name] as const), ["standard", ""] as const];
    const queues = names.filter(([id]) => id !== "standard" || byQ.has("standard")).map(([id, name]) => {
      const cs = byQ.get(id) ?? [], wait = cs.filter((c) => !c.offered), rs = cs.map((c) => this.reply(c, now)).filter((t): t is CcTarget => !!t);
      return { id, name, waiting: wait.length, offered: cs.length - wait.length, longest: wait.length ? now - wait.reduce((m, c) => Math.min(m, c.waitingSince), now) : 0, atRisk: rs.filter((t) => t.state === "at_risk").length, missed: rs.filter((t) => t.state === "missed").length };
    });
    const ch = SERVICE.channels as readonly InChannel[];
    const agents = this.agents.filter((a) => a.role !== "observer" && !a.gone).map((a) => ({ id: a.id, name: a.name, status: a.status, custom: a.custom, load: ch.reduce((s, x) => s + this.load(a.id, x, now), 0), capacity: ch.reduce((s, x) => s + a.capacity[x], 0) }));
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
