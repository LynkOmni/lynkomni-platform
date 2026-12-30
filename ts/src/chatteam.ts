/** The team's side of LynkChat (CHAT, locked 25 December 2026; improvements 21 to 23, 36, 37, 39, 41, 43, 46, 47, 56, 58 and 73; rules in
 *  catalog/chat-world.v1.json team). A side thread lives beside the customer's chat, never in it: each supplier sees only its own words.
 *  A call that breaks goes on where it stopped; nothing is recorded without a yes from everyone on it. Chat paths are built without code,
 *  tried on sample customers and switched on by someone else. The assistant's changed answers are practised one by one: a wrong one
 *  stays out, the others go on. Every chat reaches its own branch. Each day the owner sees whom nobody answered. The call and speech
 *  partners are doors on a test version. Times are whole minutes since 1970 (UTC). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { CwPlan, CwRes } from "./chatreach.js";
import { bizAdd } from "./bizcal.js";
import type { BizCalendar } from "./bizcal.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { caDecide } from "./chatassist.js";
import type { CaArticles, CaCard, CaPack, CaTest } from "./chatassist.js";

const TE = CHAT_WORLD.team;

// ---- 36. side threads ---------------------------------------------------------------------------------------------------------------
/** email: a supplier with no account; id is their address, and they answer by email. */
export type SideKind = "team" | "supplier" | "email";
export interface SideThread { id: string; conv: string; with: { kind: SideKind; id: string }; lines: { id: string; by: string; text: string; file: string | null; at: number }[]; open: boolean }
export class SideThreads {
  all = new Map<string, SideThread>(); private n = 0; private byConv = new Map<string, SideThread[]>();
  constructor(public plan: CwPlan) {}
  /** Nothing of the customer's chat goes along by itself: the staff member writes what the other side needs to know. */
  open(conv: string, to: SideThread["with"]): CwRes {
    const p = CHAT_WORLD.plans[this.plan]; if (!p.side_threads || (to.kind !== "team" && !p.suppliers)) return { ok: false, why: "plan" };
    const id = `sd-${++this.n}`, t: SideThread = { id, conv, with: { ...to }, lines: [], open: true }; this.all.set(id, t); (this.byConv.get(conv) ?? this.byConv.set(conv, []).get(conv)!).push(t); return { ok: true, id };
  }
  /** as says who speaks: one of the business's own people, or the other side of this very thread. */
  write(id: string, as: "staff" | { kind: SideKind; id: string }, by: string, text: string, at: number, file: string | null = null): CwRes {
    const t = this.all.get(id); if (!t || !t.open || (as !== "staff" && (as.kind !== t.with.kind || as.id !== t.with.id))) return { ok: false, why: "missing" }; if (!text.trim() && !file) return { ok: false, why: "empty" };
    const m = `${id}.${t.lines.length + 1}`; t.lines.push({ id: m, by, text, file, at }); return { ok: true, id: m };
  }
  forStaff(conv: string): readonly SideThread[] { return this.byConv.get(conv) ?? []; }
  /** Everything a supplier can ever reach: its own threads, without the customer's chat number, and nobody else's. */
  forSupplier(id: string): { id: string; lines: SideThread["lines"] }[] { return [...this.all.values()].filter((t) => t.with.kind === "supplier" && t.with.id === id).map((t) => ({ id: t.id, lines: t.lines.map((l) => ({ ...l })) })); }
  /** The one gate for search, summaries, copies and outside tools: who asks decides what exists. A customer finds nothing, because side threads are not in their chat. */
  search(words: string, who: "customer" | "staff" | { supplier: string }): string[] { const w = words.trim().toLowerCase(); if (!w || who === "customer") return []; return [...this.all.values()].filter((t) => who === "staff" || (t.with.kind === "supplier" && t.with.id === who.supplier)).flatMap((t) => t.lines.filter((l) => l.text.toLowerCase().includes(w) || (l.file ?? "").toLowerCase().includes(w)).map((l) => l.id)); }
}

