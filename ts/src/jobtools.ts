/** What a hiring team works with every day (build section 8B; rules in catalog/jobs.v1.json team): notes that name a colleague, own labels,
 *  ready messages, the questions of an interview, jobs started from an old one, finding and sorting, kept searches, friends of the staff, people who
 *  came by themselves, people kept for later and the parts of the team. Nothing here moves, hides or ranks anybody. */
import { JOBS } from "./jobs.generated.js";
import { jbAdd, jbContact, jbIsIn, jbKey } from "./jobslive.js";
import type { JbApp, JbDraft, JbJob, JbRes, JbRole, JbShares, LiveJobs } from "./jobslive.js";
import type { LiveSeek } from "./jobseek.js";

const JH = JOBS.team, jhNo = (why: string): JbRes => ({ ok: false, why }), jhLong = (s: string): number => [...s].length;
export interface JhNote { id: string; app: string; by: string; at: number; words: string; names: string[] }
export interface JhReady { id: string; org: string; name: string; use: (typeof JH.ready_for)[number]; words: string }
export interface JhAsk { text: string; who: string | null }
export interface JhTemplate { id: string; org: string; name: string; draft: JbDraft }
export interface JhSearch { id: string; org: string; by: string; name: string; skills: string[]; seen: string[]; told: string }
export interface JhFriend { code: string; job: string; by: string; app: string | null }
export interface JhFind { words?: string; stage?: string; label?: string; job?: string; sort?: (typeof JH.people_sorts)[number] }

export class LiveHire {
  notes: JhNote[] = []; labels: { app: string; text: string }[] = []; readies: JhReady[] = []; asks: { job: string; list: JhAsk[] }[] = []; templates: JhTemplate[] = []; searches: JhSearch[] = []; friends: JhFriend[] = []; asked: { app: string; job: string; day: string }[] = [];
  constructor(readonly H: LiveJobs, readonly S: LiveSeek, public told: (person: string, what: string, about: string) => void = () => undefined) {}
  private org(app: string): string { return this.H.job(this.H.app(app)?.job ?? "")?.org ?? ""; }
  private sees(by: string, app: string): boolean { return this.H.view(by, app) !== null; }
  private decides(by: string, app: string): boolean { return this.H.may(by, this.org(app), JOBS.apply.decide); }

  // ---- about one person ----
  note(by: string, app: string, words: string, names: string[] = []): JbRes {
    if (!this.sees(by, app)) return jhNo("not_allowed"); if (this.H.app(app)!.gone) return jhNo("gone"); if (!words.trim()) return jhNo("words"); if (jhLong(words) > JH.note_most) return jhNo("long"); if (names.includes(by) || new Set(names).size !== names.length || names.some((n) => !this.sees(n, app))) return jhNo("names");
    const id = this.H.next("n"); this.notes.push({ id, app, by, at: this.H.now(), words: words.trim(), names: [...names] }); for (const n of names) this.told(n, "note", app); return { ok: true, id };
  }
  unnote(by: string, id: string): JbRes { if (!this.notes.some((x) => x.id === id && x.by === by)) return jhNo("not_yours"); this.notes = this.notes.filter((x) => x.id !== id); return { ok: true }; }
  notesOf(by: string, app: string): JhNote[] { return this.sees(by, app) ? this.notes.filter((x) => x.app === app).map((x) => structuredClone(x)) : []; }
  label(by: string, app: string, text: string, on: boolean): JbRes {
    if (!this.decides(by, app)) return jhNo("not_allowed"); const t = text.trim().replace(/\s+/g, " "), k = jbKey(t), mine = this.labels.filter((x) => x.app === app); if (!t || jhLong(t) > JH.label_long) return jhNo("words"); if (!on) { this.labels = this.labels.filter((x) => !(x.app === app && jbKey(x.text) === k)); return { ok: true }; }
    if (this.H.app(app)!.gone) return jhNo("gone"); if (mine.some((x) => jbKey(x.text) === k)) return { ok: true }; const all = this.labelsOf(this.org(app)), had = all.find((x) => jbKey(x) === k); if (mine.length >= JH.labels_each || (!had && all.length >= JH.labels_most)) return jhNo("too_many"); this.labels.push({ app, text: had ?? t }); return { ok: true };
  }
  /** Every label the business uses, each once. */
  labelsOf(org: string): string[] { return [...new Set(this.labels.filter((x) => this.org(x.app) === org).map((x) => x.text))]; }

