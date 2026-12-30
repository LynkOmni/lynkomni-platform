/** LynkLetter's engine (catch-up 9, 2026-12-22; rules in catalog/letter.v1.json, read through ts/src/letter.generated.ts).
 *  LynkOmni's own newsletter, written and sent only by LynkOmni staff to people who asked for it. A reader is only a vault
 *  reference (ref): the address never appears here. Nobody is on a list until they confirm by email (double opt-in), no list is
 *  imported, and an unsubscribe, complaint or hard bounce is undone only by the person signing up again. An issue is written by
 *  one person, approved by an editor who did not write it, tested to the staff test list on its current version and sent from
 *  the sending domain only while SPF, DKIM and DMARC are found. Each reader gets it in their language (English kept and said
 *  when the translation failed its checks), never in their quiet hours and never twice in one of their days. No open pixels and
 *  no click redirects: results are delivered, bounced, unsubscribed, complaints and visits to LynkOmni's own pages carrying the
 *  letter's tag, each hidden below 5. A subject test picks its winner only by those visits. Times are whole milliseconds since
 *  1970 and time zones whole minutes; nothing here is a decimal. */
import { LETTER } from "./letter.generated.js";
import { BLOG, BLOG_COMPETITORS, BLOG_RETIRED } from "./blog.generated.js";
import { blBodyWords, blFactValue, blHas, blTyped } from "./bloglive.js";
import { blMarks } from "./blogmarks.js";
import type { BlBlock, BlogFacts } from "./bloglive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const LR = LETTER;
const LL = LR.limits;
const DAY = 86_400_000, HOUR = 3_600_000, MIN = 60_000;
export type LtList = (typeof LR.lists)[number];
export type LtFreq = (typeof LR.frequencies)[number];
export type LtSubState = (typeof LR.subscriber_states)[number];
export type LtState = (typeof LR.issue_states)[number];
export type LtRole = keyof typeof LR.roles;
export type LtCheck = keyof typeof LR.checks;
export interface LtRes { ok: boolean; why?: string; id?: string; problems?: LtProblem[]; mail?: boolean }
export interface LtProblem { check: LtCheck; level: "error" | "warning"; block: number | null; detail: string }
export interface LtStaff { id: string; role: LtRole }
/** A reader: a vault reference, their choices, their time zone in whole minutes (from their country) and what was sent. */
export interface LtReader {
  ref: string; state: LtSubState; lists: LtList[]; freq: LtFreq; lang: string; tzMin: number; consentVersion: string;
  askedAt: number; confirmedAt: number | null; reconfirmAsked: number | null; pausedUntil: number | null; softBounces: number;
  sentDays: string[]; lastTry: number; /** When they joined and when they left, for the growth figures only. */ joinedAt: number | null; leftAt: number | null;
}
export interface LtResults { delivered: number; bounced: number; unsubscribed: number; complaints: number; visits: { a: number; b: number } }
export interface LtIssue {
  key: string; list: LtList; subject: string; subjectB: string | null; preheader: string; blocks: BlBlock[]; writer: string;
  state: LtState; version: number; approvedBy: string | null; approvedFp: string | null; testedFp: string | null; scheduledAt: number | null;
  sentAt: number | null; winner: "a" | "b" | null; translations: Record<string, "machine" | "kept_english">; results: LtResults;
  sentTo: Map<string, "a" | "b">; held: { ref: string; at: number; why: "quiet" | "today" | "test" }[];
}
export interface LtEvent { type: keyof typeof LR.events; payload: Record<string, string | number> }
export interface LtLog { at: number; by: string; what: string; target: string; ok: boolean }
/** What the sending domain's records say right now (read from DNS by the mailer; the sandbox hands them in). */
export interface LtDomain { spf: boolean; dkim: boolean; dmarc: boolean }
export interface LtSend { sent: { ref: string; variant: "a" | "b"; lang: string; keptEnglish: boolean }[]; held: { ref: string; at: number; why: string }[]; skipped: { ref: string; why: string }[] }

