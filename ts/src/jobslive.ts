/** LynkJobs, the hiring side (build section 8B; blueprint 69.8; rules in catalog/jobs.v1.json): jobs, applications, interviews, scores,
 *  offers, answers and figures. It works on its own: LynkHR, LynkFiles, LynkSafety and the licensed partners are doors handed in.
 *  A named person decides every step; nothing here refuses, ranks or hires anybody by itself. Whole minor units and whole days only. */
import { ciContact } from "./contactin.js";
import { JOBS } from "./jobs.generated.js";

const JR = JOBS;
export type JbRole = (typeof JR.roles)[number];
export type JbKind = (typeof JR.job.kinds)[number];
export type JbStage = (typeof JR.apply.stages)[number];
export type JbEnd = (typeof JR.apply.ends)[number];
export type JbReason = (typeof JR.apply.reasons)[number];
export type JbPer = (typeof JR.job.pay_per)[number];
export type JbState = (typeof JR.job.states)[number];
export interface JbRes { ok: boolean; why?: string; id?: string; n?: number }
export interface JbStaff { id: string; name: string; role: JbRole; org: string }
export interface JbPay { min: number; max: number; currency: string; per: JbPer }
/** A business that hires. checked is written only from LynkCheck's answer. licence: countries a recruiter for work abroad is licensed in. */
export interface JbOrg { id: string; name: string; country: string; agency: boolean; checked: boolean; answerDays: number; licences: string[] }
export interface JbAsk { id: string; kind: (typeof JR.job.question_kinds)[number]; text: string; choices?: string[]; must?: string }
export interface JbSpot { lat: number; lon: number }
export interface JbDraft {
  title: string; words: string; kind: JbKind; where: (typeof JR.job.where)[number]; country: string; town: string; spot: JbSpot | null; pay: JbPay; must: string[]; nice: string[]; langs: string[];
  hours: number | null; start: string | null; asks: JbAsk[]; criteria: string[]; blind: boolean; free: boolean; places: number; last: string; staffFirst: string | null; client: string | null;
  abroad: { from: string; says: Record<string, string>; lang: string } | null; permit: boolean; access: string[]; featuredTo?: string | null;
}
export interface JbJob extends JbDraft { id: string; org: string; by: string; ok: string | null; state: JbState; opened: string | null; ended: string | null; looked: string | null }
/** Work or school the person wrote down themself; what somebody confirmed stands in the work passport. */
export interface JbPast { kind: (typeof JR.apply.past_kinds)[number]; what: string; where: string; from: string; to: string | null; words: string }
/** A CV file: its bytes are kept and looked at by LynkFiles, here only what it is called. */
export interface JbFile { name: string; size: number; ref: string }
export type JbLevel = (typeof JR.seeker.levels)[number];
/** A piece of somebody's own work, as others see it; pics are the picture records. */
export interface JbShown { what: string; words: string; link: string; pics: string[] }
export interface JbShares { name: string; photo?: boolean; school?: string; skills: string[]; proved: string[]; langs: string[]; note: string; /** For this job only. */ letter?: string; file?: JbFile; past?: JbPast[]; /** How well each language is spoken, where the person said it. */ speak?: Record<string, JbLevel>; /** Pieces of their own work. */ shown?: JbShown[]; /** What people the person named wrote about them, with their yes. */ refs?: { name: string; how: string; words: string }[] }
export interface JbLog { at: string; by: string; stage: JbStage | JbEnd; reason?: JbReason; words?: string }
export interface JbApp {
  id: string; job: string; person: string; day: string; way: (typeof JR.apply.ways)[number]; agency: string | null; gave: JbShares; answers: Record<string, string>; stage: JbStage; end: JbEnd | null; reason: JbReason | null; words: string;
  log: JbLog[]; due: string; answered: string | null; second: { day: string; by: string | null; kept: boolean | null } | null; pool: string | null; gone: boolean; shown: boolean;
}
export interface JbMeet { id: string; app: string; panel: string[]; times: { from: number; to: number }[]; picked: number | null; off: boolean; /** Where people meet, and the address when it is in person. */ how?: (typeof JR.team.meet_ways)[number]; place?: string; /** The person asks for other times, in their words. */ asked?: string }
export interface JbOffer { id: string; app: string; amount: number; start: string; by: string; ok: string | null; state: (typeof JR.offer.states)[number]; until: string; share: boolean; /** What the person asks to change; kept: the business keeps the offer as it is. */ asked?: { amount: number | null; start: string | null; words: string; day: string; kept: boolean } }
/** What a plan holds; the numbers come from services/billing.py. null: no limit. */
export interface JbPlan { openJobs: number | null; contacts: number | null }