// ---- 21 to 23 and 37. calls -----------------------------------------------------------------------------------------------------------
export interface ChatCall { id: string; conv: string; people: Map<string, { device: string; lang: string; here: boolean }>; parts: { from: number; to: number | null }[]; pictures: Map<string, { by: string; n: number; line: string }[]>; yes: Set<string>; recording: { from: number; to: number | null }[]; brokeAt: number | null; ended: number | null }
export class CallDesk {
  calls = new Map<string, ChatCall>(); voicemails: { id: string; conv: string; seconds: number; written: string | null; at: number }[] = []; backs: { conv: string; at: number; done: boolean }[] = []; private n = 0;
  constructor(public plan: CwPlan) {}
  call(conv: string, kind: "call" | "video", people: readonly { id: string; device: string; lang: string }[], at: number): CwRes { if (!(CHAT_WORLD.plans[this.plan].calls as readonly string[]).includes(kind)) return { ok: false, why: "plan" }; if (people.length < 2) return { ok: false, why: "people" }; const id = `cl-${++this.n}`; this.calls.set(id, { id, conv, people: new Map(people.map((p) => [p.id, { device: p.device, lang: p.lang, here: true }])), parts: [{ from: at, to: null }], pictures: new Map(), yes: new Set(), recording: [], brokeAt: null, ended: null }); return { ok: true, id }; }
  private live(id: string): ChatCall | null { const c = this.calls.get(id); return c && c.ended === null ? c : null; }
  /** Someone drops off: the call waits, recording stops at once, and the pictures and drawings stay. */
  broke(id: string, who: string, at: number): void { const c = this.live(id), p = c?.people.get(who); if (!c || !p) return; p.here = false; if (c.brokeAt === null) { c.brokeAt = at; c.parts.at(-1)!.to = at; } this.stopRecording(c, at); }
  /** Back on any device and in any language: the same call goes on. After a long break it is a new call. */
  back(id: string, who: string, at: number, device?: string, lang?: string): CwRes { const c = this.live(id), p = c?.people.get(who); if (!c || !p) return { ok: false, why: "missing" }; if (c.brokeAt !== null && at - c.brokeAt > TE.call_break_minutes) { c.ended = c.brokeAt; return { ok: false, why: "too_long" }; } p.here = true; if (device) p.device = device; if (lang) p.lang = lang; if (c.brokeAt !== null && [...c.people.values()].every((x) => x.here)) { c.brokeAt = null; c.parts.push({ from: at, to: null }); } return { ok: true }; }
  /** Drawings belong to a picture and are numbered on it, so they never land on another one, and one sent twice counts once. */
  draw(id: string, picture: string, by: string, n: number, line: string): CwRes { const c = this.live(id); if (!c || !c.people.has(by)) return { ok: false, why: "missing" }; const l = c.pictures.get(picture) ?? c.pictures.set(picture, []).get(picture)!; if (!l.some((x) => x.by === by && x.n === n)) l.push({ by, n, line }); return { ok: true }; }
  sayYes(id: string, who: string, yes: boolean, at: number): void { const c = this.live(id); if (!c || !c.people.has(who)) return; if (yes) c.yes.add(who); else { c.yes.delete(who); this.stopRecording(c, at); } }
  record(id: string, at: number): CwRes { const c = this.live(id); if (!c || c.brokeAt !== null) return { ok: false, why: "missing" }; if (![...c.people.keys()].every((p) => c.yes.has(p))) return { ok: false, why: "yes" }; if (c.recording.at(-1)?.to !== null || !c.recording.length) c.recording.push({ from: at, to: null }); return { ok: true }; }
  /** Someone joins: their own yes is needed too, so recording stops until they give it. */
  join(id: string, p: { id: string; device: string; lang: string }, at: number): CwRes { const c = this.live(id); if (!c) return { ok: false, why: "missing" }; if (!c.people.has(p.id)) { c.people.set(p.id, { device: p.device, lang: p.lang, here: true }); this.stopRecording(c, at); } return { ok: true }; }
  private stopRecording(c: ChatCall, at: number): void { const r = c.recording.at(-1); if (r && r.to === null) r.to = at; }
  end(id: string, at: number): void { const c = this.live(id); if (!c) return; this.stopRecording(c, at); if (c.brokeAt === null) c.parts.at(-1)!.to = at; c.ended = c.brokeAt ?? at; }
  minutes(id: string, now: number): number { return this.calls.get(id)?.parts.reduce((s, p) => s + (p.to ?? now) - p.from, 0) ?? 0; }
  /** Nobody could answer: the voice note waits in the same chat, with its words once the speech partner wrote them; until then it says so. */
  voicemail(conv: string, seconds: number, at: number): CwRes { if (seconds <= 0 || seconds > TE.voicemail_seconds) return { ok: false, why: "length" }; const id = `vm-${++this.n}`; this.voicemails.push({ id, conv, seconds, written: null, at }); return { ok: true, id }; }
  callBack(conv: string, when: number, at: number): CwRes { if (when <= at) return { ok: false, why: "time" }; this.backs.push({ conv, at: when, done: false }); return { ok: true }; }
}