const LT_LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;
/** The local hour (0 to 23) and day (YYYY-MM-DD) at a moment, for a time zone in whole minutes. */
export function ltLocal(at: number, tzMin: number): { hour: number; day: string; start: number } {
  const t = at + tzMin * MIN;
  const dayStart = Math.floor(t / DAY) * DAY;
  return { hour: Math.floor((t - dayStart) / HOUR), day: new Date(dayStart).toISOString().slice(0, 10), start: dayStart - tzMin * MIN };
}
/** Is this moment inside the reader's quiet hours; if so, when do they end (the next local quiet_end_hour). */
export function ltQuietUntil(at: number, tzMin: number): number | null {
  const here = ltLocal(at, tzMin);
  if (here.hour >= LL.quiet_end_hour && here.hour < LL.quiet_start_hour) return null;
  return here.start + (here.hour >= LL.quiet_start_hour ? DAY : 0) + LL.quiet_end_hour * HOUR;
}
/** The fingerprint of what an issue says: a test or an approval counts only for the version it saw. */
export const ltFingerprint = (i: Pick<LtIssue, "subject" | "subjectB" | "preheader" | "blocks" | "list">): string =>
  shaHex(sha256(shaUtf8(JSON.stringify([i.list, i.subject, i.subjectB, i.preheader, i.blocks]))));