const jbNo = (why: string): JbRes => ({ ok: false, why }), JB_DAY = 86_400_000;
export const jbMs = (d: string): number => Date.parse(`${d}T00:00:00Z`);
export const jbDayOk = (d: string): boolean => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(jbMs(d)) && new Date(jbMs(d)).toISOString().slice(0, 10) === d;
export const jbAdd = (d: string, n: number): string => new Date(jbMs(d) + n * JB_DAY).toISOString().slice(0, 10);
export const jbDays = (a: string, b: string): number => Math.round((jbMs(b) - jbMs(a)) / JB_DAY);
export const jbWhole = (n: number, min = 0): boolean => Number.isSafeInteger(n) && n >= min;
export const jbIsIn = (l: readonly string[], x: string): boolean => l.includes(x);
const jbIn = jbIsIn;
/** Skills are compared without capitals, accents or double spaces; what a person typed stays as typed. */
export const jbKey = (s: string): string => s.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
export const jbContact = ciContact;
/** What is wrong with the work and school a person wrote down, or null. */
export function jbPastBad(l: readonly JbPast[]): string | null { return l.length > JR.apply.past_most || l.some((x) => !jbIn(JR.apply.past_kinds, x.kind) || !x.what.trim() || !jbDayOk(x.from) || (x.to !== null && (!jbDayOk(x.to) || x.to < x.from))) ? "past" : l.some((x) => [x.what, x.where, x.words].some((w) => jbContact(w) !== null)) ? "contact" : null; }
/** A CV file is one of the kinds in the register and no bigger than allowed. */
export const jbCvOk = (f: JbFile): boolean => jbIn(JR.apply.cv.types, f.name.split(".").at(-1)!.toLowerCase()) && f.name.includes(".") && jbWhole(f.size, 1) && f.size <= JR.apply.cv.mb * 1_048_576 && !!f.ref;
/** Half of the numbers are below it; between two middle ones, the lower half-way rounded half up. */
export function jbMiddle(l: readonly number[]): number | null { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : Math.floor((s[m - 1]! + s[m]! + 1) / 2); }

export class LiveJobs {
  orgs: JbOrg[] = []; jobs: JbJob[] = []; apps: JbApp[] = []; meets: JbMeet[] = []; offers: JbOffer[] = [];
  scored: { app: string; who: string; marks: number[] }[] = []; ties: { app: string; who: string }[] = [];
  private n = 0;
  /** now: seconds. told: hands a line to the person's own way of hearing. hired: LynkHR's door, only with the person's yes. */
  constructor(public staff: JbStaff[], readonly now: () => number, public plan: (org: string) => JbPlan = () => ({ openJobs: null, contacts: null }),
    public told: (person: string, what: string, job: string) => void = () => undefined, public hired: (o: JbOffer, a: JbApp, j: JbJob) => void = () => undefined) {}
  today(): string { return new Date(this.now() * 1000).toISOString().slice(0, 10); }
  next(p: string): string { return `${p}${++this.n}`; }
  org(id: string): JbOrg | undefined { return this.orgs.find((o) => o.id === id); }
  job(id: string): JbJob | undefined { return this.jobs.find((j) => j.id === id); }
  app(id: string): JbApp | undefined { return this.apps.find((a) => a.id === id); }
  may(by: string, org: string, roles: readonly string[]): boolean { const s = this.staff.find((x) => x.id === by); return !!s && s.org === org && roles.includes(s.role); }
  private alone(org: string): boolean { return this.staff.filter((s) => s.org === org && jbIn(JR.job.write, s.role)).length === 1; }

  // ---- businesses ----
  addOrg(o: { id: string; name: string; country: string; agency?: boolean; answerDays?: number }): JbRes {
    if (!o.name.trim() || !/^[A-Z]{2}$/.test(o.country)) return jbNo("name"); if (this.org(o.id)) return jbNo("twice");
    const d = o.answerDays ?? JR.apply.answer_days; if (!jbWhole(d, 1) || d > JR.apply.answer_most) return jbNo("days");
    this.orgs.push({ id: o.id, name: o.name.trim(), country: o.country, agency: o.agency ?? false, checked: false, answerDays: d, licences: [] }); return { ok: true, id: o.id };
  }
  /** Written only from the answer of LynkCheck or of the person at LynkOmni who checked it. */
  setChecked(org: string, yes: boolean, licences: string[] = []): void { const o = this.org(org); if (o) { o.checked = yes; o.licences = [...licences]; } }