  // ---- ready messages, for an answer or for writing to somebody ----
  ready(by: string, org: string, d: { name: string; use: string; words: string }, id: string | null = null): JbRes {
    if (!this.H.may(by, org, JOBS.apply.decide)) return jhNo("not_allowed"); const had = id === null ? undefined : this.readies.find((x) => x.id === id && x.org === org); if (id !== null && !had) return jhNo("not_yours"); if (!d.name.trim() || !d.words.trim() || !jbIsIn(JH.ready_for, d.use)) return jhNo("words"); if (jhLong(d.words) > JOBS.apply.letter_most) return jhNo("long"); if (jbContact(`${d.name} ${d.words}`) !== null) return jhNo("contact"); if (!had && this.readies.filter((x) => x.org === org).length >= JH.ready_most) return jhNo("too_many");
    const x = { name: d.name.trim(), use: d.use as JhReady["use"], words: d.words.trim() }; if (had) { Object.assign(had, x); return { ok: true, id: had.id }; } const n = this.H.next("g"); this.readies.push({ id: n, org, ...x }); return { ok: true, id: n };
  }
  unready(by: string, org: string, id: string): JbRes { if (!this.H.may(by, org, JOBS.apply.decide)) return jhNo("not_allowed"); this.readies = this.readies.filter((x) => !(x.id === id && x.org === org)); return { ok: true }; }

  // ---- the questions of an interview ----
  /** who: the interviewer who asks it; null: everybody. Never changed once somebody was marked. */
  questions(by: string, job: string, list: JhAsk[]): JbRes {
    const j = this.H.job(job); if (!j || !this.H.may(by, j.org, JOBS.job.write)) return jhNo("not_allowed"); if (this.H.scored.some((x) => this.H.app(x.app)?.job === job)) return jhNo("sealed"); if (list.length > JH.questions_most) return jhNo("too_many"); if (list.some((q) => !q.text.trim() || jhLong(q.text) > JH.question_long)) return jhNo("words"); if (list.some((q) => q.who !== null && !this.H.may(q.who, j.org, JOBS.roles))) return jhNo("names");
    this.asks = this.asks.filter((x) => x.job !== job); if (list.length) this.asks.push({ job, list: list.map((q) => ({ text: q.text.trim(), who: q.who })) }); return { ok: true };
  }
  /** Who decides sees them all; an interviewer sees their own and everybody's. */
  asksFor(who: string, job: string): JhAsk[] { const j = this.H.job(job); if (!j || !this.H.may(who, j.org, JOBS.roles)) return []; const all = this.H.may(who, j.org, JOBS.apply.decide); return (this.asks.find((x) => x.job === job)?.list ?? []).filter((q) => all || q.who === null || q.who === who).map((q) => ({ ...q })); }

  // ---- a job from an earlier or a ready one ----
  template(by: string, org: string, name: string, draft: JbDraft, id: string | null = null): JbRes {
    if (!this.H.may(by, org, JOBS.job.write)) return jhNo("not_allowed"); const had = id === null ? undefined : this.templates.find((x) => x.id === id && x.org === org); if (id !== null && !had) return jhNo("not_yours"); if (!name.trim()) return jhNo("words"); if (!had && this.templates.filter((x) => x.org === org).length >= JH.templates_most) return jhNo("too_many");
    if (had) { had.name = name.trim(); had.draft = this.fresh(draft); return { ok: true, id: had.id }; } const n = this.H.next("t"); this.templates.push({ id: n, org, name: name.trim(), draft: this.fresh(draft) }); return { ok: true, id: n };
  }
  untemplate(by: string, org: string, id: string): JbRes { if (!this.H.may(by, org, JOBS.job.write)) return jhNo("not_allowed"); this.templates = this.templates.filter((x) => !(x.id === id && x.org === org)); return { ok: true }; }
  /** Its words, pay, skills and questions, with new days: open for as long as the register says, nothing seen by staff first, no paid place. */
  private fresh(d: JbDraft): JbDraft { const x = structuredClone(d) as JbDraft & Partial<JbJob>; for (const k of ["id", "org", "by", "ok", "state", "opened", "ended", "looked", "featuredTo"] as const) delete x[k]; return { ...x, start: null, staffFirst: null, last: jbAdd(this.H.today(), JH.template_days) }; }
  startFrom(by: string, org: string, from: { job?: string; template?: string }): JbDraft | null { if (!this.H.may(by, org, JOBS.job.write)) return null; const j = from.job ? this.H.job(from.job) : undefined, d = j?.org === org ? j : this.templates.find((x) => x.id === from.template && x.org === org)?.draft; return d ? this.fresh(d) : null; }

