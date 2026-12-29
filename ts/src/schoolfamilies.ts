/** LynkSchool and its families (build section 9B; blueprint 80.4, 80.5 and 80.10; rules in catalog/school.v1.json families), on the
 *  working records of LiveSchool: newsletters and urgent messages, forms that ask for a yes, the student card with its check code, points
 *  for something good, a portfolio, and a group of schools that sees only totals. It brings in no other service; sending goes through the
 *  door handed in. */
import { SCHOOL } from "./school.generated.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchool, ScGuardian, ScLearner, ScRes } from "./schoollive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SFM = SCHOOL.families;
export type SfmKind = (typeof SFM.notices.kinds)[number];
export interface SfmNotice { id: string; kind: SfmKind; title: string; text: string; classes: string[]; by: string; approved: string | null; sent: number | null; told: string[]; read: Record<string, number> }
export interface SfmForm { id: string; title: string; text: string; classes: string[]; due: string; by: string; photo: boolean; answers: { learner: string; who: string; yes: boolean; t: number }[]; settled: Record<string, { yes: boolean; by: string; note: string }>; replaced: string | null }
export type SfmAnswer = "yes" | "no" | "differ" | "none";
export interface SfmCard { id: string; learner: string; until: string; by: string; digest: string; stopped: string | null }
export interface SfmMerit { id: string; learner: string; points: number; why: string; by: string; day: string; back: { by: string; why: string } | null }
export interface SfmItem { id: string; learner: string; kind: (typeof SFM.portfolio.kinds)[number]; title: string; day: string; by: string; file: string; shows: string[] }

const sfmNo = (why: string): ScRes => ({ ok: false, why });
const sfmCode = (c: string): string => shaHex(sha256(shaUtf8(`lynkschool card\n${c.toUpperCase().replace(/[^A-Z0-9]/g, "")}`)));

export class LiveFamilies {
  notices: SfmNotice[] = []; forms: SfmForm[] = []; cards: SfmCard[] = []; merits: SfmMerit[] = []; items: SfmItem[] = []; private n = 0;
  /** `code` gives a new unguessable code; `send` hands one person one message, by the ways they chose or, when urgent, every way. */
  constructor(public school: LiveSchool, private code: () => string, private send: (person: string, notice: SfmNotice) => void = () => undefined) {}
  private can(who: string, list: readonly string[]): boolean { return this.school.can(who, list); }
  private inside(classes: readonly string[]): ScLearner[] { return this.school.learners.filter((l) => l.state === "enrolled" && !!l.cls && (!classes.length || classes.includes(l.cls))); }
  private classesOk(c: readonly string[]): boolean { return c.every((x) => !!this.school.cls(x)); }
  private guards(learner: string): ScGuardian[] { return this.school.guardians.filter((g) => g.learner === learner); }
  /** May see the learner's record and speak for them. */
  private speaks(who: string, learner: string): boolean { const l = this.school.learner(learner); return !!l && (l.adult ? who === learner : this.guards(learner).some((g) => g.person === who && g.limit === "none")); }
  private teaches(who: string, learner: string): boolean { const c = this.school.cls(this.school.learner(learner)?.cls ?? ""); return !!c && (c.teacher === who || c.subjects.some((s) => s.teacher === who)); }