  // ---- jobs ----
  /** What is still wrong with a job, one word for each thing, so the person sees all of it at once. */
  problems(org: string, d: JbDraft): string[] {
    const out: string[] = [], o = this.org(org), p = d.pay, J = JR.job; if (!o) return ["business"];
    if (!d.title.trim()) out.push("title"); if (!d.words.trim()) out.push("words"); if (!jbIn(J.kinds, d.kind)) out.push("kind"); if (!jbIn(J.where, d.where)) out.push("where");
    if (!/^[A-Z]{2}$/.test(d.country) || (d.where !== "remote" && !d.town.trim())) out.push("place");
    if (p.per === "none") { if (d.kind !== "volunteer") out.push("pay"); } else if (!/^[A-Z]{3}$/.test(p.currency) || !jbIn(J.pay_per, p.per) || !jbWhole(p.min, 1) || !jbWhole(p.max, 1) || p.max < p.min) out.push("pay");
    if (!d.free) out.push("free"); if (!jbWhole(d.places, 1) || d.places > J.openings_most) out.push("places");
    if (!jbDayOk(d.last) || d.last < this.today() || jbDays(this.today(), d.last) > J.longest_days) out.push("last");
    if (d.start !== null && !jbDayOk(d.start)) out.push("start"); if (d.staffFirst !== null && (!jbDayOk(d.staffFirst) || d.staffFirst >= d.last)) out.push("staff_first");
    if (d.must.length + d.nice.length > J.skills_most || new Set([...d.must, ...d.nice].map(jbKey)).size !== d.must.length + d.nice.length) out.push("skills");
    if (d.asks.length > J.questions_most || new Set(d.asks.map((q) => q.id)).size !== d.asks.length || d.asks.some((q) => !q.text.trim() || !jbIn(J.question_kinds, q.kind) || (q.kind === "choice" && (q.choices?.length ?? 0) < 2))) out.push("questions");
    if (d.asks.some((q) => jbIn(J.never_ask, q.id))) out.push("never_ask");
    if (d.criteria.length > JR.interview.criteria_most) out.push("criteria"); if (new Set(d.access).size !== d.access.length || d.access.some((x) => !jbIn(J.access, x))) out.push("access");
    if ([d.title, d.words, d.town, ...d.must, ...d.nice, ...d.asks.map((q) => q.text)].some((x) => jbContact(x) !== null)) out.push("contact");
    if (d.client !== null && !o.agency) out.push("client"); if (o.agency && !d.client?.trim()) out.push("client");
    if (d.abroad) { if (!o.licences.includes(d.country) || !o.licences.includes(d.abroad.from)) out.push("licence"); if (JR.abroad.must_say.some((k) => !d.abroad!.says[k]?.trim())) out.push("abroad"); }
    return out;
  }
  write(by: string, org: string, d: JbDraft, id: string | null = null): JbRes {
    if (!this.may(by, org, JR.job.write)) return jbNo("not_allowed"); const bad = this.problems(org, d)[0]; if (bad) return jbNo(bad);
    if (id !== null) { const j = this.job(id); if (!j || j.org !== org || !(j.state === "draft" || j.state === "waiting")) return jbNo("open_already"); Object.assign(j, structuredClone(d), { by, ok: null, state: "draft" }); return { ok: true, id }; }
    const x = this.next("j"); this.jobs.push({ ...structuredClone(d), id: x, org, by, ok: null, state: "draft", opened: null, ended: null, looked: null }); return { ok: true, id: x };
  }
  /** After it is open only its words, its last day and more places may change; what is asked, the pay and what is judged stay as people read them. */
  change(by: string, id: string, c: { words?: string; last?: string; places?: number }): JbRes {
    const j = this.job(id); if (!j || !this.may(by, j.org, JR.job.approve)) return jbNo("not_allowed"); if (j.state !== "open" && j.state !== "paused") return jbNo("not_open");
    const d = { ...j, ...c }; if (d.places < j.places) return jbNo("places"); const bad = this.problems(j.org, d)[0]; if (bad) return jbNo(bad); Object.assign(j, c); return { ok: true, id };
  }
  openNow(org: string): number { return this.jobs.filter((j) => j.org === org && (j.state === "open" || j.state === "paused" || j.state === "waiting")).length; }
  /** An owner or a manager who did not write it opens it. A business not checked yet waits for a person at LynkOmni first. */
  open(by: string, id: string): JbRes {
    const j = this.job(id); if (!j || !this.may(by, j.org, JR.job.approve)) return jbNo("not_allowed"); if (j.state !== "draft") return jbNo("not_draft");
    if (j.by === by && !this.alone(j.org)) return jbNo("own_work"); const o = this.org(j.org)!, bad = this.problems(j.org, j)[0]; if (bad) return jbNo(bad);
    const most = this.plan(j.org).openJobs, held = this.openNow(j.org); if (!o.checked && held >= JR.job.unverified_open) return jbNo("not_checked"); if (most !== null && held >= most) return jbNo("plan");
    j.ok = by; if (!o.checked) { j.state = "waiting"; return { ok: true, id, n: 0 }; } j.state = "open"; j.opened = this.today(); return { ok: true, id, n: 1 };
  }
  /** The answer of a person at LynkOmni about a job of a business that is not checked yet. */
  looked(id: string, who: string, yes: boolean): JbRes { const j = this.job(id); if (!j || j.state !== "waiting") return jbNo("not_waiting"); j.looked = who; j.state = yes ? "open" : "removed"; if (yes) j.opened = this.today(); else j.ended = this.today(); return { ok: true, id }; }
  pause(by: string, id: string, on: boolean): JbRes { const j = this.job(id); if (!j || !this.may(by, j.org, JR.job.approve)) return jbNo("not_allowed"); if (j.state !== (on ? "open" : "paused")) return jbNo("not_open"); j.state = on ? "paused" : "open"; return { ok: true, id }; }
  /** Those still waiting for an answer in a job. */
  waiting(id: string): JbApp[] { return this.apps.filter((a) => a.job === id && !a.end && a.stage !== "hired"); }
  /** A job ends only when everybody has an answer. */
  close(by: string, id: string): JbRes {
    const j = this.job(id); if (!j || !this.may(by, j.org, JR.job.approve)) return jbNo("not_allowed"); if (!["open", "paused", "filled"].includes(j.state)) return jbNo("not_open"); const n = this.waiting(id).length; if (n) return { ok: false, why: "answers", n };
    j.state = j.state === "filled" ? "filled" : "closed"; j.ended = this.today(); return { ok: true, id };
  }
  /** LynkSafety's decision: the job goes at once and everybody who applied is told it ended. */
  remove(id: string, who: string): JbRes { const j = this.job(id); if (!j || j.state === "removed") return jbNo("not_open"); for (const a of this.waiting(id)) this.finish(a, who, "job_ended", null, ""); j.state = "removed"; j.ended = this.today(); return { ok: true, id }; }
  /** Once a day: a job past its last day takes no more people. It counts as closed once everybody has an answer. Offers past their day end. Old details go. */
  tidy(): { ended: string[]; late: string[]; gone: number } {
    const t = this.today(), ended: string[] = []; let gone = 0;
    for (const o of this.offers) if ((o.state === "made" || o.state === "approved") && o.until < t) o.state = "expired";
    for (const j of this.jobs) if ((j.state === "open" || j.state === "paused") && j.last < t && !this.waiting(j.id).length) { j.state = "closed"; j.ended = t; ended.push(j.id); }
    for (const a of this.apps) if (!a.gone && a.end && !(a.pool && a.pool >= t) && jbDays(a.log.at(-1)!.at, t) >= JR.apply.keep_days) { a.gave = { name: "", skills: [], proved: [], langs: [], note: "" }; a.answers = {}; a.words = ""; for (const l of a.log) delete l.words; this.scored = this.scored.filter((s) => s.app !== a.id); a.gone = true; gone++; }
    return { ended, late: this.apps.filter((a) => a.answered === null && !a.end && a.due < t).map((a) => a.id), gone };
  }