  // ---- finding and sorting ----
  jobsOf(by: string, org: string, d: { words?: string; state?: string; sort?: (typeof JH.job_sorts)[number] } = {}): JbJob[] {
    if (!this.H.may(by, org, JOBS.apply.decide)) return []; const want = jbKey(d.words ?? "").split(" ").filter(Boolean), n = (j: JbJob): number => this.H.apps.filter((a) => a.job === j.id && a.end !== "withdrawn").length;
    const l = this.H.jobs.filter((j) => j.org === org && (!d.state || j.state === d.state) && want.every((w) => jbKey([j.title, j.town, j.client ?? "", ...j.must].join(" ")).includes(w))), s = d.sort ?? "newest", day = (j: JbJob): string => j.opened ?? "9999";
    return l.map((j, i) => ({ j, i })).sort((a, b) => (s === "last" ? jhCmp(a.j.last, b.j.last) : s === "people" ? n(b.j) - n(a.j) : s === "title" ? jhCmp(jbKey(a.j.title), jbKey(b.j.title)) : jhCmp(day(b.j), day(a.j))) || b.i - a.i).map((x) => x.j);
  }
  /** Only in what this person may see: with hidden names a name finds nobody. Never sorted by how good anybody is. */
  peopleOf(by: string, org: string, d: JhFind = {}): JbApp[] {
    const want = jbKey(d.words ?? "").split(" ").filter(Boolean), s = d.sort ?? "waits", name = (a: JbApp): string => jbKey(this.H.view(by, a.id)!.gave.name ?? ""), S = JOBS.apply.stages as readonly string[];
    const l = this.H.apps.filter((a) => { const j = this.H.job(a.job)!; if (j.org !== org || a.gone || (d.job && a.job !== d.job) || (d.stage && (a.end ?? a.stage) !== d.stage) || (d.label && !this.labels.some((x) => x.app === a.id && x.text === d.label))) return false; const g = this.H.view(by, a.id)?.gave; if (!g) return false; const text = jbKey([g.name ?? "", j.title, ...(g.skills ?? []), ...(g.past ?? []).map((x) => `${x.what} ${x.where}`), g.letter ?? ""].join(" ")); return want.every((w) => text.includes(w)); });
    return l.map((a, i) => ({ a, i })).sort((x, y) => (s === "newest" ? jhCmp(y.a.day, x.a.day) : s === "name" ? Number(!name(x.a)) - Number(!name(y.a)) || jhCmp(name(x.a), name(y.a)) : s === "stage" ? S.indexOf(y.a.stage) - S.indexOf(x.a.stage) : Number(!!x.a.end || x.a.answered !== null) - Number(!!y.a.end || y.a.answered !== null) || jhCmp(x.a.due, y.a.due)) || x.i - y.i).map((x) => x.a);
  }

  // ---- a kept search for people ----
  private fits(q: JhSearch): string[] { return this.S.people(q.by, q.org, { skills: q.skills }).map((p) => p.key); }
  keepSearch(by: string, org: string, name: string, skills: string[]): JbRes { if (!this.H.may(by, org, JOBS.apply.decide)) return jhNo("not_allowed"); const l = skills.map((x) => x.trim()).filter(Boolean); if (!name.trim() || !l.length) return jhNo("words"); if (this.searches.filter((x) => x.org === org && x.by === by).length >= JH.searches_most) return jhNo("too_many"); const q: JhSearch = { id: this.H.next("s"), org, by, name: name.trim(), skills: l, seen: [], told: this.H.today() }; q.seen = this.fits(q); this.searches.push(q); return { ok: true, id: q.id }; }
  /** How many fit now who did not when it was last opened. */
  fresher(by: string, id: string): number { const q = this.searches.find((x) => x.id === id && x.by === by); return q ? this.fits(q).filter((k) => !q.seen.includes(k)).length : 0; }
  openSearch(by: string, id: string): string[] | null { const q = this.searches.find((x) => x.id === id && x.by === by); if (!q) return null; q.seen = this.fits(q); return [...q.skills]; }
  endSearch(by: string, id: string): JbRes { if (!this.searches.some((x) => x.id === id && x.by === by)) return jhNo("not_yours"); this.searches = this.searches.filter((x) => x.id !== id); return { ok: true }; }