  // ---- newsletters, notices and urgent words ----
  /** Everyone this would reach, each person once: guardians who are not kept from contact, and grown learners. No class means the whole school. */
  reach(classes: readonly string[]): string[] { return [...new Set(this.inside(classes).flatMap((l) => [...(l.adult ? [l.id] : []), ...this.guards(l.id).filter((g) => g.limit !== "no_contact").map((g) => g.person)]))]; }
  write(by: string, d: { kind: SfmKind; title: string; text: string; classes: readonly string[] }): ScRes {
    if (!this.can(by, d.kind === "urgent" ? SFM.notices.urgent : SFM.notices.write)) return sfmNo("not_allowed");
    if (!d.title.trim() || !d.text.trim()) return sfmNo("text_missing"); if (!this.classesOk(d.classes)) return sfmNo("class");
    const x: SfmNotice = { id: `m${++this.n}`, kind: d.kind, title: d.title.trim(), text: d.text.trim(), classes: [...new Set(d.classes)], by, approved: null, sent: null, told: [], read: {} }; this.notices.push(x);
    if (d.kind === "urgent") this.go(x); return { ok: true, id: x.id };
  }
  private go(x: SfmNotice): void { x.sent = this.school.now(); x.told = this.reach(x.classes); for (const p of x.told) this.send(p, x); }
  approve(by: string, id: string): ScRes { const x = this.notices.find((y) => y.id === id); if (!this.can(by, SFM.notices.approve)) return sfmNo("not_allowed"); if (!x || x.sent) return sfmNo("state"); if (x.by === by) return sfmNo("own_work"); x.approved = by; this.go(x); return { ok: true }; }
  /** One that was not sent can still be dropped; one that was sent stays as it is. */
  drop(by: string, id: string): ScRes { const x = this.notices.find((y) => y.id === id); if (!x || x.sent) return sfmNo("state"); if (x.by !== by && !this.can(by, SFM.notices.approve)) return sfmNo("not_allowed"); this.notices = this.notices.filter((y) => y !== x); return { ok: true }; }
  seen(who: string, id: string): ScRes { const x = this.notices.find((y) => y.id === id); if (!x?.told.includes(who)) return sfmNo("not_allowed"); x.read[who] ??= this.school.now(); return { ok: true }; }
  /** Who has not read an urgent message: people to call, never people who are safe. */
  unread(by: string, id: string): string[] | null { const x = this.notices.find((y) => y.id === id); return !x || x.kind !== "urgent" || !this.can(by, SFM.notices.write) ? null : x.told.filter((p) => !(p in x.read)); }
  /** What a person got, the newest first. Somebody kept from contact since then sees nothing more. */
  inbox(who: string): { id: string; kind: SfmKind; title: string; text: string; t: number; read: boolean }[] {
    const may = this.school.learners.some((l) => l.adult && l.id === who) || this.school.guardians.some((g) => g.person === who && g.limit !== "no_contact");
    return may ? this.notices.filter((x) => x.sent && x.told.includes(who)).sort((a, b) => b.sent! - a.sent!).map((x) => ({ id: x.id, kind: x.kind, title: x.title, text: x.text, t: x.sent!, read: who in x.read })) : [];
  }

  // ---- forms that ask for a yes ----
  ask(by: string, d: { title: string; text: string; classes: readonly string[]; due: string; photo?: boolean }, instead = ""): ScRes {
    if (!this.can(by, SFM.forms.write)) return sfmNo("not_allowed"); if (!d.title.trim() || !d.text.trim()) return sfmNo("text_missing"); if (!this.classesOk(d.classes)) return sfmNo("class");
    const today = this.school.today(), days = Math.round((Date.parse(d.due) - Date.parse(today)) / 86_400_000); if (!scDayOk(d.due) || days < 0 || days > SFM.forms.days_max) return sfmNo("days");
    const old = instead ? this.forms.find((x) => x.id === instead && !x.replaced) : null; if (instead && !old) return sfmNo("state");
    const id = `f${++this.n}`; this.forms.push({ id, title: d.title.trim(), text: d.text.trim(), classes: [...new Set(d.classes)], due: d.due, by, photo: !!d.photo, answers: [], settled: {}, replaced: null }); if (old) old.replaced = id; return { ok: true, id };
  }
  /** A yes or a no, changed as often as somebody likes until its day has passed. A photo form can be changed at any time. */
  answer(who: string, id: string, learner: string, yes: boolean): ScRes {
    const x = this.forms.find((y) => y.id === id); if (!x || x.replaced || !this.inside(x.classes).some((l) => l.id === learner)) return sfmNo("state"); if (!this.speaks(who, learner)) return sfmNo("not_allowed");
    if (!x.photo && this.school.today() > x.due) return sfmNo("too_late");
    x.answers = x.answers.filter((a) => !(a.learner === learner && a.who === who)); x.answers.push({ learner, who, yes, t: this.school.now() }); delete x.settled[learner]; return { ok: true };
  }
  /** Two guardians said different things: a head spoke with them and writes down what was agreed. */
  settle(by: string, id: string, learner: string, yes: boolean, note: string): ScRes { const x = this.forms.find((y) => y.id === id); if (!this.can(by, SCHOOL.record.lead)) return sfmNo("not_allowed"); if (!x || this.says(id, learner) !== "differ") return sfmNo("state"); if (!note.trim()) return sfmNo("reason_missing"); x.settled[learner] = { yes, by, note: note.trim() }; return { ok: true }; }
  says(id: string, learner: string): SfmAnswer {
    const x = this.forms.find((y) => y.id === id), s = x?.settled[learner], all = (x?.answers ?? []).filter((a) => a.learner === learner && this.speaks(a.who, learner)); if (s) return s.yes ? "yes" : "no";
    return !all.length ? "none" : all.every((a) => a.yes) ? "yes" : all.some((a) => a.yes) ? "differ" : "no";
  }
  /** Whether it may happen for this learner: only a clear yes. */
  allowed(id: string, learner: string): boolean { return this.says(id, learner) === "yes"; }
  tally(id: string): Record<SfmAnswer, string[]> { const out: Record<SfmAnswer, string[]> = { yes: [], no: [], differ: [], none: [] }, x = this.forms.find((y) => y.id === id); for (const l of x ? this.inside(x.classes) : []) out[this.says(id, l.id)].push(l.id); return out; }
  /** Photos of a learner may be kept or shown only with a yes on the newest photo form of their class. */
  photos(learner: string): boolean { const x = [...this.forms].reverse().find((y) => y.photo && !y.replaced && this.inside(y.classes).some((l) => l.id === learner)); return !!x && this.allowed(x.id, learner); }
  toAnswer(who: string): { form: SfmForm; learner: string; mine: boolean | null }[] {
    return this.forms.filter((x) => !x.replaced && (x.photo || this.school.today() <= x.due)).flatMap((x) => this.inside(x.classes).filter((l) => this.speaks(who, l.id)).map((l) => ({ form: x, learner: l.id, mine: x.answers.find((a) => a.learner === l.id && a.who === who)?.yes ?? null })));
  }

