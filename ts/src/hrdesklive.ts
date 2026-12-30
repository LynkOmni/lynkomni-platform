/** LynkHR's desk (EVERY OPTION, piece 3; rules in catalog/workforce.v1.json desk): questions to HR and the answers everybody may read,
 *  news, letters from the organisation's own models, things given to people, the welcome of somebody new, days at home, the name
 *  people use beside the legal one, and the numbers of joining, leaving and absence. It works on ts/src/workforcelive.ts only; pay
 *  is handed in for the two letters that state it. Nothing here says why somebody is away, nor who has read what. */
import { WORKFORCE } from "./workforce.generated.js";
import type { LiveWorkforce, Placed, WfRes } from "./workforcelive.js";
import { hrDay, hrIso } from "./hr.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { LiveSign } from "./signlive.js";
import { displayNameProblem, displayNameTidy } from "./waysin.js";

const HDK = WORKFORCE.desk;
export type LetterKind = keyof typeof HDK.letters;
export interface HdHelp { id: string; title: string; words: string; by: string; day: string }
export interface HdQuestion { id: string; by: string; country: string; words: string; day: string; answer: string; answeredBy: string; answered: string }
export interface HdNews { id: string; title: string; words: string; from: string; until: string; unit: string; countries: readonly string[]; by: string }
export interface HdLetter { id: string; kind: LetterKind; person: string; day: string; by: string; state: "asked" | "made" | "refused"; text: string; reason: string; /** LynkFiles' signing request */ sign?: string; sender?: string }
export interface HdThing { id: string; name: string; number: string; person: string; given: string; by: string; got: boolean; end: "" | (typeof HDK.thing_ends)[number]; ended: string; note: string }
export interface HdHome { id: string; person: string; from: string; to: string; state: "asked" | "approved" | "declined" | "cancelled"; by: string; reason: string }
export interface HdPlanLine { id: string; person: string; day: string; words: string; by: string }
/** One line of the numbers: null where the group is too small to show. */
export interface HdRow { id: string; name: string; start: number; end: number; joined: number | null; left: number | null; moved: number | null; turnover: number | null; holiday: number | null; other: number | null }
export interface HdVault { put: (value: string) => string; get: (ref: string) => string; drop: (ref: string) => void }
/** The facts only pay knows, already written for a reader; "" when there is none. */
export type HdPay = (person: string, viewer: string) => string;

/** LynkSurvey's door (ts/src/feedview.ts exitDoor): its live anonymous surveys and places, the questions, and an answer that carries nobody. */
export interface HdExitDoor { surveys: () => [string, string][]; places: () => [string, string][]; questions: (survey: string, lang: string) => { intro: string; score: string; comment: string; min: number; max: number } | null; answer: (survey: string, place: string, lang: string, score: number, comment: string) => { ok: boolean } }
/** One entry of a calendar file: whole days, or a part of one day in the hours of the place. */
export interface HdDate { ref: string; title: string; from: string; to: string; start?: number; minutes?: number }
/** A calendar file in the open standard, the same as the cloud writes (core/calendar_file.py); several days are one entry. */
export function hdCalendar(items: readonly HdDate[], made: number): string {
  const z = new Date(made * 1000).toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z", txt = (v: string): string => v.replace(/([\\;,])/g, "\\$1").replace(/\r\n|\r|\n/g, "\\n"), day = (d: string): string => d.replace(/-/g, ""), at = (d: string, m: number): string => `${day(d)}T${String(Math.floor(m / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}00`;
  const fold = (l: string): string => { const out: string[] = []; let now = "", n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > (out.length ? 74 : 75)) { out.push(now); now = ""; n = 0; } now += c; n += b; } return [...out, now].join("\r\n "); };
  return [...["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LynkOmni//Calendar file 1//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:LynkOmni", ...items.flatMap((x) => ["BEGIN:VEVENT", `UID:${txt(x.ref)}@lynkomni.com`, `DTSTAMP:${z}`, ...(x.minutes ? [`DTSTART:${at(x.from, x.start!)}`, `DTEND:${at(x.from, x.start! + x.minutes)}`] : [`DTSTART;VALUE=DATE:${day(x.from)}`, `DTEND;VALUE=DATE:${day(hrIso(hrDay(x.to) + 1))}`]), `SUMMARY:${txt(x.title)}`, ...(x.minutes ? [] : ["TRANSP:TRANSPARENT"]), "END:VEVENT"]), "END:VCALENDAR"].map(fold), ""].join("\r\n");
}
const hdOk: WfRes = { ok: true }, hdNo = (why: string): WfRes => ({ ok: false, why });
const hdDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && hrIso(hrDay(d)) === d;
const hdFold = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
/** The words of a sentence worth looking for: at least three letters, or any word where a script writes without spaces. */
export function hdWords(s: string): string[] {
  const f = hdFold(s), parts = typeof Intl !== "undefined" && "Segmenter" in Intl ? [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(f)].filter((x) => x.isWordLike).map((x) => x.segment) : f.split(/[^\p{L}\p{N}]+/u);
  return [...new Set(parts.filter((x) => [...x].length > (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(x) ? 1 : 2)))];
}
export const hdShare = (part: number, whole: number): number => whole > 0 ? Math.floor((part * 20000 + whole) / (2 * whole)) : 0;