// ---- 41. chat paths without code ----------------------------------------------------------------------------------------------------
export interface PathStep { id: string; kind: (typeof TE.path_kinds)[number]; text: string; next?: string; choices?: { label: string; to: string }[] }
export interface ChatPath { id: string; name: string; start: string; steps: PathStep[]; by: string; tried: string | null; live: string | null; approvedBy: string | null; /** What customers walk now: the last version someone else approved, kept while a newer one is written. */ running: { start: string; steps: PathStep[] } | null }
export class ChatPaths {
  all: ChatPath[] = []; private n = 0;
  constructor(public plan: CwPlan) {}
  save(o: { id?: string; name: string; start: string; steps: PathStep[] }, by: string): CwRes { const old = this.all.find((p) => p.id === o.id); if (!old) { const max = CHAT_WORLD.plans[this.plan].paths; if (max !== null && this.all.length >= max) return { ok: false, why: "plan" }; } if (!o.name.trim() || !o.steps.length || o.steps.length > TE.path_steps_max) return { ok: false, why: "steps" }; const id = old?.id ?? `pa-${++this.n}`, p: ChatPath = { id, name: o.name.trim(), start: o.start, steps: o.steps.map((s) => ({ ...s, ...(s.choices ? { choices: s.choices.map((c) => ({ ...c })) } : {}) })), by, tried: null, live: old?.live ?? null, approvedBy: old?.approvedBy ?? null, running: old?.running ?? null }; if (old) this.all[this.all.indexOf(old)] = p; else this.all.push(p); return { ok: true, id }; }
  static print(p: ChatPath): string { return shaHex(sha256(shaUtf8(JSON.stringify([p.start, p.steps])))); }
  /** What is wrong with a path, step by step: a step that leads nowhere, one nobody reaches, a circle no choice leaves, and no way to a person. */
  static problems(p: ChatPath): { step: string; why: "missing" | "empty" | "unreached" | "circle" | "no_person" | "double" }[] {
    const out: { step: string; why: "missing" | "empty" | "unreached" | "circle" | "no_person" | "double" }[] = [], by = new Map(p.steps.map((s) => [s.id, s])); if (by.size !== p.steps.length) out.push({ step: "", why: "double" }); if (!by.has(p.start)) return [...out, { step: p.start, why: "missing" }];
    const goes = (s: PathStep): string[] => (s.kind === "choose" ? (s.choices ?? []).map((c) => c.to) : s.kind === "say" || s.kind === "ask" ? [s.next ?? ""] : []);
    for (const s of p.steps) { if (s.kind !== "end" && s.kind !== "person" && !s.text.trim()) out.push({ step: s.id, why: "empty" }); if (s.kind === "choose" && (s.choices?.length ?? 0) < 2) out.push({ step: s.id, why: "empty" }); for (const g of goes(s)) if (!by.has(g)) out.push({ step: s.id, why: "missing" }); }
    const seen = new Set<string>(), walk = [p.start]; while (walk.length) { const id = walk.pop()!; if (seen.has(id) || !by.has(id)) continue; seen.add(id); walk.push(...goes(by.get(id)!)); } for (const s of p.steps) if (!seen.has(s.id)) out.push({ step: s.id, why: "unreached" });
    const ends = new Set(p.steps.filter((s) => s.kind === "end" || s.kind === "person").map((s) => s.id)); for (let grew = true; grew;) { grew = false; for (const s of p.steps) if (!ends.has(s.id) && goes(s).some((g) => ends.has(g))) { ends.add(s.id); grew = true; } } for (const id of seen) if (!ends.has(id)) out.push({ step: id, why: "circle" });
    if (![...seen].some((id) => by.get(id)!.kind === "person")) out.push({ step: "", why: "no_person" }); return out;
  }
  /** Tried with sample customers: each is a list of choices; nothing is sent. "person" typed anywhere always reaches a person. */
  static walk(p: Pick<ChatPath, "start" | "steps">, answers: readonly string[]): { steps: string[]; ends: "end" | "person" | "waiting" } {
    const by = new Map(p.steps.map((s) => [s.id, s])), steps: string[] = []; let id = p.start, i = 0;
    for (let guard = 0; guard < 1000; guard++) { const s = by.get(id); if (!s) return { steps, ends: "person" }; steps.push(id); if (s.kind === "end" || s.kind === "person") return { steps, ends: s.kind }; if (s.kind === "say") { id = s.next ?? ""; continue; } const a = answers[i++]; if (a === undefined) return { steps, ends: "waiting" }; if (a === "person") return { steps, ends: "person" }; if (s.kind === "ask") { id = s.next ?? ""; continue; } const c = s.choices!.find((x) => x.label === a); if (c) id = c.to; }
    return { steps, ends: "person" };
  }
  try(id: string): CwRes { const p = this.all.find((x) => x.id === id); if (!p) return { ok: false, why: "missing" }; const bad = ChatPaths.problems(p); if (bad.length) return { ok: false, why: bad[0]!.why }; p.tried = ChatPaths.print(p); return { ok: true }; }
  switchOn(id: string, by: string): CwRes { const p = this.all.find((x) => x.id === id); if (!p) return { ok: false, why: "missing" }; if (by === p.by) return { ok: false, why: "own" }; if (p.tried !== ChatPaths.print(p)) return { ok: false, why: "try_first" }; p.live = p.tried; p.approvedBy = by; p.running = { start: p.start, steps: p.steps.map((s) => ({ ...s, ...(s.choices ? { choices: s.choices.map((c) => ({ ...c })) } : {}) })) }; return { ok: true }; }
}