/** Every check of the register on one issue. Errors stop it from going to review; warnings are shown and allowed. */
export function ltChecks(i: LtIssue, facts: BlogFacts): LtProblem[] {
  const out: LtProblem[] = [];
  const add = (check: LtCheck, part: number | null, what: string): void => { out.push({ check, level: LR.checks[check], block: part, detail: what }); };
  for (const s of [i.subject, ...(i.subjectB === null ? [] : [i.subjectB])]) { const n = [...s].length; if (n < LL.subject_min || n > LL.subject_max) add("subject_length", null, String(n)); }
  if ([...i.preheader].length > LL.preheader_max) add("preheader_length", null, String([...i.preheader].length));
  if (blBodyWords(i.blocks) < LL.body_min_words) add("body_length", null, String(blBodyWords(i.blocks)));
  i.blocks.forEach((b, n) => {
    if (b.k === "image") { const a = [...b.alt.trim()].length; if (a < LL.alt_min || a > LL.alt_max) add("alt_text", n, String(a)); }
  });
  const texts: [number | null, string][] = [[null, i.subject], [null, i.subjectB ?? ""], [null, i.preheader], ...i.blocks.flatMap((b, n): [number, string][] => b.k === "list" ? b.items.map((x) => [n, x] as [number, string]) : b.k === "image" ? [[n, b.alt]] : b.k === "table" ? b.rows.flat().map((x) => [n, x] as [number, string]) : b.k === "button" ? [[n, `[${b.text}](${b.href})`]] : b.k !== "code" && "text" in b ? [[n, b.text]] : [])];
  let links = 0;
  for (const [n, t] of texts) {
    for (const w of BLOG.banned) if (blHas(t, w)) add("banned_words", n, w);
    if (blTyped(t)) add("typed_figures", n, t);
    for (const c of BLOG_COMPETITORS) if (blHas(t, c)) add("competitor_names", n, c);
    for (const r of BLOG_RETIRED) if (blHas(t, r)) add("retired_names", n, r);
    for (const m of t.matchAll(LT_LINK)) {
      links++;
      const label = (m[1] ?? "").trim().toLowerCase(), to = m[2] ?? "";
      if ((LR.vague_links as readonly string[]).includes(label)) add("link_text", n, label);
      if (!to.startsWith("/") || !facts.isAddress(to.split(/[?#]/)[0]!)) add("inside_links", n, to);
    }
  }
  if (links > LL.links_max) add("too_many_links", null, String(links));
  return out;
}
export const ltErrors = (ps: LtProblem[]): LtProblem[] => ps.filter((x) => x.level === "error");

export class LiveLetter {
  readers = new Map<string, LtReader>();
  issues: LtIssue[] = [];
  events: LtEvent[] = [];
  log: LtLog[] = [];
  /** The staff test list: staff references only, never a reader. */
  testList: string[] = [];
  private n = 0;
  constructor(public staff: LtStaff[], public facts: BlogFacts, public domain: LtDomain = { spf: true, dkim: true, dmarc: true }) {}

  private emit(type: keyof typeof LR.events, payload: Record<string, string | number>): void { this.events.push({ type, payload }); }
  private note(at: number, by: string, what: string, target: string, ok: boolean): void { this.log.push({ at, by, what, target, ok }); }
  private can(id: string, what: keyof (typeof LR.roles)["owner"]): boolean { const s = this.staff.find((x) => x.id === id); return !!s && LR.roles[s.role][what]; }
  get(key: string): LtIssue | undefined { return this.issues.find((i) => i.key === key); }
  reader(ref: string): LtReader | undefined { return this.readers.get(ref); }

  // ---- readers -------------------------------------------------------------------------------------------------------------
  /** A sign-up: consent required and never pre-ticked; the reader waits as pending until they click the confirmation. A
   *  confirmed reader signing up again changes nothing; a reader who left signs up again as a new pending request. The answer
   *  never says whether the address was already on the list (mail says only whether a confirmation goes out now). */
  subscribe(ref: string, lists: LtList[], lang: string, tzMin: number, consent: boolean, at: number): LtRes {
    if (!consent) return { ok: false, why: "consent" };
    if (!lists.length || lists.some((l) => !(LR.lists as readonly string[]).includes(l))) return { ok: false, why: "lists" };
    if (!Number.isInteger(tzMin) || Math.abs(tzMin) > 14 * 60) return { ok: false, why: "time_zone" };
    const r = this.readers.get(ref);
    if (r?.state === "confirmed" || r?.state === "paused") return { ok: true, mail: false };
    if (r?.state === "pending" && at - r.lastTry < LR.consent.resend_wait_minutes * MIN) return { ok: true, mail: false };
    this.readers.set(ref, { ref, state: "pending", lists: [...new Set(lists)], freq: "every_issue", lang, tzMin, consentVersion: LR.consent.version, askedAt: at, confirmedAt: null, reconfirmAsked: null, pausedUntil: null, softBounces: 0, sentDays: r?.sentDays ?? [], lastTry: at, joinedAt: null, leftAt: null });
    this.emit("LetterSubscribed", { ref, lists: lists.join(",") });
    return { ok: true, mail: true };
  }
  /** Lists bought or brought from elsewhere are never added. */
  importList(): LtRes { return { ok: false, why: "imports" }; }
  confirm(ref: string, at: number): LtRes {
    const r = this.readers.get(ref);
    if (!r || r.state !== "pending") return { ok: false, why: "state" };
    if (at - r.askedAt > LR.consent.confirm_hours * HOUR) return { ok: false, why: "expired" };
    r.state = "confirmed"; r.confirmedAt = r.joinedAt = at; r.reconfirmAsked = null;
    this.emit("LetterConfirmed", { ref });
    return { ok: true };
  }
  /** The preference centre (no sign-in: the reader's own link): lists, how often and language. */
  prefs(ref: string, at: number, patch: { lists?: LtList[]; freq?: LtFreq; lang?: string }): LtRes {
    const r = this.readers.get(ref);
    if (!r || (r.state !== "confirmed" && r.state !== "paused")) return { ok: false, why: "state" };
    if (patch.lists && (!patch.lists.length || patch.lists.some((l) => !(LR.lists as readonly string[]).includes(l)))) return { ok: false, why: "lists" };
    if (patch.freq && !(LR.frequencies as readonly string[]).includes(patch.freq)) return { ok: false, why: "freq" };
    if (patch.lists) r.lists = [...new Set(patch.lists)];
    if (patch.freq) r.freq = patch.freq;
    if (patch.lang) r.lang = patch.lang;
    this.emit("LetterPreferencesChanged", { ref, what: Object.keys(patch).sort().join(",") });
    this.note(at, ref, "prefs", ref, true);
    return { ok: true };
  }
  pause(ref: string, at: number, days: number): LtRes {
    const r = this.readers.get(ref);
    if (!r || r.state !== "confirmed") return { ok: false, why: "state" };
    if (!(LL.pause_days as readonly number[]).includes(days)) return { ok: false, why: "days" };
    r.state = "paused"; r.pausedUntil = at + days * DAY;
    this.emit("LetterPreferencesChanged", { ref, what: "pause" });
    return { ok: true };
  }
  /** Ends pauses whose time has come (and a reader's own Resume). */
  resume(at: number, ref?: string): string[] {
    const out: string[] = [];
    for (const r of this.readers.values()) if (r.state === "paused" && (r.ref === ref || (r.pausedUntil ?? 0) <= at)) { r.state = "confirmed"; r.pausedUntil = null; out.push(r.ref); }
    return out;
  }
  /** One click from the letter (RFC 8058 List-Unsubscribe-Post) or the preference centre; doing it twice changes nothing. */
  unsubscribe(ref: string, at: number): LtRes {
    const r = this.readers.get(ref); if (!r) return { ok: true };
    if (r.state === "unsubscribed") return { ok: true };
    r.state = "unsubscribed"; r.leftAt = at; this.emit("LetterUnsubscribed", { ref }); this.note(at, ref, "unsubscribe", ref, true);
    for (const i of this.issues) if (i.sentTo.has(ref) && i.sentAt !== null && at - i.sentAt < 30 * DAY) i.results.unsubscribed++;
    return { ok: true };
  }
  bounce(ref: string, hard: boolean, at: number): LtRes {
    const r = this.readers.get(ref); if (!r) return { ok: false, why: "reader" };
    if (!hard) r.softBounces++;
    if (hard || r.softBounces >= LL.soft_bounce_max) { if (r.state !== "bounced") { r.state = "bounced"; this.emit("LetterBounced", { ref, hard: hard ? 1 : 0 }); } }
    const last = [...this.issues].reverse().find((i) => i.sentTo.has(ref)); if (last) last.results.bounced++;
    this.note(at, "mailer", hard ? "bounce:hard" : "bounce:soft", ref, true);
    return { ok: true };
  }
  complain(ref: string, at: number): LtRes {
    const r = this.readers.get(ref); if (!r) return { ok: false, why: "reader" };
    r.state = "complained"; this.emit("LetterComplained", { ref });
    const last = [...this.issues].reverse().find((i) => i.sentTo.has(ref)); if (last) last.results.complaints++;
    this.note(at, "mailer", "complaint", ref, true);
    return { ok: true };
  }
  /** The yearly Still want this?: every confirmed reader whose last yes is older than reconfirm_days is asked once. */
  reconfirmDue(at: number): string[] {
    const out: string[] = [];
    for (const r of this.readers.values()) if (r.state === "confirmed" && r.reconfirmAsked === null && at - (r.confirmedAt ?? at) >= LR.consent.reconfirm_days * DAY) { r.reconfirmAsked = at; out.push(r.ref); this.emit("LetterReconfirmAsked", { ref: r.ref }); }
    return out;
  }
  stillWant(ref: string, at: number): LtRes {
    const r = this.readers.get(ref); if (!r || r.state !== "confirmed" || r.reconfirmAsked === null) return { ok: false, why: "state" };
    r.confirmedAt = at; r.reconfirmAsked = null; this.emit("LetterConfirmed", { ref });
    return { ok: true };
  }
  /** Readers who did not answer within reconfirm_answer_days leave the list (lapsed). */
  lapse(at: number): string[] {
    const out: string[] = [];
    for (const r of this.readers.values()) if (r.state === "confirmed" && r.reconfirmAsked !== null && at - r.reconfirmAsked >= LR.consent.reconfirm_answer_days * DAY) { r.state = "lapsed"; out.push(r.ref); this.emit("LetterLapsed", { ref: r.ref }); }
    return out;
  }
  /** Readers by state for staff: each count below min_group hidden (null). */
  counts(by: string): Record<LtSubState, number | null> | null {
    if (!this.can(by, "reads_figures")) return null;
    const c = Object.fromEntries(LR.subscriber_states.map((s) => [s, 0])) as Record<LtSubState, number>;
    for (const r of this.readers.values()) c[r.state]++;
    return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v < LL.min_group ? null : v])) as Record<LtSubState, number | null>;
  }

  /** Confirmed readers of each list, and who joined and left in the last days; every number below min_group hidden (null). */
  growth(by: string, at: number, days = 30): { lists: Record<LtList, number | null>; joined: number | null; left: number | null } | null {
    if (!this.can(by, "reads_figures")) return null;
    const h = (n: number): number | null => (n < LL.min_group ? null : n), all = [...this.readers.values()], since = at - days * DAY;
    return { lists: Object.fromEntries(LR.lists.map((l) => [l, h(all.filter((r) => r.state === "confirmed" && r.lists.includes(l)).length)])) as Record<LtList, number | null>, joined: h(all.filter((r) => (r.joinedAt ?? 0) > since).length), left: h(all.filter((r) => (r.leftAt ?? 0) > since).length) };
  }
  /** Who would get this letter if it were sent at that time: at once, in their morning or next day, and not this time by their own choice. */
  reach(by: string, key: string, at: number): { now: number | null; later: number | null; not: number | null } | null {
    const i = this.get(key); if (!i || !this.can(by, "reads_figures")) return null; const h = (n: number): number | null => (n < LL.min_group ? null : n); let now = 0, later = 0, not = 0;
    for (const r of this.readers.values()) { if (!r.lists.includes(i.list) || (r.state !== "confirmed" && r.state !== "paused")) continue; if (!this.wants(r, i, at)) not++; else if (ltQuietUntil(at, r.tzMin) !== null || r.sentDays.includes(ltLocal(at, r.tzMin).day)) later++; else now++; }
    return { now: h(now), later: h(later), not: h(not) };
  }

  // ---- issues --------------------------------------------------------------------------------------------------------------
  create(by: string, at: number, o: { list: LtList; subject: string; preheader?: string; blocks?: BlBlock[] }): LtRes {
    if (!this.can(by, "writes")) return { ok: false, why: "role" };
    const i: LtIssue = { key: `l${++this.n}`, list: o.list, subject: o.subject, subjectB: null, preheader: o.preheader ?? "", blocks: o.blocks ?? [], writer: by, state: "draft", version: 1,
      approvedBy: null, approvedFp: null, testedFp: null, scheduledAt: null, sentAt: null, winner: null, translations: {}, results: { delivered: 0, bounced: 0, unsubscribed: 0, complaints: 0, visits: { a: 0, b: 0 } }, sentTo: new Map(), held: [] };
    this.issues.push(i); this.note(at, by, "create", i.key, true);
    return { ok: true, id: i.key };
  }
  /** A new draft with the same words and list; approval, the test and the results do not come along. */
  copy(by: string, at: number, key: string): LtRes { const i = this.get(key); return i ? this.create(by, at, { list: i.list, subject: i.subject, preheader: i.preheader, blocks: JSON.parse(JSON.stringify(i.blocks)) as BlBlock[] }) : { ok: false, why: "issue" }; }
  private move(i: LtIssue, to: LtState): boolean { if (!(LR.moves[i.state] as readonly string[]).includes(to)) return false; i.state = to; return true; }
  /** Edits a draft; an approved issue that is changed goes back to draft and needs approval and a test again. */
  edit(by: string, at: number, key: string, patch: Partial<Pick<LtIssue, "subject" | "subjectB" | "preheader" | "blocks" | "list">>): LtRes {
    const i = this.get(key); if (!i) return { ok: false, why: "issue" };
    if (!this.can(by, "writes")) return { ok: false, why: "role" };
    if (i.state === "approved" || i.state === "scheduled") { this.move(i, i.state === "scheduled" ? "approved" : i.state); this.move(i, "draft"); i.scheduledAt = null; }
    if (i.state !== "draft") return { ok: false, why: "state" };
    Object.assign(i, patch); i.version++; i.approvedBy = null; i.approvedFp = null;
    this.note(at, by, "edit", key, true);
    return { ok: true };
  }
  checks(key: string): LtProblem[] { const i = this.get(key); return i ? ltChecks(i, this.facts) : []; }
  submit(by: string, at: number, key: string): LtRes {
    const i = this.get(key); if (!i) return { ok: false, why: "issue" };
    if (!this.can(by, "writes")) return { ok: false, why: "role" };
    const problems = ltErrors(this.checks(key));
    if (problems.length) { this.note(at, by, "submit", key, false); return { ok: false, why: "checks", problems }; }
    if (!this.move(i, "in_review")) return { ok: false, why: "state" };
    this.note(at, by, "submit", key, true);
    return { ok: true };
  }
  /** An editor who did not write it approves the exact version they read, or sends it back with a reason. */
  review(by: string, at: number, key: string, yes: boolean, why = ""): LtRes {
    const i = this.get(key); if (!i) return { ok: false, why: "issue" };
    if (i.state !== "in_review") return { ok: false, why: "state" };
    if (by === i.writer) return { ok: false, why: "own_issue" };
    if (!this.can(by, "approves")) return { ok: false, why: "role" };
    if (!yes) { if (!why.trim()) return { ok: false, why: "reason" }; this.move(i, "draft"); this.note(at, by, `back:${why}`, key, true); return { ok: true }; }
    this.move(i, "approved"); i.approvedBy = by; i.approvedFp = ltFingerprint(i);
    this.note(at, by, "approve", key, true); this.emit("LetterIssueApproved", { issue: key, by });
    return { ok: true };
  }
  /** The test send: only to the staff test list (never a reader), at most test_list_max people, and it counts for this version. */
  test(by: string, at: number, key: string, to: string[]): LtRes {
    const i = this.get(key); if (!i) return { ok: false, why: "issue" };
    if (!this.can(by, "writes")) return { ok: false, why: "role" };
    if (!to.length || to.length > LL.test_list_max) return { ok: false, why: "test_list" };
    if (to.some((x) => !this.testList.includes(x) || this.readers.has(x))) return { ok: false, why: "not_staff" };
    i.testedFp = ltFingerprint(i); this.note(at, by, "test", key, true);
    return { ok: true };
  }
  schedule(by: string, at: number, key: string, when: number): LtRes {
    const i = this.get(key); if (!i) return { ok: false, why: "issue" };
    if (!this.can(by, "sends")) return { ok: false, why: "role" };
    if (when <= at || when > at + LL.schedule_max_days * DAY) return { ok: false, why: "time" };
    if (i.state !== "approved" || !this.move(i, "scheduled")) return { ok: false, why: "state" };
    i.scheduledAt = when; this.note(at, by, "schedule", key, true);
    return { ok: true };
  }
  /** A scheduled letter waits again; its approval stays, because nothing in it changed. */
  unschedule(by: string, at: number, key: string): LtRes {
    const i = this.get(key); if (!i) return { ok: false, why: "issue" };
    if (!this.can(by, "sends")) return { ok: false, why: "role" };
    if (i.state !== "scheduled" || !this.move(i, "approved")) return { ok: false, why: "state" };
    i.scheduledAt = null; this.note(at, by, "unschedule", key, true); return { ok: true };
  }
  cancel(by: string, at: number, key: string): LtRes {
    const i = this.get(key); if (!i) return { ok: false, why: "issue" };
    if (!this.can(by, "sends")) return { ok: false, why: "role" };
    if (!this.move(i, "cancelled")) return { ok: false, why: "state" };
    i.scheduledAt = null; this.note(at, by, "cancel", key, true);
    return { ok: true };
  }
  /** Translation through services/translation.run (handed in): a language that fails keeps English and says so. */
  translate(key: string, langs: readonly string[], ok: (lang: string) => boolean): void {
    const i = this.get(key); if (!i) return;
    for (const l of langs) if (l !== BLOG.translation.source) i.translations[l] = ok(l) ? "machine" : "kept_english";
  }
  /** Readers due an issue of this list now by their own frequency: every issue, or the first issue of their week or month. */
  private wants(r: LtReader, i: LtIssue, at: number): boolean {
    if (r.state !== "confirmed" || !r.lists.includes(i.list)) return false;
    if (r.freq === "every_issue") return true;
    const span = r.freq === "weekly" ? 7 * DAY : 30 * DAY;
    return !this.issues.some((o) => o !== i && o.list === i.list && o.sentTo.has(r.ref) && o.sentAt !== null && at - o.sentAt < span);
  }
  private deliver(i: LtIssue, r: LtReader, at: number, variant: "a" | "b", out: LtSend): void {
    const lang = i.translations[r.lang] === "machine" || r.lang === BLOG.translation.source ? r.lang : BLOG.translation.source;
    i.sentTo.set(r.ref, variant); i.results.delivered++; r.sentDays.push(ltLocal(at, r.tzMin).day);
    out.sent.push({ ref: r.ref, variant, lang, keptEnglish: lang !== r.lang });
  }
  /** Sends an approved or scheduled issue that was tested on this exact version, while the domain's records are found. Readers
   *  in their quiet hours are held to their morning; a reader who already had a letter in their day is held to the next day.
   *  With a subject test, ab_share_bps of the readers get each subject and the rest wait for pickWinner. */
  send(by: string, at: number, key: string): LtRes & { result?: LtSend } {
    const i = this.get(key); if (!i) return { ok: false, why: "issue" };
    if (by !== "flow" && !this.can(by, "sends")) return { ok: false, why: "role" };
    if (i.state !== "approved" && i.state !== "scheduled") return { ok: false, why: "state" };
    const fp = ltFingerprint(i);
    if (i.approvedFp !== fp) return { ok: false, why: "approval" };
    if (i.testedFp !== fp) return { ok: false, why: "test" };
    if (!(this.domain.spf && this.domain.dkim && this.domain.dmarc)) return { ok: false, why: "domain" };
    this.move(i, "sending"); i.sentAt = at;
    const out: LtSend = { sent: [], held: [], skipped: [] };
    const due = [...this.readers.values()].sort((a, b) => a.ref.localeCompare(b.ref));
    const want: LtReader[] = [];
    for (const r of due) {
      if (!r.lists.includes(i.list)) continue;
      if ((LR.never_send as readonly string[]).includes(r.state)) { out.skipped.push({ ref: r.ref, why: r.state }); continue; }
      if (!this.wants(r, i, at)) { out.skipped.push({ ref: r.ref, why: "frequency" }); continue; }
      want.push(r);
    }
    let test: Set<string> | null = null;
    if (i.subjectB !== null) {
      const each = Math.floor((want.length * LL.ab_share_bps) / 10_000);
      test = new Set(want.slice(0, each * 2).map((r) => r.ref));
      want.forEach((r, n) => {
        if (test!.has(r.ref)) { this.place(i, r, at, n < each ? "a" : "b", out); return; }
        const until = at + LL.ab_wait_hours * HOUR;
        i.held.push({ ref: r.ref, at: until, why: "test" }); out.held.push({ ref: r.ref, at: until, why: "test" });
      });
    } else for (const r of want) this.place(i, r, at, "a", out);
    if (!i.held.length) this.move(i, "sent");
    this.note(at, by, "send", key, true); this.emit("LetterIssueSent", { issue: key, count: out.sent.length });
    return { ok: true, result: out };
  }
  /** Delivers now, or holds to the reader's morning or next day. */
  private place(i: LtIssue, r: LtReader, at: number, variant: "a" | "b", out: LtSend): void {
    const quiet = ltQuietUntil(at, r.tzMin);
    if (quiet !== null) { i.held.push({ ref: r.ref, at: quiet, why: "quiet" }); out.held.push({ ref: r.ref, at: quiet, why: "quiet" }); return; }
    const day = ltLocal(at, r.tzMin);
    if (r.sentDays.filter((d) => d === day.day).length >= LL.per_day_per_reader) {
      const next = day.start + DAY + LL.quiet_end_hour * HOUR;
      i.held.push({ ref: r.ref, at: next, why: "today" }); out.held.push({ ref: r.ref, at: next, why: "today" }); return;
    }
    this.deliver(i, r, at, variant, out);
  }
  /** A visit to LynkOmni's own page carrying this letter's tag (no person, no address: a total by variant). */
  visit(key: string, variant: "a" | "b"): void { const i = this.get(key); if (i) i.results.visits[variant]++; }
  /** After ab_wait_hours the subject with more tagged visits wins; when either total is below min_group, the editor's first
   *  subject (a) is kept. The waiting readers are then sent the winner (still held by their quiet hours and their day). */
  pickWinner(at: number, key: string): LtRes & { result?: LtSend } {
    const i = this.get(key); if (!i || i.subjectB === null || i.state !== "sending") return { ok: false, why: "state" };
    if (i.winner !== null) return { ok: false, why: "done" };
    const wait = i.held.filter((h) => h.why === "test");
    if (wait.some((h) => h.at > at)) return { ok: false, why: "wait" };
    const { a, b } = i.results.visits;
    i.winner = a < LL.min_group || b < LL.min_group ? "a" : b > a ? "b" : "a";
    if (i.winner === "b") { i.subject = i.subjectB; }
    i.held = i.held.filter((h) => h.why !== "test");
    const out: LtSend = { sent: [], held: [], skipped: [] };
    for (const h of wait) { const r = this.readers.get(h.ref); if (r && r.state === "confirmed") this.place(i, r, at, i.winner, out); else out.skipped.push({ ref: h.ref, why: r?.state ?? "reader" }); }
    if (!i.held.length) this.move(i, "sent");
    this.note(at, "flow", `winner:${i.winner}`, key, true);
    return { ok: true, result: out };
  }
  /** Sends every held reader whose time has come (and who is still confirmed), across issues. */
  release(at: number): LtSend {
    const out: LtSend = { sent: [], held: [], skipped: [] };
    for (const i of this.issues) {
      if (i.state !== "sending") continue;
      const due = i.held.filter((h) => h.why !== "test" && h.at <= at);
      i.held = i.held.filter((h) => !due.includes(h));
      for (const h of due) { const r = this.readers.get(h.ref); if (r && r.state === "confirmed") this.place(i, r, at, i.winner ?? "a", out); else out.skipped.push({ ref: h.ref, why: r?.state ?? "reader" }); }
      if (!i.held.length) this.move(i, "sent");
    }
    return out;
  }
  /** Automation: every scheduled issue whose time has come is sent by itself (on the same checks as a person's send). */
  tick(at: number): string[] {
    return this.issues.filter((i) => i.state === "scheduled" && (i.scheduledAt ?? Infinity) <= at).filter((i) => this.send("flow", at, i.key).ok).map((i) => i.key);
  }
  /** Results for staff: every figure below min_group hidden (null). No opens: there are none to count. */
  results(by: string, key: string): { delivered: number | null; bounced: number | null; unsubscribed: number | null; complaints: number | null; visitsA: number | null; visitsB: number | null } | null {
    const i = this.get(key); if (!i || !this.can(by, "reads_figures")) return null;
    const h = (n: number): number | null => (n < LL.min_group ? null : n);
    const r = i.results;
    return { delivered: h(r.delivered), bounced: h(r.bounced), unsubscribed: h(r.unsubscribed), complaints: h(r.complaints), visitsA: h(r.visits.a), visitsB: i.subjectB === null ? null : h(r.visits.b) };
  }
  /** The headers of one reader's letter: one-click unsubscribe (RFC 8058) by the reader's own link and by mail. */
  headers(key: string, link: string, mailto: string): Record<string, string> {
    return { From: `LynkLetter <${LR.sender.address}>`, "List-Unsubscribe": `<${link}>, <mailto:${mailto}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click", "X-Letter": key };
  }
  /** The plain-text part, with live facts written in at sending time and links written out; every letter has one. */
  plainText(key: string, foot?: { past: string; choices: string; leave: string }): string {
    const i = this.get(key); if (!i) return "";
    const lines: string[] = [i.subject, ""];
    const links = (t: string): string => blMarks(t).map((x) => (x.m === "link" ? `${x.text} (${x.href.startsWith("/") ? "https://lynkomni.com" : ""}${x.href})` : x.text)).join("");
    for (const b of i.blocks) {
      if (b.k === "heading" || b.k === "paragraph" || b.k === "quote" || b.k === "callout") lines.push(links(b.text), "");
      else if (b.k === "list") lines.push(...b.items.map((x) => `- ${links(x)}`), "");
      else if (b.k === "product") lines.push(`${this.facts.name(b.family) ?? b.family} (https://lynkomni.com${this.facts.page(b.family) ?? ""})`, "");
      else if (b.k === "fact") { const v = blFactValue(b, this.facts); if (v) lines.push(v.kind === "price" ? `${v.family} ${v.tier}: ${v.cents}` : String(v.n), ""); }
      else if (b.k === "button") lines.push(links(`[${b.text}](${b.href})`), "");
      else if (b.k === "table") lines.push(...b.rows.map((r) => r.map(links).join(" | ")), "");
      else if (b.k === "image") lines.push(`[${b.alt}]`, "");
    }
    if (foot) lines.push(`${foot.past}: https://lynkomni.com/blog/newsletter/${i.key}`, `${foot.choices}, ${foot.leave}: https://lynkomni.com/blog/newsletter/choices`);
    return lines.join("\n").trim() + "\n";
  }
  /** The archive of sent issues (their web pages), newest first. */
  archive(): LtIssue[] { return this.issues.filter((i) => i.state === "sent" || i.state === "sending").sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0)); }
}