  // ---- applying ----
  /** Why somebody cannot apply now, or null. */
  shut(person: string, id: string, staffOf: string | null = null): string | null {
    const j = this.job(id), t = this.today(); if (!j || j.state !== "open" || j.last < t) return "closed"; if (j.staffFirst && t <= j.staffFirst && staffOf !== j.org) return "staff_first";
    if (this.apps.some((a) => a.job === id && a.person === person && a.end !== "withdrawn")) return "twice"; return null;
  }
  apply(person: string | null, id: string, gave: JbShares, answers: Record<string, string>, d: { way?: JbApp["way"]; agency?: string | null; staffOf?: string | null; readAbroad?: string | null } = {}): JbRes {
    if (!person) return jbNo("sign_in"); const shut = this.shut(person, id, d.staffOf ?? null); if (shut) return jbNo(shut); const j = this.job(id)!;
    if (!gave.name.trim()) return jbNo("name"); if (gave.letter !== undefined && [...gave.letter].length > JR.apply.letter_most) return jbNo("long"); if (gave.letter !== undefined && jbContact(gave.letter) !== null) return jbNo("contact"); if (gave.file && !jbCvOk(gave.file)) return jbNo("file"); const past = jbPastBad(gave.past ?? []); if (past) return jbNo(past); if (j.abroad && d.readAbroad !== j.abroad.lang) return jbNo("read_abroad");
    for (const q of j.asks) { const v = (answers[q.id] ?? "").trim(); if (!v) return jbNo("question"); if (q.kind === "yes_no" && v !== "yes" && v !== "no") return jbNo("question"); if (q.kind === "choice" && !q.choices!.includes(v)) return jbNo("question"); if (q.kind === "number" && !/^\d{1,9}$/.test(v)) return jbNo("question"); }
    const t = this.today(), x = this.next("a"), o = this.org(j.org)!;
    this.apps.push({ id: x, job: id, person, day: t, way: d.way ?? "web", agency: d.agency ?? null, gave: structuredClone(gave), answers: Object.fromEntries(j.asks.map((q) => [q.id, answers[q.id]!.trim()])), stage: "sent", end: null, reason: null, words: "", log: [{ at: t, by: person, stage: "sent" }], due: jbAdd(t, o.answerDays), answered: null, second: null, pool: null, gone: false, shown: !j.blind });
    return { ok: true, id: x };
  }
  /** What the employer sees. With blind hiring the name, the picture, the school, a CV file and references wait for a named person's shortlist; the person's id is never given. */
  view(by: string, id: string): (Omit<JbApp, "person" | "gave"> & { gave: Partial<JbShares>; before: number }) | null {
    const a = this.app(id), j = a && this.job(a.job); if (!a || !j || !this.may(by, j.org, JR.roles)) return null; if (this.staff.find((s) => s.id === by)!.role === "interviewer" && !this.meets.some((m) => m.app === id && !m.off && m.panel.includes(by))) return null;
    const { person, gave, ...rest } = structuredClone(a), g: Partial<JbShares> = gave; for (const l of rest.log) if (l.by === person) l.by = ""; if (!a.shown) { delete g.name; delete g.photo; delete g.school; delete g.file; delete g.refs; delete g.shown; for (const x of g.past ?? []) if (x.kind === "school") x.where = ""; }
    return { ...rest, gave: g, before: this.apps.filter((x) => x.person === person && x.id !== id && !x.gone && x.day <= a.day && this.job(x.job)?.org === j.org).length };
  }
  /** Which must-haves and which asked answers do not fit, for the person who decides. It never moves anybody. */
  misses(id: string): { skills: string[]; asks: string[] } {
    const a = this.app(id)!, j = this.job(a.job)!, has = new Set(a.gave.skills.map(jbKey)); return { skills: j.must.filter((s) => !has.has(jbKey(s))), asks: j.asks.filter((q) => q.must !== undefined && (q.kind === "number" ? Number(a.answers[q.id]) < Number(q.must) : a.answers[q.id] !== q.must)).map((q) => q.id) };
  }
  /** Signs worth a look, never an accusation: the same long words as somebody else in this job, the same long answers, or many applications to this one business in a day. */
  signs(id: string): (typeof JR.signs.kinds)[number][] {
    const a = this.app(id)!, j = this.job(a.job)!, G = JR.signs, out: (typeof G.kinds)[number][] = [], others = this.apps.filter((x) => x.job === a.job && x.person !== a.person && !x.gone), long = (s: string): boolean => [...s].length >= G.same_least;
    const typed = (x: JbApp): string => jbKey(j.asks.filter((q) => q.kind === "text").map((q) => x.answers[q.id] ?? "").join(" ")), words = jbKey(a.gave.note), mine = typed(a);
    if (a.gone) return out; if (long(words) && others.some((x) => jbKey(x.gave.note) === words)) out.push("same_words"); if (long(mine) && others.some((x) => typed(x) === mine)) out.push("same_answers");
    if (this.apps.filter((x) => x.person === a.person && x.day === a.day && this.job(x.job)?.org === j.org).length >= G.many_a_day) out.push("many_here"); return out;
  }
  private finish(a: JbApp, by: string, end: JbEnd, reason: JbReason | null, words: string): void {
    const t = this.today(); a.end = end; a.reason = reason; a.words = words.trim(); a.answered ??= end === "withdrawn" ? null : t; a.log.push({ at: t, by, stage: end, ...(reason ? { reason } : {}), ...(words.trim() ? { words: words.trim() } : {}) });
    for (const m of this.meets) if (m.app === a.id && !m.off && (m.picked === null || m.times[m.picked]!.from > this.now())) m.off = true; for (const o of this.offers) if (o.app === a.id && (o.state === "made" || o.state === "approved")) o.state = "withdrawn";
    if (end !== "withdrawn") this.told(a.person, end, a.job);
  }
  withdraw(person: string, id: string): JbRes { const a = this.app(id); if (!a || a.person !== person) return jbNo("not_yours"); if (a.end || a.stage === "hired") return jbNo("ended"); this.finish(a, person, "withdrawn", null, ""); return { ok: true, id }; }
  /** One stage forward by a named person. An interview needs what is judged; an offer needs every score; hired comes only from the person's yes. */
  move(by: string, id: string, to: JbStage): JbRes {
    const a = this.app(id), j = a && this.job(a.job); if (!a || !j || !this.may(by, j.org, JR.apply.decide)) return jbNo("not_allowed"); if (this.staff.find((s) => s.id === by)?.id === a.person) return jbNo("own_work"); if (a.end) return jbNo("ended");
    const S = JR.apply.stages, k = S.indexOf(to); if (k !== S.indexOf(a.stage) + 1 && !(to === "shortlisted" && a.stage === "sent") && !(to === "offer" && a.stage === "shortlisted" && !j.criteria.length)) return jbNo("order"); if (to === "hired") return jbNo("person_accepts");
    if (to === "interview" && !j.criteria.length) return jbNo("criteria"); if (to === "offer" && j.criteria.length && this.score(id) === null) return jbNo("scores");
    a.stage = to; a.log.push({ at: this.today(), by, stage: to }); if (to === "shortlisted") { a.shown = true; a.answered ??= this.today(); } this.told(a.person, to, a.job); return { ok: true, id };
  }
  notChosen(by: string, id: string, reason: JbReason, words = ""): JbRes {
    const a = this.app(id), j = a && this.job(a.job); if (!a || !j || !this.may(by, j.org, JR.apply.decide)) return jbNo("not_allowed"); if (a.end || a.stage === "hired") return jbNo("ended"); if (!jbIn(JR.apply.reasons, reason)) return jbNo("reason"); if (reason === "must_have_missing" && !this.misses(id).skills.length) return jbNo("reason_wrong"); if (reason === "question_not_met" && !this.misses(id).asks.length) return jbNo("reason_wrong"); if (jbContact(words) !== null) return jbNo("contact");
    this.finish(a, by, "not_chosen", reason, words); return { ok: true, id };
  }
  /** Many answers in one step, for a big hiring: each still has its reason, and what cannot be answered so is left and named. */
  notChosenMany(by: string, ids: readonly string[], reason: JbReason, words = ""): { done: string[]; left: { id: string; why: string }[] } { const done: string[] = [], left: { id: string; why: string }[] = []; for (const id of new Set(ids)) { const r = this.notChosen(by, id, reason, words); if (r.ok) done.push(id); else left.push({ id, why: r.why! }); } return { done, left }; }
  askSecond(person: string, id: string): JbRes { const a = this.app(id); if (!a || a.person !== person) return jbNo("not_yours"); if (a.end !== "not_chosen") return jbNo("not_ended"); if (a.second) return jbNo("twice"); if (jbDays(a.log.at(-1)!.at, this.today()) > JR.apply.second_look_days) return jbNo("too_late"); a.second = { day: this.today(), by: null, kept: null }; return { ok: true, id }; }
  /** By somebody of the business who did not decide. When it changes, the person is back where they were, if the job still has a place. */
  secondLook(by: string, id: string, keep: boolean, words: string): JbRes {
    const a = this.app(id), j = a && this.job(a.job); if (!a || !j || !a.second || a.second.kept !== null) return jbNo("nothing_waiting"); if (!this.may(by, j.org, JR.apply.decide)) return jbNo("not_allowed"); if (a.log.some((l) => l.stage === "not_chosen" && l.by === by)) return jbNo("own_work"); if (!words.trim()) return jbNo("reason");
    if (!keep && (j.state === "closed" || j.state === "removed" || this.left(j.id) === 0)) return jbNo("closed"); a.second.by = by; a.second.kept = keep; if (!keep) { a.end = null; a.reason = null; a.log.push({ at: this.today(), by, stage: a.stage, words: words.trim() }); } this.told(a.person, keep ? "second_same" : "second_back", a.job); return { ok: true, id };
  }
  /** Kept for later jobs, only by the person's yes, until a day. */
  keepMe(person: string, id: string, days: number): JbRes { const a = this.app(id); if (!a || a.person !== person || a.gone) return jbNo("not_yours"); if (!jbWhole(days, 0) || days > JR.apply.pool_days) return jbNo("days"); a.pool = days ? jbAdd(this.today(), days) : null; return { ok: true, id }; }
  pool(by: string, org: string): JbApp[] { if (!this.may(by, org, JR.apply.decide)) return []; const t = this.today(), seen = new Set<string>(); return [...this.apps].reverse().filter((a) => this.job(a.job)!.org === org && !a.gone && a.pool !== null && a.pool >= t && !seen.has(a.person) && !!seen.add(a.person)); }