  // ---- friends of the staff ----
  /** One link for each person of the business and job; it only says who sent somebody. */
  friendLink(by: string, job: string): JbRes { const j = this.H.job(job); if (!j || !this.H.may(by, j.org, JOBS.roles)) return jhNo("not_allowed"); if (j.state !== "open") return jhNo("not_open"); const had = this.friends.find((x) => x.by === by && x.job === job && x.app === null); if (had) return { ok: true, id: had.code }; const code = this.H.next("k"); this.friends.push({ code, job, by, app: null }); return { ok: true, id: code }; }
  /** Written when an application came through such a link. The colleague has a tie to the person from then on and never marks them. */
  friendCame(code: string, app: string): JbRes { const f = this.friends.find((x) => x.code === code && x.app === null), a = this.H.app(app); if (!f || !a || a.job !== f.job) return jhNo("gone"); if (a.person === f.by) return jhNo("own_work"); if (this.friends.some((x) => x.app === app)) return jhNo("twice"); this.friends.push({ ...f, app }); this.H.tie(f.by, app); return { ok: true }; }
  sentBy(app: string): string | null { return this.friends.find((x) => x.app === app)?.by ?? null; }

  // ---- people without LynkOmni, and people kept for later ----
  /** Somebody at the counter or by email, only with their yes; the team tells them every answer. */
  byHand(by: string, job: string, d: { name: string; skills: string[]; note: string; way: string; yes: boolean }, answers: Record<string, string>): JbRes {
    const j = this.H.job(job); if (!j || !this.H.may(by, j.org, JOBS.apply.decide)) return jhNo("not_allowed"); if (!d.yes) return jhNo("no_yes"); if (!jbIsIn(JH.by_hand, d.way)) return jhNo("words"); if (j.abroad) return jhNo("read_abroad"); const gave: JbShares = { name: d.name.trim(), skills: d.skills.map((x) => x.trim()).filter(Boolean), proved: [], langs: [], note: d.note.trim() };
    return this.H.apply(`hand:${this.H.next("w")}`, job, gave, answers, { way: d.way as JbApp["way"], staffOf: j.org });
  }
  /** Nobody can hear from LynkOmni here: somebody of the team tells them. */
  tellThem(app: string): boolean { return !!this.H.app(app)?.person.startsWith("hand:"); }
  /** Asks somebody kept for later whether this job suits them, once for each job. */
  askKept(by: string, app: string, job: string): JbRes { const a = this.H.app(app), j = this.H.job(job); if (!a || !j || j.org !== this.org(app) || !this.H.pool(by, j.org).some((x) => x.id === app)) return jhNo("not_allowed"); if (this.tellThem(app)) return jhNo("tell_them"); const shut = this.H.shut(a.person, job); if (shut) return jhNo(shut); if (this.asked.some((x) => x.job === job && this.H.app(x.app)?.person === a.person)) return jhNo("twice"); this.asked.push({ app, job, day: this.H.today() }); this.told(a.person, "kept_job", job); return { ok: true }; }

  // ---- the parts of the team ----
  /** An owner or a manager gives somebody of the business the recruiter's or the interviewer's part, or takes it away; never their own, never an owner's or a manager's. */
  part(by: string, org: string, who: { id: string; name: string }, part: string | null): JbRes {
    if (!this.H.may(by, org, JH.give) || by === who.id) return jhNo("not_allowed"); const had = this.H.staff.find((x) => x.id === who.id); if (had && (had.org !== org || !jbIsIn(JH.parts, had.role))) return jhNo("not_allowed"); if (part !== null && !jbIsIn(JH.parts, part)) return jhNo("words");
    if (part === null && this.H.meets.some((m) => !m.off && m.panel.includes(who.id) && (m.picked === null || m.times[m.picked]!.from > this.H.now()))) return jhNo("busy"); this.H.staff = this.H.staff.filter((x) => x.id !== who.id); if (part) this.H.staff.push({ id: who.id, name: who.name, role: part as JbRole, org }); return { ok: true };
  }

  /** Once a day: what the team wrote about somebody goes with that person's details, and a kept search says when somebody new fits. */
  daily(): number { const gone = (app: string): boolean => this.H.app(app)?.gone ?? true; this.notes = this.notes.filter((x) => !gone(x.app)); this.labels = this.labels.filter((x) => !gone(x.app)); this.friends = this.friends.filter((x) => x.app === null || !gone(x.app)); this.asked = this.asked.filter((x) => !gone(x.app)); let n = 0; const t = this.H.today(); for (const q of this.searches) if (q.told < t && this.fresher(q.by, q.id)) { q.told = t; n++; this.told(q.by, "people_new", q.id); } return n; }
}
const jhCmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