  // ---- the student card ----
  issue(by: string, learner: string, until: string): ScRes & { code?: string } {
    if (!this.can(by, SFM.card.issue)) return sfmNo("not_allowed"); if (this.school.learner(learner)?.state !== "enrolled") return sfmNo("no_learner");
    const today = this.school.today(), days = Math.round((Date.parse(until) - Date.parse(today)) / 86_400_000); if (!scDayOk(until) || days < 1 || days > SFM.card.days_max) return sfmNo("days");
    for (const c of this.cards) if (c.learner === learner) c.stopped ??= today;
    const code = this.code(), id = `k${++this.n}`; this.cards.push({ id, learner, until, by, digest: sfmCode(code), stopped: null }); return { ok: true, id, code };
  }
  stop(who: string, learner: string): ScRes { const c = this.cards.find((x) => x.learner === learner && !x.stopped); if (!this.can(who, SFM.card.issue) && !this.speaks(who, learner)) return sfmNo("not_allowed"); if (!c) return sfmNo("state"); c.stopped = this.school.today(); return { ok: true }; }
  private live(c: SfmCard): boolean { return !c.stopped && this.school.today() <= c.until && this.school.learner(c.learner)?.state === "enrolled"; }
  /** What the holder sees on the card. */
  card(who: string, learner: string): { name: string; cls: string; until: string } | null { const c = this.cards.find((x) => x.learner === learner && !x.stopped), l = this.school.learner(learner); return c && l && this.live(c) && (this.speaks(who, learner) || this.can(who, SFM.card.issue)) ? { name: l.name, cls: this.school.cls(l.cls ?? "")?.name ?? "", until: c.until } : null; }
  /** Whose card this is, for a kiosk that a member of staff opened (ts/src/schoolkiosk.ts); null when it is not valid. */
  whose(by: string, code: string): string | null { const c = this.cards.find((x) => x.digest === sfmCode(code)); return c && this.live(c) && this.can(by, SCHOOL.kiosk.library) ? c.learner : null; }
  /** What anybody with the code may learn. */
  check(code: string): { real: boolean; valid: boolean } { const c = this.cards.find((x) => x.digest === sfmCode(code)); return { real: !!c, valid: !!c && this.live(c) }; }

  // ---- points for something good ----
  praise(by: string, learner: string, points: number, why: string): ScRes {
    if (!this.teaches(by, learner) && !this.can(by, SCHOOL.record.lead)) return sfmNo("not_allowed"); if (this.school.learner(learner)?.state !== "enrolled") return sfmNo("no_learner");
    if (!Number.isSafeInteger(points) || points < SFM.merit.points[0] || points > SFM.merit.points[1]) return sfmNo("points"); if (!why.trim()) return sfmNo("reason_missing");
    const id = `g${++this.n}`; this.merits.push({ id, learner, points, why: why.trim(), by, day: this.school.today(), back: null }); return { ok: true, id };
  }
  takeBack(by: string, id: string, why: string): ScRes { const m = this.merits.find((x) => x.id === id); if (!m || m.back) return sfmNo("state"); if (m.by !== by && !this.can(by, SCHOOL.record.lead)) return sfmNo("not_allowed"); if (!why.trim()) return sfmNo("reason_missing"); m.back = { by, why: why.trim() }; return { ok: true }; }
  merit(who: string, learner: string): { total: number; list: SfmMerit[] } | null { if (!this.speaks(who, learner) && !this.teaches(who, learner) && !this.can(who, SCHOOL.record.lead)) return null; const list = this.merits.filter((m) => m.learner === learner && !m.back); return { total: list.reduce((n, m) => n + m.points, 0), list: list.map((m) => ({ ...m })) }; }