export class LiveHrDesk {
  helps: HdHelp[] = []; questions: HdQuestion[] = []; news: HdNews[] = []; letters: HdLetter[] = []; things: HdThing[] = []; home: HdHome[] = []; plan: HdPlanLine[] = [];
  /** The organisation's own letter text by kind; the page's text counts until one is written. */
  models: Partial<Record<LetterKind, string>> = {};
  welcome = ""; private buddies: Record<string, string> = {}; private seen = new Map<string, Set<string>>(); private legalRef: Record<string, string> = {}; private n = 1000;
  constructor(readonly w: LiveWorkforce, private vault: HdVault, private payWords: HdPay) {}
  private next(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  private role(id: string): string { return this.w.user(id)?.role ?? "staff"; }
  private boss(id: string): boolean { return this.role(id) !== "staff"; }
  private country(person: string): string { return (this.w.placed(person) ?? this.w.lastPlace(person))?.country ?? ""; }
  /** HR for the person's country or the owner, never for themself. */
  cares(by: string, person: string): boolean { return by !== person && this.boss(by) && this.w.covers(by, this.country(person)); }
  private leads(by: string, person: string): boolean { return this.cares(by, person) || this.w.above(by, person); }
  private on(id: string): boolean { return !!this.w.placed(id); }
  private under(unit: string, top: string): boolean { let u: string | null = unit; for (let i = 0; u && i < 50; i++) { if (u === top) return true; u = this.w.unit(u)?.parent ?? null; } return false; }

  // ---- questions to HR ----------------------------------------------------------------------------------------------------------
  /** The answers everybody may read that fit a question best: a word in the title counts twice. */
  fitting(words: string): HdHelp[] {
    const ask = hdWords(words); if (!ask.length) return [];
    return this.helps.map((h) => { const t = hdFold(h.title), b = hdFold(h.words); return { h, n: ask.reduce((a, x) => a + (t.includes(x) ? 2 : b.includes(x) ? 1 : 0), 0) }; }).filter((x) => x.n > 1).sort((a, b) => b.n - a.n || a.h.title.localeCompare(b.h.title)).slice(0, HDK.help_shown).map((x) => x.h);
  }
  addHelp(title: string, words: string, by: string): WfRes {
    if (!this.boss(by)) return hdNo("wf_why_role"); if (!title.trim() || !words.trim()) return hdNo("lr_why_empty");
    const old = this.helps.find((h) => hdFold(h.title) === hdFold(title.trim())); if (old) { Object.assign(old, { words: words.trim(), by, day: this.w.today() }); return { ok: true, id: old.id }; }
    const id = this.next("ANS"); this.helps.push({ id, title: title.trim(), words: words.trim(), by, day: this.w.today() }); return { ok: true, id };
  }
  dropHelp(id: string, by: string): WfRes { if (!this.boss(by)) return hdNo("wf_why_role"); const h = this.helps.length; this.helps = this.helps.filter((x) => x.id !== id); return h === this.helps.length ? hdNo("wf_why_state") : hdOk; }
  ask(words: string, by: string): WfRes {
    if (!this.on(by)) return hdNo("lr_why_staff"); if (!words.trim()) return hdNo("lr_why_empty");
    const id = this.next("QST"); this.questions.push({ id, by, country: this.country(by), words: words.trim().slice(0, 2000), day: this.w.today(), answer: "", answeredBy: "", answered: "" }); return { ok: true, id };
  }
  /** Old questions leave by themselves. */
  private tidy(): void { const t = hrDay(this.w.today()); this.questions = this.questions.filter((q) => t - hrDay(q.day) <= HDK.question_keep_days); }
  toAnswer(viewer: string): HdQuestion[] { this.tidy(); return this.questions.filter((q) => !q.answer && q.by !== viewer && this.boss(viewer) && this.w.covers(viewer, q.country)); }
  mine(person: string): HdQuestion[] { this.tidy(); return this.questions.filter((q) => q.by === person).slice().reverse(); }
  answer(id: string, words: string, by: string): WfRes { const q = this.toAnswer(by).find((x) => x.id === id); if (!q) return hdNo("wf_why_state"); if (!words.trim()) return hdNo("lr_why_empty"); q.answer = words.trim(); q.answeredBy = by; q.answered = this.w.today(); return hdOk; }
  dropQuestion(id: string, by: string): WfRes { const q = this.questions.find((x) => x.id === id && x.by === by); if (!q) return hdNo("wf_why_own_only"); this.questions = this.questions.filter((x) => x !== q); return hdOk; }

  // ---- news ---------------------------------------------------------------------------------------------------------------------
  tell(o: { title: string; words: string; from: string; until: string; unit: string }, by: string): WfRes {
    if (!this.boss(by)) return hdNo("wf_why_role"); if (!o.title.trim() || !o.words.trim()) return hdNo("lr_why_empty"); if (!hdDayOk(o.from) || !hdDayOk(o.until) || o.until < o.from || o.until < this.w.today()) return hdNo("wf_why_day"); if (o.unit && !this.w.unit(o.unit)) return hdNo("wf_why_unit");
    const id = this.next("NEWS"); this.news.push({ id, title: o.title.trim(), words: o.words.trim(), from: o.from, until: o.until, unit: o.unit, countries: [...(this.w.user(by)?.countries ?? [])], by }); return { ok: true, id };
  }
  private reaches(n: HdNews, p: Placed): boolean { return (!n.unit || this.under(p.unit, n.unit)) && (!n.countries.length || n.countries.includes(p.country)); }
  /** What somebody on staff reads today, the newest first. */
  newsFor(person: string): (HdNews & { read: boolean })[] { const p = this.w.placed(person), t = this.w.today(); return p ? this.news.filter((n) => n.from <= t && t <= n.until && this.reaches(n, p)).map((n) => ({ ...n, read: !!this.seen.get(n.id)?.has(person) })).reverse() : []; }
  read(id: string, person: string): WfRes { if (!this.newsFor(person).some((n) => n.id === id)) return hdNo("wf_why_state"); const s = this.seen.get(id) ?? new Set<string>(); s.add(person); this.seen.set(id, s); return hdOk; }
  /** For HR and the owner: how many it reaches and how many have read it, never who; null for a small group. */
  newsSent(viewer: string): (HdNews & { reaches: number; readBy: number | null })[] {
    if (!this.boss(viewer)) return []; const all = [...this.w.placedOn(this.w.today()).values()];
    return this.news.filter((n) => this.mayNews(viewer, n)).map((n) => { const to = all.filter((p) => this.reaches(n, p)), s = this.seen.get(n.id); return { ...n, reaches: to.length, readBy: to.length < HDK.absence.min_group ? null : to.filter((p) => s?.has(p.id)).length }; }).reverse();
  }
  private mayNews(by: string, n: HdNews): boolean { const c = this.w.user(by)?.countries ?? []; return this.boss(by) && (!c.length || (n.countries.length > 0 && n.countries.every((x) => c.includes(x)))); }
  stopNews(id: string, by: string): WfRes { const n = this.news.find((x) => x.id === id); if (!n) return hdNo("wf_why_state"); if (!this.mayNews(by, n)) return hdNo("wf_why_role"); this.news = this.news.filter((x) => x !== n); this.seen.delete(id); return hdOk; }

  // ---- the name people use -----------------------------------------------------------------------------------------------------
  /** The legal name: the person, HR and the owner; "" when the name shown is the legal one. */
  legalName(viewer: string, person: string): string { const r = this.legalRef[person]; return r && (viewer === person || this.cares(viewer, person)) ? this.vault.get(r) : ""; }
  private legal(person: string): string { const r = this.legalRef[person]; return r ? this.vault.get(r) : this.w.person(person)?.name ?? ""; }
  /** The person chooses the name colleagues see. The name in the record until now becomes the legal name in the vault. */
  useName(name: string, by: string): WfRes {
    const e = this.w.person(by); if (!e || !this.on(by)) return hdNo("lr_why_self"); const v = displayNameTidy(name); if (displayNameProblem(v)) return hdNo("lr_why_shown_name");
    if (!this.legalRef[by]) { if (v === e.name) return hdOk; this.legalRef[by] = this.vault.put(e.name); }
    e.name = v; if (v === this.legal(by)) { this.vault.drop(this.legalRef[by]!); delete this.legalRef[by]; } this.w.renamed(); return hdOk;
  }
  /** HR puts the legal name right (after a correction the person asked for); the name shown stays the person's own choice. */
  setLegal(person: string, name: string, by: string): WfRes {
    if (!this.cares(by, person)) return hdNo("wf_why_role"); const e = this.w.person(person); if (!e) return hdNo("wf_why_person"); if (!name.trim()) return hdNo("crl_why_name");
    if (!this.legalRef[person]) { e.name = name.trim(); this.w.renamed(); return hdOk; } this.vault.drop(this.legalRef[person]!); this.legalRef[person] = this.vault.put(name.trim()); return hdOk;
  }

  // ---- letters ------------------------------------------------------------------------------------------------------------------
  setModel(kind: LetterKind, text: string, by: string): WfRes {
    if (!this.boss(by)) return hdNo("wf_why_role"); const bad = [...text.matchAll(/\{([^{}]*)\}/g)].some((m) => !(HDK.letter_words as readonly string[]).includes(m[1]!)); if (bad) return hdNo("lr_why_letter_word");
    if (text.trim()) this.models[kind] = text.trim(); else delete this.models[kind]; return hdOk;
  }
  /** The facts a letter may state, as the reader sees them. */
  facts(person: string, viewer: string, words: { kind: (k: string) => string }): Record<string, string> {
    const e = this.w.person(person), at = this.w.placed(person) ?? this.w.lastPlace(person); if (!e || !at) return {};
    return { name: this.legal(person), job: this.w.position(at.position)?.title ?? "", unit: this.w.unit(at.unit)?.name ?? "", kind: words.kind(e.kind), start: e.joined, end: this.w.leftOn(person) ?? "", pay: this.payWords(person, viewer), organisation: this.w.units.find((u) => !u.parent)?.name ?? "", today: this.w.today() };
  }
  askLetter(kind: LetterKind, by: string): WfRes {
    if (!(HDK.letter_ask as readonly string[]).includes(kind)) return hdNo("wf_why_kind"); if (!this.w.person(by)) return hdNo("lr_why_self"); if (this.letters.some((l) => l.person === by && l.kind === kind && l.state === "asked")) return hdNo("wf_why_twice");
    const id = this.next("LTR"); this.letters.push({ id, kind, person: by, day: this.w.today(), by, state: "asked", text: "", reason: "" }); return { ok: true, id };
  }
  /** Fills the model from the record. A fact the text needs and the record does not hold is named, never guessed. */
  makeLetter(o: { kind: LetterKind; person: string; model: string }, by: string, words: { kind: (k: string) => string }): WfRes & { missing?: string } {
    if (!this.w.person(o.person)) return hdNo("wf_why_person"); if (!this.cares(by, o.person)) return hdNo(by === o.person ? "wf_why_own" : "wf_why_role");
    const f = this.facts(o.person, by, words), text = this.models[o.kind] ?? o.model, need = new Set<string>([...(HDK.letters[o.kind] as readonly string[]), ...[...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!)]);
    const missing = [...need].find((k) => !f[k]); if (missing) return { ok: false, why: missing === "pay" ? "pay_why_no_pay" : missing === "end" ? "lr_why_no_last_day" : "lr_why_letter_fact", missing };
    const made = text.replace(/\{(\w+)\}/g, (_, k: string) => f[k] ?? ""), asked = this.letters.find((l) => l.person === o.person && l.kind === o.kind && l.state === "asked");
    if (asked) { Object.assign(asked, { state: "made", text: made, by, day: this.w.today() }); return { ok: true, id: asked.id }; }
    const id = this.next("LTR"); this.letters.push({ id, kind: o.kind, person: o.person, day: this.w.today(), by, state: "made", text: made, reason: "" }); return { ok: true, id };
  }
  refuseLetter(id: string, by: string, reason: string): WfRes { const l = this.letters.find((x) => x.id === id); if (!l || l.state !== "asked") return hdNo("wf_why_state"); if (!this.cares(by, l.person)) return hdNo("wf_why_role"); if (!reason.trim()) return hdNo("wf_why_reason"); l.state = "refused"; l.reason = reason.trim(); l.by = by; return hdOk; }
  /** A person sees their own (a contract too: it is theirs to read), HR and the owner those of the people they look after. */
  lettersFor(viewer: string): HdLetter[] { return this.letters.filter((l) => l.person === viewer || this.cares(viewer, l.person)).slice().reverse(); }

  letterHash(l: HdLetter): string { return shaHex(sha256(shaUtf8(JSON.stringify([l.id, l.kind, l.person, l.day, l.text])))); }
  /** The names a signing request carries: the person first, then whoever sends it; two people of one name are told apart by their staff number. */
  private signNames(l: HdLetter, sender: string): [string, string] { const a = this.legal(l.person); return [a, a.toLocaleLowerCase() === sender.toLocaleLowerCase() ? `${sender} (2)` : sender]; }
  sendToSign(id: string, by: string, sender: string, S: LiveSign): WfRes {
    const l = this.letters.find((x) => x.id === id); if (!l || l.state !== "made" || l.kind !== "contract") return hdNo("wf_why_state"); if (!this.cares(by, l.person)) return hdNo("wf_why_role"); const old = l.sign ? S.req(l.sign) : undefined; if (old && (S.open(old) || S.state(old) === "completed")) return hdNo("wf_why_twice");
    const r = S.request({ doc: l.id, version: 1, hash: this.letterHash(l), signers: this.signNames(l, sender), level: "simple", by: sender }); if (!r.ok) return hdNo(r.why!); l.sign = r.id!; l.sender = by; return hdOk;
  }
  /** Which signature a viewer may give now: "" when it is not their turn. */
  signsAs(l: HdLetter, viewer: string, S: LiveSign): string { const r = l.sign ? S.req(l.sign) : undefined; if (!r) return ""; const next = S.next(r)[0] ?? ""; return next && ((next === r.signers[0] && viewer === l.person) || (next === r.signers[1] && viewer === l.sender)) ? next : ""; }
  /** Signed on the letter as it was read; when both have signed, the step "Contract signed" is done. */
  signLetter(id: string, by: string, S: LiveSign): WfRes {
    const l = this.letters.find((x) => x.id === id), who = l ? this.signsAs(l, by, S) : ""; if (!l || !who) return hdNo("sg_why_not_yours"); const h = this.letterHash(l); S.see(l.sign!, who, h); const r = S.sign(l.sign!, who, h); if (!r.ok) return hdNo(r.why!);
    if (S.complete(l.sign!, h) && l.sender) this.w.joiningStep(l.person, "contract_signed", l.sender); return hdOk;
  }

  // ---- questions to people who leave --------------------------------------------------------------------------------------------
  exit: { survey: string; place: string } | null = null;
  setExit(survey: string, place: string, by: string): WfRes { if (!this.boss(by)) return hdNo("wf_why_role"); if (!survey || !place) return hdNo("lr_why_empty"); this.exit = { survey, place }; return hdOk; }
  /** Somebody whose last day is entered and who has not answered yet. */
  mayExit(person: string, done: readonly string[]): boolean { return this.on(person) && !!this.w.leftOn(person) && !done.includes("exit_interview"); }
  answerExit(o: { lang: string; score: number; comment: string }, by: string, door: HdExitDoor, done: readonly string[], mark: (person: string) => void): WfRes { if (!this.exit || !this.mayExit(by, done)) return hdNo("lr_why_exit"); const r = door.answer(this.exit.survey, this.exit.place, o.lang, o.score, o.comment); if (!r.ok) return hdNo("wf_why_state"); mark(by); return hdOk; }

  /** A person's own coming days as calendar entries: approved leave and days at home, in the words handed in. */
  dates(person: string, leave: string, home: string): HdDate[] { const t = this.w.today(); return [...this.w.leave.filter((q) => q.person === person && q.state === "approved" && q.to >= t).map((q) => ({ ref: q.id, title: leave, from: q.from, to: q.to, ...(q.minutes ? { start: q.start!, minutes: q.minutes } : {}) })), ...this.home.filter((h) => h.person === person && h.state === "approved" && h.to >= t).map((h) => ({ ref: h.id, title: home, from: h.from, to: h.to }))].sort((a, b) => (a.from < b.from ? -1 : 1)); }

  // ---- things given to people --------------------------------------------------------------------------------------------------
  give(o: { name: string; number: string; person: string; day: string }, by: string): WfRes {
    if (!this.on(o.person)) return hdNo("wf_why_not_on_staff"); if (!this.leads(by, o.person)) return hdNo("wf_why_scope"); if (!o.name.trim()) return hdNo("wf_why_name"); if (!hdDayOk(o.day) || o.day > this.w.today()) return hdNo("wf_why_day");
    const num = o.number.trim(); if (num && this.things.some((x) => !x.end && hdFold(x.number) === hdFold(num) && hdFold(x.name) === hdFold(o.name.trim()))) return hdNo("lr_why_thing_out");
    const id = this.next("THG"); this.things.push({ id, name: o.name.trim(), number: num, person: o.person, given: o.day, by, got: false, end: "", ended: "", note: "" }); return { ok: true, id };
  }
  gotThing(id: string, by: string): WfRes { const x = this.things.find((y) => y.id === id); if (!x || x.end || x.got) return hdNo("wf_why_state"); if (x.person !== by) return hdNo("wf_why_own_only"); x.got = true; return hdOk; }
  endThing(id: string, end: "back" | "lost", by: string, note = ""): WfRes { const x = this.things.find((y) => y.id === id); if (!x || x.end) return hdNo("wf_why_state"); if (!this.leads(by, x.person)) return hdNo("wf_why_scope"); if (end === "lost" && !note.trim()) return hdNo("wf_why_reason"); x.end = end; x.ended = this.w.today(); x.note = note.trim(); return hdOk; }
  thingsFor(viewer: string): HdThing[] { return this.things.filter((x) => x.person === viewer || this.leads(viewer, x.person)).slice().sort((a, b) => (a.end ? 1 : 0) - (b.end ? 1 : 0) || (a.given < b.given ? 1 : -1)); }
  out(person: string): number { return this.things.filter((x) => x.person === person && !x.end).length; }

  // ---- the welcome of somebody new ---------------------------------------------------------------------------------------------
  setWelcome(words: string, by: string): WfRes { if (!this.boss(by)) return hdNo("wf_why_role"); this.welcome = words.trim(); return hdOk; }
  buddy(person: string): string { const b = this.buddies[person] ?? ""; return b && this.on(b) ? b : ""; }
  setBuddy(person: string, to: string, by: string): WfRes { if (!this.leads(by, person)) return hdNo("wf_why_scope"); if (!to) { delete this.buddies[person]; return hdOk; } if (!this.on(to) || to === person) return hdNo("wf_why_person"); this.buddies[person] = to; return hdOk; }
  addPlan(o: { person: string; day: string; words: string }, by: string): WfRes { if (!this.w.person(o.person)) return hdNo("wf_why_person"); if (!this.leads(by, o.person)) return hdNo("wf_why_scope"); if (!hdDayOk(o.day) || o.day < this.w.person(o.person)!.joined) return hdNo("wf_why_day"); if (!o.words.trim()) return hdNo("lr_why_empty"); const id = this.next("DAY"); this.plan.push({ id, person: o.person, day: o.day, words: o.words.trim(), by }); return { ok: true, id }; }
  dropPlan(id: string, by: string): WfRes { const x = this.plan.find((y) => y.id === id); if (!x) return hdNo("wf_why_state"); if (!this.leads(by, x.person)) return hdNo("wf_why_scope"); this.plan = this.plan.filter((y) => y !== x); return hdOk; }
  planOf(person: string, viewer: string): HdPlanLine[] { return viewer === person || this.leads(viewer, person) ? this.plan.filter((x) => x.person === person).sort((a, b) => (a.day < b.day ? -1 : 1)) : []; }

  // ---- days at home ------------------------------------------------------------------------------------------------------------
  askHome(from: string, to: string, by: string): WfRes {
    if (!hdDayOk(from) || !hdDayOk(to) || to < from || from < this.w.today()) return hdNo("wf_why_day"); if (hrDay(to) - hrDay(from) >= HDK.home_most_days) return hdNo("lr_why_days"); if (!this.w.placed(by, from) || !this.w.placed(by, to)) return hdNo("wf_why_not_on_staff");
    if (this.home.some((h) => h.person === by && (h.state === "asked" || h.state === "approved") && h.from <= to && from <= h.to)) return hdNo("wf_why_overlap");
    const id = this.next("HOME"); this.home.push({ id, person: by, from, to, state: "asked", by: "", reason: "" }); return { ok: true, id };
  }
  mayHome(id: string, by: string): boolean { const h = this.home.find((x) => x.id === id); return !!h && by !== h.person && (this.leads(by, h.person) || this.w.standsFor(by, h.person, h.from)); }
  answerHome(id: string, yes: boolean, by: string, reason = ""): WfRes { const h = this.home.find((x) => x.id === id); if (!h || h.state !== "asked") return hdNo("wf_why_state"); if (!this.mayHome(id, by)) return hdNo(by === h.person ? "wf_why_own" : "wf_why_approver"); if (!yes && !reason.trim()) return hdNo("wf_why_reason"); h.state = yes ? "approved" : "declined"; h.by = by; h.reason = reason.trim(); return hdOk; }
  cancelHome(id: string, by: string): WfRes { const h = this.home.find((x) => x.id === id); if (!h || (h.state !== "asked" && h.state !== "approved") || h.to < this.w.today()) return hdNo("wf_why_state"); if (by !== h.person) return hdNo("wf_why_own_only"); h.state = "cancelled"; return hdOk; }
  /** Coming days at home of the person's own unit and of the people a viewer looks after. */
  homeFor(viewer: string): HdHome[] { const t = this.w.today(), own = this.w.placed(viewer)?.unit; return this.home.filter((h) => h.to >= t && (h.person === viewer || this.leads(viewer, h.person) || this.mayHome(h.id, viewer) || (h.state === "approved" && !!own && this.w.placed(h.person)?.unit === own))).sort((a, b) => (a.from < b.from ? -1 : 1)); }

  // ---- numbers -----------------------------------------------------------------------------------------------------------------
  /** Joiners, leavers, moves, turnover and absence between two days, for the people a viewer may see: a line for everybody and one for each unit or
   *  country. A group below the smallest one hides its figures. */
  numbers(viewer: string, from: string, to: string, by: "unit" | "country"): { rows: HdRow[]; all: HdRow | null } | WfRes {
    if (!hdDayOk(from) || !hdDayOk(to) || to < from || hrDay(to) - hrDay(from) >= HDK.absence.most_days) return hdNo("lr_why_year"); if (!this.boss(viewer) && !this.w.scope(viewer).some((p) => this.w.above(viewer, p.id))) return hdNo("wf_why_role");
    const before = hrIso(hrDay(from) - 1), sees = (p: Placed, day: string): boolean => p.id !== viewer && this.w.inScope(viewer, p.id, day), key = (p: Placed): string => by === "unit" ? p.unit : p.country;
    type Sum = { start: number; end: number; joined: number; left: number; due: number; holiday: number; other: number };
    const sums = new Map<string, Sum>(), at = (k: string): Sum => { let s = sums.get(k); if (!s) { s = { start: 0, end: 0, joined: 0, left: 0, due: 0, holiday: 0, other: 0 }; sums.set(k, s); } return s; };
    for (const p of this.w.placedOn(before).values()) if (sees(p, before)) at(key(p)).start++;
    for (const p of this.w.placedOn(to).values()) if (sees(p, to)) at(key(p)).end++;
    const work = new Map<string, boolean>(), leave = new Map<string, { from: string; to: string; kind: string; id: string }[]>();
    for (const q of this.w.leave) if (q.state === "approved" && q.from <= to && q.to >= from) leave.set(q.person, [...(leave.get(q.person) ?? []), q]);
    let prev = this.w.placedOn(before);
    for (let n = hrDay(from); n <= hrDay(to); n++) {
      const day = hrIso(n), today = this.w.placedOn(day), last = hrIso(n - 1);
      for (const p of today.values()) {
        if (!sees(p, day)) continue; const s = at(key(p)); if (!prev.has(p.id)) s.joined++;
        const pol = this.w.policyFor(p.id, day), wk = `${pol?.id ?? ""}|${day}`; if (!work.has(wk)) work.set(wk, !!pol && this.w.workingDays(pol, day, day) > 0); if (!work.get(wk)) continue;
        s.due += 2; if (p.away) { s.other += 2; continue; }
        const q = leave.get(p.id)?.find((x) => x.from <= day && day <= x.to); if (!q) continue;
        const half = this.w.halfIn(this.w.leave.find((x) => x.id === q.id)!, day, day); if ((HDK.absence.holiday as readonly string[]).includes(q.kind)) s.holiday += half; else s.other += half;
      }
      for (const p of prev.values()) if (!today.has(p.id) && sees(p, last)) at(key(p)).left++;
      prev = today;
    }
    const size = (s: Sum): number => Math.min(s.start || s.end, s.end || s.start), small = (s: Sum): boolean => size(s) < HDK.absence.min_group;
    const ids = [...sums.keys()], hide = new Set(ids.filter((k) => small(sums.get(k)!))); 
    // what is hidden must not come out by taking the shown lines from the total: hide the next smallest until enough people are hidden together
    for (const k of ids.filter((x) => !hide.has(x)).sort((a, b) => size(sums.get(a)!) - size(sums.get(b)!))) { if (!hide.size || (hide.size > 1 && [...hide].reduce((n, x) => n + size(sums.get(x)!), 0) >= HDK.absence.min_group)) break; hide.add(k); }
    const row = (id: string, name: string, s: Sum, off: boolean): HdRow => off ? { id, name, start: s.start, end: s.end, joined: null, left: null, moved: null, turnover: null, holiday: null, other: null }
      : { id, name, start: s.start, end: s.end, joined: s.joined, left: s.left, moved: s.end - s.start - s.joined + s.left, turnover: hdShare(s.left * 2, s.start + s.end), holiday: hdShare(s.holiday, s.due), other: hdShare(s.other, s.due) };
    const total: Sum = { start: 0, end: 0, joined: 0, left: 0, due: 0, holiday: 0, other: 0 }; for (const s of sums.values()) for (const k of Object.keys(total) as (keyof Sum)[]) total[k] += s[k];
    return { rows: ids.sort().map((k) => row(k, by === "unit" ? this.w.unit(k)?.name ?? k : k, sums.get(k)!, hide.has(k))), all: ids.length ? row("", "", total, small(total)) : null };
  }
}