  // ---- interviews and scores ----
  meet(by: string, app: string, panel: string[], times: { from: number; to: number }[], d: { how: string; place: string } | null = null): JbRes {
    const a = this.app(app), j = a && this.job(a.job), I = JR.interview; if (!a || !j || !this.may(by, j.org, JR.apply.decide)) return jbNo("not_allowed"); if (a.end || a.stage !== "interview") return jbNo("order");
    if (!panel.length || panel.length > I.panel_most || new Set(panel).size !== panel.length || panel.some((p) => !this.may(p, j.org, JR.roles))) return jbNo("panel"); if (panel.some((p) => this.tied(app, p))) return jbNo("tie");
    if (!times.length || times.length > I.times_most || times.some((x) => !jbWhole(x.from) || !jbWhole(x.to) || x.from <= this.now() || x.to - x.from < I.shortest_minutes * 60 || x.to - x.from > I.longest_minutes * 60)) return jbNo("times"); if (times.some((x) => panel.some((p) => this.busy(p, x.from, x.to)))) return jbNo("busy"); if (d && (!jbIn(JR.team.meet_ways, d.how) || [...d.place].length > JR.team.place_long || (d.how === "in_person" && !d.place.trim()))) return jbNo("where");
    for (const m of this.meets) if (m.app === app && !m.off && (m.picked === null || (m.asked !== undefined && m.times[m.picked]!.from > this.now()))) m.off = true; const id = this.next("m"); this.meets.push({ id, app, panel: [...panel], times: structuredClone(times), picked: null, off: false, ...(d ? { how: d.how as NonNullable<JbMeet["how"]>, place: d.how === "in_person" ? d.place.trim() : "" } : {}) }); return { ok: true, id };
  }
  private busy(who: string, from: number, to: number, not = ""): boolean { return this.meets.some((m) => m.id !== not && !m.off && m.picked !== null && m.panel.includes(who) && m.times[m.picked]!.from < to && from < m.times[m.picked]!.to); }
  /** The times still free, for the person to pick from. */
  times(person: string, id: string): { i: number; from: number; to: number }[] { const m = this.meets.find((x) => x.id === id); if (!m || m.off || this.app(m.app)?.person !== person) return []; return m.times.flatMap((x, i) => (x.from > this.now() && !m.panel.some((p) => this.busy(p, x.from, x.to, id)) ? [{ i, ...x }] : [])); }
  pick(person: string, id: string, i: number): JbRes { const t = this.times(person, id); if (!t.some((x) => x.i === i)) return jbNo("gone"); this.meets.find((x) => x.id === id)!.picked = i; return { ok: true, id }; }
  /** Before the interview the person may ask once for other times; a time already picked stays until new ones come. */
  askTimes(person: string, id: string, words: string): JbRes {
    const m = this.meets.find((x) => x.id === id), a = m && this.app(m.app); if (!m || !a || a.person !== person) return jbNo("not_yours"); if (m.off || a.end || (m.picked !== null && m.times[m.picked]!.from <= this.now())) return jbNo("gone"); if (m.asked !== undefined) return jbNo("twice"); if (!words.trim()) return jbNo("words"); if ([...words].length > JR.apply.ask_most) return jbNo("long"); if (jbContact(words) !== null) return jbNo("contact");
    m.asked = words.trim(); return { ok: true, id };
  }
  tied(app: string, who: string): boolean { return this.ties.some((x) => x.app === app && x.who === who); }
  /** An interviewer says they know the person: they leave the panel, and their marks with them. */
  tie(who: string, app: string): JbRes { const a = this.app(app); if (!a || !this.may(who, this.job(a.job)!.org, JR.roles)) return jbNo("not_allowed"); if (!this.tied(app, who)) this.ties.push({ app, who }); this.scored = this.scored.filter((s) => !(s.app === app && s.who === who)); return { ok: true }; }
  mark(who: string, app: string, marks: number[]): JbRes {
    const a = this.app(app), j = a && this.job(a.job); if (!a || !j || a.end || a.stage !== "interview") return jbNo("order"); if (this.tied(app, who)) return jbNo("tie"); const m = this.meets.find((x) => x.app === app && !x.off && x.picked !== null && x.panel.includes(who)); if (!m) return jbNo("not_allowed"); if (m.times[m.picked!]!.from > this.now()) return jbNo("too_soon");
    if (marks.length !== j.criteria.length || marks.some((n) => !jbWhole(n, 1) || n > JR.interview.score_max)) return jbNo("marks"); if (this.score(app) !== null) return jbNo("sealed"); this.scored = this.scored.filter((s) => !(s.app === app && s.who === who)); this.scored.push({ app, who, marks: [...marks] }); return { ok: true };
  }
  /** Shown only once everybody on every panel without a tie has marked: each thing judged and the whole, in hundredths, rounded half up once. */
  score(app: string): { each: number[]; all: number; from: number } | null {
    const who = [...new Set(this.meets.filter((m) => m.app === app && !m.off && m.picked !== null).flatMap((m) => m.panel))].filter((p) => !this.tied(app, p)), got = this.scored.filter((s) => s.app === app && who.includes(s.who)); if (!who.length || got.length !== who.length) return null;
    const avg = (l: number[]): number => Math.floor((l.reduce((x, y) => x + y, 0) * 200 + l.length) / (l.length * 2)); return { each: got[0]!.marks.map((_, i) => avg(got.map((g) => g.marks[i]!))), all: avg(got.flatMap((g) => g.marks)), from: got.length };
  }