  // ---- the portfolio ----
  /** `file`: the reference of a file kept in LynkFiles or on the device, never its content. `shows`: other learners on a picture. */
  add(by: string, d: { learner: string; kind: SfmItem["kind"]; title: string; file?: string; shows?: readonly string[] }): ScRes {
    if (!this.teaches(by, d.learner) && !this.speaks(by, d.learner) && !this.can(by, SCHOOL.record.lead)) return sfmNo("not_allowed"); if (!d.title.trim()) return sfmNo("name"); const shows = (d.shows ?? []).filter((x) => x !== d.learner); if (shows.some((x) => !this.photos(x))) return sfmNo("no_photo_yes");
    const id = `o${++this.n}`; this.items.push({ id, learner: d.learner, kind: d.kind, title: d.title.trim(), day: this.school.today(), by, file: (d.file ?? "").trim(), shows: [...new Set(shows)] }); return { ok: true, id };
  }
  remove(by: string, id: string): ScRes { const x = this.items.find((y) => y.id === id); if (!x) return sfmNo("state"); if (x.by !== by && !this.can(by, SCHOOL.record.lead)) return sfmNo("not_allowed"); this.items = this.items.filter((y) => y !== x); return { ok: true }; }
  /** A picture disappears for everyone as soon as a yes to photos of somebody on it is taken back. */
  portfolio(who: string, learner: string): SfmItem[] | null { if (!this.speaks(who, learner) && !this.teaches(who, learner) && !this.can(who, SCHOOL.record.lead)) return null; return this.items.filter((x) => x.learner === learner && x.shows.every((y) => this.photos(y))).map((x) => ({ ...x })); }
}

/** One school's totals, made inside that school. */
export interface SfmTotals { learners: number; here_bp: number | null; sessions: number; registers_open: number }
export interface SfmMember { school: string; name: string; joined: string; by: string; left: string | null; totals: () => SfmTotals }
/** A group of schools: totals for each school that said yes, nothing about a class or a learner. */
export class LiveSchoolGroup {
  members: SfmMember[] = [];
  constructor(public name: string, public today: () => string) {}
  /** The school's own head says yes. `E` stays in the school; only `totals` crosses over. */
  join(E: LiveSchool, by: string, school: string, name: string): ScRes {
    if (!E.can(by, SCHOOL.record.lead)) return sfmNo("not_allowed"); if (!name.trim() || this.members.some((m) => m.school === school && !m.left)) return sfmNo("name");
    this.members.push({ school, name: name.trim(), joined: this.today(), by, left: null, totals: () => {
      const d = E.today(), t = E.terms.find((x) => x.from <= d && d <= x.to), on = E.learners.filter((l) => l.state === "enrolled"), h = t ? on.map((l) => E.here(l.id, t.from, t.to)) : [], here = h.reduce((n, x) => n + x.here, 0), of = h.reduce((n, x) => n + x.here + x.absent, 0);
      return { learners: on.length, here_bp: of ? Math.round((here * 10_000) / of) : null, sessions: t ? E.sessions.filter((s) => s.day >= t.from && s.day <= d).length : 0, registers_open: E.isSchoolDay(d) ? E.classes.filter((c) => E.open(c.id, d).length).length : 0 };
    } }); return { ok: true, id: school };
  }
  leave(E: LiveSchool, by: string, school: string): ScRes { const m = this.members.find((x) => x.school === school && !x.left); if (!m) return sfmNo("state"); if (!E.can(by, SCHOOL.record.lead)) return sfmNo("not_allowed"); m.left = this.today(); return { ok: true }; }
  /** The schools side by side. A school with fewer than five learners shows no figures at all. */
  view(): { school: string; name: string; hidden: boolean; totals: SfmTotals | null }[] { return this.members.filter((m) => !m.left).map((m) => { const t = m.totals(), hidden = t.learners < SFM.group.least; return { school: m.school, name: m.name, hidden, totals: hidden ? null : t }; }); }
  /** The whole group: only schools whose own figures may show are in the sum, so nothing hidden can be worked out from it. */
  whole(): { schools: number; learners: number } { const v = this.view().filter((x) => x.totals); return { schools: v.length, learners: v.reduce((n, x) => n + x.totals!.learners, 0) }; }
}