// ---- 43. practice conversations -------------------------------------------------------------------------------------------------------
export interface Practice { asked: number; stopped: { card: string; lang: string; wrong: number; example: string }[]; go: string[] }
/** expect is the answer's text written by hand beside the question, or "person". Every changed answer is tried in each language; an answer
 *  that says something else than expected, or that takes a question meant for another, is stopped. The others may go on by themselves. */
export function practise(now: CaPack, changed: readonly CaCard[], tests: readonly (CaTest & { says?: string })[], articles: CaArticles | null = null): CwRes & { result?: Practice } {
  if (tests.length < TE.practice_min) return { ok: false, why: "too_few_tests" }; const ids = new Set(changed.map((c) => c.id)), next: CaPack = { ...now, cards: [...now.cards.filter((c) => !ids.has(c.id)), ...changed] };
  for (const c of changed) for (const l of Object.keys(c.texts)) if (!tests.some((t) => t.expect === c.id && t.lang === l)) return { ok: false, why: "untested" };
  const bad = new Map<string, Practice["stopped"][number]>(), note = (card: string, lang: string, text: string): void => { const k = `${card}|${lang}`, b = bad.get(k); if (b) b.wrong++; else bad.set(k, { card, lang, wrong: 1, example: text }); };
  for (const t of tests) { const d = caDecide(next, t.text, t.lang, articles), got = d.do === "answer" ? d.card : "person"; if (got !== t.expect) { if (ids.has(got)) note(got, t.lang, t.text); else if (ids.has(t.expect)) note(t.expect, t.lang, t.text); } else if (ids.has(got) && t.says !== undefined && next.cards.find((c) => c.id === got)!.texts[t.lang]?.answer !== t.says) note(got, t.lang, t.text); }
  const stopped = [...bad.values()], out = new Set(stopped.map((s) => s.card)); return { ok: true, result: { asked: tests.length, stopped, go: changed.map((c) => c.id).filter((id) => !out.has(id)) } };
}