  // ---- offers ----
  hiredIn(job: string): number { return this.apps.filter((a) => a.job === job && a.stage === "hired").length; }
  /** Places left, with the offers still open counted as taken. */
  left(job: string): number { const j = this.job(job)!; return j.places - this.hiredIn(job) - this.offers.filter((o) => (o.state === "made" || o.state === "approved") && this.app(o.app)?.job === job).length; }
  offer(by: string, app: string, amount: number, start: string, days: number = JR.offer.valid_days): JbRes {
    const a = this.app(app), j = a && this.job(a.job); if (!a || !j || !this.may(by, j.org, JR.offer.make)) return jbNo("not_allowed"); if (a.end || a.stage !== "offer") return jbNo("order"); if (j.pay.per === "none" ? amount !== 0 : !jbWhole(amount, 1)) return jbNo("amount"); if (amount < j.pay.min && j.pay.per !== "none") return jbNo("below_pay"); if (!jbDayOk(start) || start < this.today()) return jbNo("start"); if (!jbWhole(days, 1) || days > 60) return jbNo("days");
    for (const o of this.offers) if (o.app === app && (o.state === "made" || o.state === "approved")) o.state = "withdrawn"; if (this.left(j.id) <= 0) return jbNo("places");
    const id = this.next("o"); this.offers.push({ id, app, amount, start, by, ok: null, state: "made", until: jbAdd(this.today(), days), share: false }); return { ok: true, id };
  }
  approveOffer(by: string, id: string): JbRes {
    const o = this.offers.find((x) => x.id === id), a = o && this.app(o.app), j = a && this.job(a.job); if (!o || !a || !j || o.state !== "made") return jbNo("nothing_waiting"); if (!this.may(by, j.org, o.amount > j.pay.max && j.pay.per !== "none" ? ["owner"] : JR.offer.approve)) return jbNo("not_allowed"); if (o.by === by && !this.alone(j.org)) return jbNo("own_work"); if (o.until < this.today()) return jbNo("expired");
    o.ok = by; o.state = "approved"; this.told(a.person, "offer_ready", j.id); return { ok: true, id };
  }
  /** The person asks once to change an approved offer: the pay, the first day or something in words. The offer and its last day stay as they are until a new one is made. */
  askOffer(person: string, id: string, amount: number | null, start: string | null, words: string): JbRes {
    const o = this.offers.find((x) => x.id === id), a = o && this.app(o.app), j = a && this.job(a.job); if (!o || !a || !j || a.person !== person) return jbNo("not_yours"); if (o.state !== "approved" || o.until < this.today()) return jbNo("nothing_waiting"); if (o.asked) return jbNo("twice"); if (amount !== null && (j.pay.per === "none" || !jbWhole(amount, 1))) return jbNo("amount"); if (start !== null && (!jbDayOk(start) || start < this.today())) return jbNo("start");
    if (amount === null && start === null && !words.trim()) return jbNo("words"); if ([...words].length > JR.apply.ask_most) return jbNo("long"); if (jbContact(words) !== null) return jbNo("contact"); o.asked = { amount, start, words: words.trim(), day: this.today(), kept: false }; return { ok: true, id };
  }
  /** The business keeps the offer as it is; to change it, somebody makes a new one and a second person says yes, as always. */
  keepOffer(by: string, id: string): JbRes { const o = this.offers.find((x) => x.id === id), a = o && this.app(o.app), j = a && this.job(a.job); if (!o || !a || !j || !this.may(by, j.org, JR.offer.make)) return jbNo("not_allowed"); if (o.state !== "approved" || !o.asked || o.asked.kept) return jbNo("nothing_waiting"); o.asked.kept = true; this.told(a.person, "offer_same", j.id); return { ok: true, id }; }
  /** Only the person. share: their checked details may go to the employer's LynkHR. When the last place is taken the job is filled. */
  answerOffer(person: string, id: string, yes: boolean, share = false): JbRes {
    const o = this.offers.find((x) => x.id === id), a = o && this.app(o.app); if (!o || !a || a.person !== person) return jbNo("not_yours"); if (o.state !== "approved") return jbNo("nothing_waiting"); if (o.until < this.today()) { o.state = "expired"; return jbNo("expired"); }
    if (!yes) { o.state = "declined"; this.finish(a, person, "withdrawn", null, ""); return { ok: true, id }; }
    const j = this.job(a.job)!; o.state = "accepted"; o.share = share; a.stage = "hired"; a.log.push({ at: this.today(), by: person, stage: "hired" }); if (this.hiredIn(j.id) >= j.places) j.state = "filled"; if (share) this.hired(o, a, j); return { ok: true, id };
  }

  // ---- figures ----
  /** Answers in time out of a hundred, from ten that were due on; null before that. Taken-back applications do not count against anybody. */
  answerRate(org: string): number | null {
    const t = this.today(), l = this.apps.filter((a) => this.job(a.job)?.org === org && a.end !== "withdrawn" && (a.answered !== null || a.due < t)); if (l.length < JR.apply.rate_from) return null; return Math.floor((l.filter((a) => a.answered !== null && a.answered <= a.due).length * 100) / l.length);
  }
  /** Totals for one job or the whole business: where people came from, how far they got and the days to a yes. Small groups are hidden. */
  figures(by: string, org: string, job: string | null = null): { all: number; from: Record<string, number | null>; reached: Record<string, number>; daysToYes: number | null } | null {
    if (!this.may(by, org, ["owner", "manager", "recruiter"])) return null; const l = this.apps.filter((a) => this.job(a.job)?.org === org && (job === null || a.job === job)), S = JR.apply.stages, least = JR.figures.group_from;
    const from: Record<string, number | null> = {}; for (const a of l) from[a.way] = (from[a.way] ?? 0) + 1; const small = Object.keys(from).filter((k) => from[k]! < least); if (small.length === 1) { const nextK = Object.keys(from).filter((k) => !small.includes(k)).sort((x, y) => from[x]! - from[y]! || (x < y ? -1 : 1))[0]; if (nextK) small.push(nextK); } for (const k of small) from[k] = null;
    const far = (a: JbApp): number => Math.max(...a.log.map((x) => S.indexOf(x.stage as JbStage))); const reached = Object.fromEntries(S.map((s, i) => [s, l.filter((a) => far(a) >= i).length]));
    return { all: l.length, from, reached, daysToYes: jbMiddle(l.flatMap((a) => (a.stage === "hired" ? [jbDays(this.job(a.job)!.opened!, a.log.find((x) => x.stage === "hired")!.at)] : []))) };
  }
  /** What people were paid in jobs like this one, from real jobs only: an estimate, or null when there are too few. */
  payGuide(title: string, country: string, currency: string, per: JbPer): { low: number; middle: number; high: number; jobs: number } | null {
    const G = JR.pay_guide, t = this.today(), k = jbKey(title), l = this.jobs.filter((j) => j.opened !== null && j.state !== "removed" && jbDays(j.opened, t) <= G.days && j.country === country && j.pay.currency === currency && j.pay.per === per && jbKey(j.title) === k); if (l.length < G.jobs_from || new Set(l.map((j) => j.org)).size < G.businesses_from) return null;
    const mid = l.map((j) => Math.floor((j.pay.min + j.pay.max + 1) / 2)).sort((a, b) => a - b); return { low: mid[0]!, middle: jbMiddle(mid)!, high: mid.at(-1)!, jobs: l.length };
  }
}