// ---- 47. branches and brands, 58. the real answer time ---------------------------------------------------------------------------------
export interface Branch { id: string; brand: string; langs: readonly string[]; cal: BizCalendar; strict: string | null; people: number }
export class Branches {
  all = new Map<string, Branch>(); private count = new Map<string, number>();
  add(b: Branch): void { this.all.set(b.id, b); }
  /** The branch of the code, the order or the shop page a person came from. Only without one is it chosen: the same brand, with someone at work, their language, open first. Never another brand. */
  branchFor(o: { branch?: string; brand: string; lang: string }, at: number): { branch: string; why: "came_from" | "chosen" } | null {
    const b = o.branch ? this.all.get(o.branch) : undefined; if (b && b.brand === o.brand) { this.took(b.id); return { branch: b.id, why: "came_from" }; }
    const same = [...this.all.values()].filter((x) => x.brand === o.brand), staffed = same.filter((x) => x.people > 0), pick = (staffed.length ? staffed : same).sort((x, y) => Number(y.langs.includes(o.lang)) - Number(x.langs.includes(o.lang)) || bizAdd(x.cal, at, 1) - bizAdd(y.cal, at, 1) || (this.count.get(x.id) ?? 0) - (this.count.get(y.id) ?? 0) || (x.id < y.id ? -1 : 1))[0]; if (!pick) return null; this.took(pick.id); return { branch: pick.id, why: "chosen" };
  }
  private took(id: string): void { this.count.set(id, (this.count.get(id) ?? 0) + 1); }
  totals(): { all: number; brand: Record<string, number>; branch: Record<string, number> } { const t = { all: 0, brand: {} as Record<string, number>, branch: {} as Record<string, number> }; for (const [id, n] of this.count) { t.all += n; t.branch[id] = n; const b = this.all.get(id)!.brand; t.brand[b] = (t.brand[b] ?? 0) + n; } return t; }
}
/** The time a new customer is really answered: the people waiting before them, shared between those at work, each taking the usual minutes, counted only in opening hours. Said before they write. */
export function answerBy(o: { ahead: number; people: number; atOnce: number; minutes: number; cal: BizCalendar }, at: number): number | null { const places = o.people * o.atOnce; return places < 1 ? null : bizAdd(o.cal, at, Math.max(1, Math.floor(o.ahead / places) * o.minutes)); }
/** A day of any size: urgent chats first, then the longest wait; each newcomer hears the time above before they write. */
export class DayLine {
  private lines: { ids: number[]; from: number }[] = [{ ids: [], from: 0 }, { ids: [], from: 0 }]; taken = 0; done = 0; private busy = 0;
  constructor(private people: number, private atOnce: number, private minutes: number, private cal: BizCalendar) {}
  get waiting(): number { return this.lines[0]!.ids.length - this.lines[0]!.from + this.lines[1]!.ids.length - this.lines[1]!.from; }
  /** An urgent chat waits only behind urgent ones. */
  come(id: number, urgent: boolean, at: number): number { const l = this.lines, ahead = this.busy + l[0]!.ids.length - l[0]!.from + (urgent ? 0 : l[1]!.ids.length - l[1]!.from); l[urgent ? 0 : 1]!.ids.push(id); this.taken++; return answerBy({ ahead, people: this.people, atOnce: this.atOnce, minutes: this.minutes, cal: this.cal }, at)!; }
  next(): { id: number; urgent: boolean } | null { if (this.busy >= this.people * this.atOnce) return null; for (const [i, l] of this.lines.entries()) if (l.from < l.ids.length) { this.busy++; return { id: l.ids[l.from++]!, urgent: i === 0 }; } return null; }
  finish(): void { if (this.busy) { this.busy--; this.done++; } }
}

// ---- 39, 46, 56 and 73 ------------------------------------------------------------------------------------------------------------------
/** The customer at a glance: each part comes from its own service and shows only to a role that may see it. */
export function glance(role: string, parts: readonly { part: string; roles: readonly string[]; read: () => string }[]): { part: string; shows: string }[] { return parts.filter((p) => p.roles.includes(role)).map((p) => ({ part: p.part, shows: p.read() })); }
/** Chats that nobody answered or closed today, oldest first: every chat ends well or is on this list. */
export function openAtClose(convs: readonly { id: string; state: string; last: number; waiting: boolean }[], from: number, to: number): string[] { return convs.filter((c) => c.waiting && c.last >= from && c.last < to && c.state !== "solved" && c.state !== "closed").sort((a, b) => a.last - b.last).map((c) => c.id); }
/** What customers asked this week, in counts only: top questions, sales that were lost and things people asked for that are not sold; nothing below 5 people is shown. */
export function week(rows: readonly { person: string; topic: string; lost: boolean; missing: string | null; waited: number; promised: number }[]): { top: { topic: string; people: number }[]; lost: { topic: string; people: number }[]; missing: { what: string; people: number }[]; late: number } {
  const by = (f: (r: (typeof rows)[number]) => string | null): [string, number][] => { const m = new Map<string, Set<string>>(); for (const r of rows) { const k = f(r); if (k) (m.get(k) ?? m.set(k, new Set()).get(k)!).add(r.person); } return [...m].map(([k, s]) => [k, s.size] as [string, number]).filter(([, n]) => n >= 5).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, TE.week_top); };
  return { top: by((r) => r.topic).map(([topic, people]) => ({ topic, people })), lost: by((r) => (r.lost ? r.topic : null)).map(([topic, people]) => ({ topic, people })), missing: by((r) => r.missing).map(([what, people]) => ({ what, people })), late: rows.filter((r) => r.waited > r.promised).length };
}
