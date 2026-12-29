/** LynkJobs for the person who looks for work (build section 8B; blueprint 69.8; rules in catalog/jobs.v1.json seeker, passport and
 *  reviews): one profile, finding jobs, why a job fits in words, alerts, who may write, the work passport and rating a workplace. Always
 *  free. A match is never a score and a paid place never moves it. */
import { JOBS } from "./jobs.generated.js";
import { locDistanceM } from "./location.js";
import { jbAdd, jbContact, jbDayOk, jbDays, jbIsIn, jbKey, jbPastBad, jbWhole } from "./jobslive.js";
import type { JbJob, JbKind, JbLevel, JbPast, JbPer, JbRes, JbShares, JbShown, JbSpot, LiveJobs } from "./jobslive.js";

/** One secure address, no name or password in it. */
export const jsLinkOk = (s: string): boolean => s.length <= 300 && /^https:\/\/(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}(?:[/?#][!-~]*)?$/.test(s);
const JS = JOBS.seeker, JP = JOBS.passport, jsNo = (why: string): JbRes => ({ ok: false, why });
export interface JsProfile {
  person: string; name: string; school: string; skills: string[]; langs: string[]; note: string; country: string; spot: JbSpot | null; far: number | null; kinds: JbKind[]; remote: boolean; pay: { least: number; currency: string; per: JbPer } | null;
  from: string | null; hours: number | null; permits: string[]; access: string[]; open: (typeof JS.open_to)[number]; hide: string[]; worksAt: string | null; /** Work and school the person wrote down. */ past?: JbPast[]; /** The town the distance is measured from, as typed. */ town?: string; speak?: Record<string, JbLevel>;
}
export interface JsShown extends JbShown { id: string; person: string }
/** Somebody the person named, who writes a few words about them only when they want to. */
export interface JsRef { id: string; person: string; to: string; name: string; how: string; state: "asked" | "yes" | "no" | "back"; words: string; day: string }
export interface JsLook { words?: string; country?: string; kinds?: JbKind[]; remote?: boolean; near?: JbSpot | null; within?: number; pay?: { least: number; currency: string; per: JbPer } | null; by?: string; hours?: number; access?: string[]; permit?: boolean; today?: boolean; where?: JbJob["where"][]; /** Shown for fewer days than this. */ fresh?: number; checked?: boolean; org?: string; /** Asks for no skill. */ easy?: boolean; sort?: (typeof JS.sorts)[number] }
export interface JsFit { has: string[]; missing: string[]; nice: string[]; proved: string[]; far: number | null; fits: string[]; not: string[] }
export interface JsLine { id: string; person: string; kind: (typeof JP.kinds)[number]; what: string; from: string; to: string | null; by: string; org: string | null; proof: (typeof JS.proofs)[number]; fixes: string | null; says: string }
export interface JsShare { id: string; person: string; to: string; lines: string[]; until: string; off: boolean }
export interface JsAlert { id: string; person: string; look: JsLook; told: string[]; day: string; today: number; every: (typeof JS.every)[number]; made: string }
export interface JsNote { id: string; org: string; person: string; by: string; day: string; words: string; state: "sent" | "yes" | "no" }

export class LiveSeek {
  profiles: JsProfile[] = []; saved: { person: string; job: string }[] = []; hidden: { person: string; job: string }[] = []; alerts: JsAlert[] = []; lines: JsLine[] = []; shares: JsShare[] = []; notes: JsNote[] = [];
  refs: JsRef[] = []; shown: JsShown[] = [];
  rated: { org: string; line: string; stars: number; day: string; words: string; answer: string }[] = [];
  constructor(readonly H: LiveJobs, public told: (person: string, what: string, about: string) => void = () => undefined) {}

  // ---- the profile ----
  keep(p: JsProfile): JbRes {
    if (!p.name.trim()) return jsNo("name"); if (!/^[A-Z]{2}$/.test(p.country)) return jsNo("place"); if (p.skills.length > JS.skill_most || new Set(p.skills.map(jbKey)).size !== p.skills.length) return jsNo("skills"); if (p.from !== null && !jbDayOk(p.from)) return jsNo("start");
    if (p.pay && (!jbWhole(p.pay.least, 1) || !/^[A-Z]{3}$/.test(p.pay.currency))) return jsNo("pay"); if (jbContact(p.note) !== null) return jsNo("contact"); const past = jbPastBad(p.past ?? []); if (past) return jsNo(past); if (Object.entries(p.speak ?? {}).some(([l, v]) => !p.langs.includes(l) || !jbIsIn(JS.levels, v))) return jsNo("language"); this.profiles = [...this.profiles.filter((x) => x.person !== p.person), structuredClone(p)]; return { ok: true };
  }
  profile(person: string): JsProfile | undefined { return this.profiles.find((p) => p.person === person); }
  /** Everything about the person goes: profile, saved jobs, alerts, passport, shares and letters. Running applications are taken back first. */
  forget(person: string): void { for (const a of this.H.apps) if (a.person === person && !a.end && a.stage !== "hired") this.H.withdraw(person, a.id); const not = <T extends { person: string }>(l: T[]): T[] => l.filter((x) => x.person !== person); this.profiles = not(this.profiles); this.saved = not(this.saved); this.hidden = not(this.hidden); this.alerts = not(this.alerts); this.shares = not(this.shares); this.notes = not(this.notes); this.lines = not(this.lines); this.refs = not(this.refs).filter((x) => x.to !== person); this.shown = not(this.shown); }
  /** What goes with an application: the saved profile, with the skills that somebody proved. */
  // ---- showing own work ----
  /** A piece of the person's own work: what it is, a few words and one secure web address. Pictures join one by one, after their own check. */
  show(person: string, d: { what: string; words: string; link: string }, id: string | null = null): JbRes {
    if (!this.profile(person)) return jsNo("no_profile"); const had = id === null ? undefined : this.shown.find((x) => x.id === id && x.person === person); if (id !== null && !had) return jsNo("not_yours"); if (!d.what.trim()) return jsNo("words"); if ([...d.what, ...d.words].length > JOBS.apply.letter_most) return jsNo("long"); if (jbContact(`${d.what} ${d.words}`) !== null) return jsNo("contact"); const link = d.link.trim(); if (link && !jsLinkOk(link)) return jsNo("link");
    if (!had && this.shown.filter((x) => x.person === person).length >= JOBS.seeker.shown_most) return jsNo("too_many"); const x = { what: d.what.trim(), words: d.words.trim(), link }; if (had) { Object.assign(had, x); return { ok: true, id: had.id }; } const n = this.H.next("p"); this.shown.push({ id: n, person, ...x, pics: [] }); return { ok: true, id: n };
  }
  showPic(person: string, id: string, pic: string, on: boolean): JbRes { const x = this.shown.find((y) => y.id === id && y.person === person); if (!x) return jsNo("not_yours"); if (on && !x.pics.includes(pic) && x.pics.length >= JOBS.seeker.shown_pictures) return jsNo("too_many"); x.pics = [...x.pics.filter((p) => p !== pic), ...(on ? [pic] : [])]; return { ok: true, id }; }
  unshow(person: string, id: string): JbRes { if (!this.shown.some((y) => y.id === id && y.person === person)) return jsNo("not_yours"); this.shown = this.shown.filter((y) => y.id !== id); return { ok: true }; }
  showing(person: string): JbShown[] { return this.shown.filter((x) => x.person === person).map(({ what, words, link, pics }) => ({ what, words, link, pics: [...pics] })); }
  gives(person: string): JbShares | null { const p = this.profile(person); return p ? { name: p.name, ...(p.school ? { school: p.school } : {}), skills: [...p.skills], proved: this.proved(person), langs: [...p.langs], note: p.note, ...(p.past?.length ? { past: structuredClone(p.past) } : {}), ...(Object.keys(p.speak ?? {}).length ? { speak: { ...p.speak } } : {}), ...(this.refs.some((x) => x.person === person && x.state === "yes") ? { refs: this.refs.filter((x) => x.person === person && x.state === "yes").map((x) => ({ name: x.name, how: x.how, words: x.words })) } : {}), ...(this.shown.some((x) => x.person === person) ? { shown: this.showing(person) } : {}) } : null; }
  // ---- references: only with the yes and the own words of the person named ----
  /** to: the account of the person named; name: as that account shows itself. */
  askRef(person: string, to: string, name: string, how: string): JbRes {
    if (!this.profile(person)) return jsNo("no_profile"); if (to === person || !to) return jsNo("own_work"); if (!how.trim() || !name.trim()) return jsNo("words"); if (jbContact(how) !== null) return jsNo("contact"); const mine = this.refs.filter((x) => x.person === person && (x.state === "asked" || x.state === "yes")); if (mine.some((x) => x.to === to)) return jsNo("twice"); if (mine.length >= JS.refs_most) return jsNo("too_many");
    const id = this.H.next("r"); this.refs = this.refs.filter((x) => !(x.person === person && x.to === to)); this.refs.push({ id, person, to, name: name.trim(), how: how.trim(), state: "asked", words: "", day: this.H.today() }); this.told(to, "reference", id); return { ok: true, id };
  }
  /** The person named says yes in their own words, or no. The words are shown to the person they are about. */
  sayRef(to: string, id: string, yes: boolean, words = ""): JbRes { const x = this.refs.find((y) => y.id === id && y.to === to); if (!x) return jsNo("not_yours"); if (x.state !== "asked") return jsNo("ended"); if (yes && !words.trim()) return jsNo("words"); if ([...words].length > JOBS.apply.letter_most) return jsNo("long"); if (jbContact(words) !== null) return jsNo("contact"); x.state = yes ? "yes" : "no"; x.words = yes ? words.trim() : ""; x.day = this.H.today(); return { ok: true, id }; }
  /** Either side ends it: it goes with no later application. */
  endRef(who: string, id: string): JbRes { const x = this.refs.find((y) => y.id === id && (y.to === who || y.person === who)); if (!x) return jsNo("not_yours"); if (x.person === who) this.refs = this.refs.filter((y) => y !== x); else { x.state = "back"; x.words = ""; } return { ok: true }; }
  private proved(person: string): string[] { const wrong = new Set(this.lines.flatMap((l) => (l.fixes ? [l.fixes] : []))); return [...new Set(this.lines.filter((l) => l.person === person && l.kind === "skill" && !wrong.has(l.id)).map((l) => l.what))]; }

  // ---- finding ----
  open(j: JbJob, person: string | null = null): boolean { const p = person ? this.profile(person) : undefined, t = this.H.today(); return j.state === "open" && j.last >= t && !(j.staffFirst && t <= j.staffFirst && p?.worksAt !== j.org); }
  private far(j: JbJob, near: JbSpot | null | undefined): number | null { return near && j.spot && j.where !== "remote" ? locDistanceM([near.lat, near.lon], [j.spot.lat, j.spot.lon]) : null; }
  private paid(j: JbJob, w: { least: number; currency: string; per: JbPer }): boolean { return j.pay.currency === w.currency && j.pay.per === w.per && j.pay.max >= w.least; }
  /** A job the person put aside, or one of a business they never want to see. */
  private away(j: JbJob, person: string | null): boolean { return !!person && (this.hidden.some((x) => x.person === person && x.job === j.id) || !!this.profile(person)?.hide.includes(j.org)); }
  /** Nearest first when a place is given, otherwise the newest, unless another order was chosen; featured ones come apart and carry their label.
   *  The order never comes from who pays. By pay: only jobs paid in one currency and for one time are put against each other (the one asked for,
   *  otherwise the one most of the jobs found have); the others follow, newest first. */
  find(look: JsLook, person: string | null = null): { jobs: { id: string; far: number | null }[]; featured: string[] } {
    const words = jbKey(look.words ?? "").split(" ").filter(Boolean), t = this.H.today(), out: { id: string; far: number | null; day: string }[] = [];
    for (const j of this.H.jobs) {
      if (!this.open(j, person) || this.away(j, person) || (look.checked && !this.H.org(j.org)!.checked) || (look.org && j.org !== look.org) || (look.easy && j.must.length > 0) || (look.where?.length && !look.where.includes(j.where)) || (look.fresh && jbDays(j.opened!, t) >= look.fresh)) continue; const text = jbKey([j.title, j.words, j.town, this.H.org(j.org)!.name, ...j.must, ...j.nice].join(" ")), far = this.far(j, look.near);
      if (!words.every((w) => text.includes(w)) || (look.country && j.country !== look.country && !(look.remote && j.where === "remote")) || (look.kinds?.length && !look.kinds.includes(j.kind)) || (look.remote && j.where !== "remote")) continue;
      if ((look.near && look.within !== undefined && (far === null || far > look.within)) || (look.pay && !this.paid(j, look.pay)) || (look.by && j.start !== null && j.start > look.by) || (look.hours !== undefined && j.hours !== null && j.hours > look.hours)) continue;
      if (look.access?.some((x) => !j.access.includes(x)) || (look.permit && !j.permit) || (look.today && !((j.kind === "day" || j.kind === "shift") && j.start === t))) continue; out.push({ id: j.id, far, day: j.opened! });
    }
    const by = new Map<string, number>(), key = (id: string): string => { const p = this.H.job(id)!.pay; return `${p.currency} ${p.per}`; }; if (look.sort === "pay") for (const x of out) if (this.H.job(x.id)!.pay.per !== "none") by.set(key(x.id), (by.get(key(x.id)) ?? 0) + 1);
    const one = look.pay ? `${look.pay.currency} ${look.pay.per}` : [...by].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0], pay = (id: string): number => (key(id) === one ? -this.H.job(id)!.pay.max : 1), best = look.sort === "best" && person && this.profile(person) ? new Map(out.map((x) => { const f = this.fit(person, x.id)!; return [x.id, f.missing.length * 1_000 + f.not.length] as const; })) : null;
    out.sort((a, b) => (look.sort === "pay" ? pay(a.id) - pay(b.id) : best ? best.get(a.id)! - best.get(b.id)! : look.near && look.sort !== "new" ? (a.far === b.far ? 0 : (a.far ?? Infinity) - (b.far ?? Infinity)) : 0) || (a.day < b.day ? 1 : a.day > b.day ? -1 : a.id < b.id ? -1 : 1)); return { jobs: out.map(({ id, far }) => ({ id, far })), featured: out.filter((x) => { const f = this.H.job(x.id)!.featuredTo; return !!f && f >= t; }).map((x) => x.id) };
  }
  /** Why a job fits, and what does not, in words for the person. Never a number that says how good they are. */
  fit(person: string, id: string): JsFit | null {
    const p = this.profile(person), j = this.H.job(id); if (!p || !j) return null; const has = new Set(p.skills.map(jbKey)), pr = new Set(this.proved(person).map(jbKey)), far = this.far(j, p.spot), fits: string[] = [], not: string[] = []; const say = (known: boolean, ok: boolean, w: string): void => { if (known) (ok ? fits : not).push(w); };
    say(p.kinds.length > 0, p.kinds.includes(j.kind), "kind"); say(far !== null && p.far !== null, far !== null && p.far !== null && far <= p.far, "far"); say(j.where === "remote", p.remote, "remote"); say(p.pay !== null && j.pay.currency === p.pay.currency && j.pay.per === p.pay.per, !!p.pay && this.paid(j, p.pay), "pay");
    say(p.from !== null && j.start !== null, p.from !== null && j.start !== null && p.from <= j.start, "start"); say(p.hours !== null && j.hours !== null, (j.hours ?? 0) <= (p.hours ?? 0), "hours"); say(j.langs.length > 0, j.langs.every((l) => p.langs.includes(l)), "language"); say(p.access.length > 0, p.access.every((a) => j.access.includes(a)), "access"); say(true, p.permits.includes(j.country) || j.permit, "permit");
    return { has: j.must.filter((s) => has.has(jbKey(s))), missing: j.must.filter((s) => !has.has(jbKey(s))), nice: j.nice.filter((s) => has.has(jbKey(s))), proved: j.must.filter((s) => pr.has(jbKey(s))), far, fits, not };
  }
  /** Jobs that ask for at least one thing the person has, or that ask for nothing: fewest missing first, then the nearest. */
  forMe(person: string): string[] { const p = this.profile(person); if (!p) return []; return this.H.jobs.filter((j) => this.open(j, person) && !this.away(j, person) && !this.H.apps.some((a) => a.job === j.id && a.person === person)).map((j) => ({ j, f: this.fit(person, j.id)! })).filter(({ j, f }) => (!j.must.length || f.has.length > 0) && !f.not.includes("kind") && !f.not.includes("far")).sort((a, b) => a.f.missing.length - b.f.missing.length || (a.f.far ?? Infinity) - (b.f.far ?? Infinity) || (a.j.id < b.j.id ? -1 : 1)).map(({ j }) => j.id); }
  save(person: string, id: string, on: boolean): JbRes { if (!this.H.job(id)) return jsNo("closed"); this.saved = this.saved.filter((s) => !(s.person === person && s.job === id)); if (on) this.saved.push({ person, job: id }); return { ok: true }; }
  /** Not for me: the job is not shown again until the person brings it back. */
  hide(person: string, id: string, on: boolean): JbRes { if (!this.H.job(id)) return jsNo("closed"); this.hidden = this.hidden.filter((s) => !(s.person === person && s.job === id)); if (on) this.hidden.push({ person, job: id }); return { ok: true }; }
  /** A business the person never wants to see here, and that never finds them. */
  never(person: string, org: string, on: boolean): JbRes { const p = this.profile(person); if (!p) return jsNo("no_profile"); if (!this.H.org(org)) return jsNo("gone"); p.hide = p.hide.filter((x) => x !== org); if (on) p.hide.push(org); return { ok: true }; }

  // ---- alerts ----
  alert(person: string, look: JsLook, every: JsAlert["every"] = "day"): JbRes { if (!jbIsIn(JS.every, every)) return jsNo("what"); if (this.alerts.filter((a) => a.person === person).length >= JS.alerts_most) return jsNo("too_many"); const id = this.H.next("w"); this.alerts.push({ id, person, look: structuredClone(look), told: this.find(look, person).jobs.map((j) => j.id), day: this.H.today(), today: 0, every, made: this.H.today() }); return { ok: true, id }; }
  often(person: string, id: string, every: JsAlert["every"]): JbRes { const a = this.alerts.find((x) => x.id === id && x.person === person); if (!a || !jbIsIn(JS.every, every)) return jsNo("not_yours"); a.every = every; return { ok: true }; }
  stop(person: string, id: string): JbRes { const n = this.alerts.length; this.alerts = this.alerts.filter((a) => !(a.id === id && a.person === person)); return n === this.alerts.length ? jsNo("not_yours") : { ok: true }; }
  /** New jobs since last time: each once for a person, however many searches find it, and never more in a day than allowed; the rest wait for tomorrow. */
  ring(): number {
    const t = this.H.today(); let n = 0; for (const a of this.alerts) if (a.day !== t) { a.day = t; a.today = 0; }
    for (const a of this.alerts) if (a.every !== "week" || jbDays(a.made, t) % 7 === 0) for (const { id } of this.find(a.look, a.person).jobs) { const mine = this.alerts.filter((x) => x.person === a.person); if (mine.some((x) => x.told.includes(id) && x !== a)) { if (!a.told.includes(id)) a.told.push(id); continue; } if (a.told.includes(id) || this.H.apps.some((x) => x.job === id && x.person === a.person)) continue; if (mine.reduce((s, x) => s + x.today, 0) >= JS.alerts_day) break; a.told.push(id); a.today++; n++; this.told(a.person, "alert", id); }
    return n;
  }

  // ---- a business looks for people ----
  /** Only people who opened their profile to such a business, and never to the one they work for or shut out. No name before they say yes. */
  people(by: string, org: string, want: { skills?: string[]; country?: string; near?: JbSpot; within?: number }): { key: string; skills: string[]; proved: string[]; langs: string[]; from: string | null }[] {
    if (!this.H.may(by, org, JOBS.apply.decide)) return []; const o = this.H.org(org)!, need = (want.skills ?? []).map(jbKey);
    return this.profiles.filter((p) => this.sees(p, org, o.checked) && (!want.country || p.country === want.country) && need.every((s) => p.skills.some((x) => jbKey(x) === s)) && (!want.near || want.within === undefined || (p.spot !== null && locDistanceM([want.near.lat, want.near.lon], [p.spot.lat, p.spot.lon]) <= want.within))).map((p) => ({ key: this.keyOf(p.person), skills: [...p.skills], proved: this.proved(p.person), langs: [...p.langs], from: p.from })).sort((a, b) => (a.key < b.key ? -1 : 1));
  }
  private keys = new Map<string, string>();
  private keyOf(person: string): string { let k = this.keys.get(person); if (!k) this.keys.set(person, (k = this.H.next("k"))); return k; }
  private sees(p: JsProfile, org: string, checked: boolean): boolean { return p.open !== "nobody" && p.worksAt !== org && !p.hide.includes(org) && (p.open === "everyone" || checked); }
  write(by: string, org: string, key: string, words: string): JbRes {
    if (!this.H.may(by, org, JOBS.apply.decide)) return jsNo("not_allowed"); const o = this.H.org(org)!, person = [...this.keys].find(([, k]) => k === key)?.[0], p = person ? this.profile(person) : undefined, t = this.H.today(); if (!o.checked) return jsNo("not_checked"); if (!p || !this.sees(p, org, true)) return jsNo("gone"); if (!words.trim()) return jsNo("words"); if (jbContact(words) !== null) return jsNo("contact");
    const mine = this.notes.filter((n) => n.org === org); if (mine.some((n) => n.person === p.person && (n.state !== "yes" && jbDays(n.day, t) < 90))) return jsNo("twice"); if (this.notes.filter((n) => n.person === p.person && n.day === t).length >= JS.contacts_day) return jsNo("later"); const most = this.H.plan(org).contacts; if (most !== null && mine.filter((n) => n.day.slice(0, 7) === t.slice(0, 7)).length >= most) return jsNo("plan");
    const id = this.H.next("n"); this.notes.push({ id, org, person: p.person, by, day: t, words: words.trim(), state: "sent" }); this.told(p.person, "wrote", org); return { ok: true, id };
  }
  /** The person's answer; only a yes shows their name to that business. */
  say(person: string, id: string, yes: boolean): JbRes { const n = this.notes.find((x) => x.id === id && x.person === person); if (!n) return jsNo("not_yours"); if (n.state !== "sent") return jsNo("ended"); n.state = yes ? "yes" : "no"; return { ok: true }; }
  answered(by: string, org: string): { id: string; state: string; name: string | null }[] { return this.H.may(by, org, JOBS.apply.decide) ? this.notes.filter((n) => n.org === org).map((n) => ({ id: n.id, state: n.state, name: n.state === "yes" ? this.profile(n.person)?.name ?? null : null })) : []; }

  // ---- the work passport ----
  /** Written only by who confirms it: a business about its own work, a school or a licensed partner. fixes: the line this one puts right. */
  confirm(d: Omit<JsLine, "id" | "says">): JbRes {
    if (!jbIsIn(JP.kinds, d.kind) || !d.what.trim() || !jbDayOk(d.from) || (d.to !== null && (!jbDayOk(d.to) || d.to < d.from))) return jsNo("what"); if (d.proof === "employer" && (!d.org || !this.H.may(d.by, d.org, JOBS.job.approve))) return jsNo("not_allowed"); if (this.H.staff.some((s) => s.id === d.by && s.id === d.person)) return jsNo("own_work");
    if (d.fixes !== null) { const o = this.lines.find((l) => l.id === d.fixes); if (!o || o.person !== d.person || o.org !== d.org || this.lines.some((l) => l.fixes === d.fixes)) return jsNo("what"); } const id = this.H.next("l"); this.lines.push({ ...structuredClone(d), what: d.what.trim(), id, says: "" }); return { ok: true, id };
  }
  /** The person writes that a line is wrong; the line stays and their words stand with it. */
  wrong(person: string, id: string, words: string): JbRes { const l = this.lines.find((x) => x.id === id && x.person === person); if (!l) return jsNo("not_yours"); if (!words.trim()) return jsNo("words"); l.says = words.trim(); return { ok: true }; }
  passport(person: string): (JsLine & { replaced: boolean })[] { return this.lines.filter((l) => l.person === person).map((l) => ({ ...l, replaced: this.lines.some((x) => x.fixes === l.id) })).sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : a.id < b.id ? -1 : 1)); }
  share(person: string, to: string, lines: string[], days: number): JbRes { if (!to.trim() || !lines.length || lines.some((x) => !this.lines.some((l) => l.id === x && l.person === person))) return jsNo("what"); if (!jbWhole(days, 1) || days > JP.share_most_days) return jsNo("days"); const id = this.H.next("s"); this.shares.push({ id, person, to: to.trim(), lines: [...lines], until: jbAdd(this.H.today(), days), off: false }); return { ok: true, id }; }
  unshare(person: string, id: string): JbRes { const s = this.shares.find((x) => x.id === id && x.person === person); if (!s) return jsNo("not_yours"); s.off = true; return { ok: true }; }
  /** What the one receiver sees while the share runs: the chosen lines, a correction beside its line, and the person's own words. */
  shared(id: string, to: string): JsLine[] | null { const s = this.shares.find((x) => x.id === id); return !s || s.off || s.to !== to || s.until < this.H.today() ? null : this.lines.filter((l) => l.person === s.person && (s.lines.includes(l.id) || (l.fixes !== null && s.lines.includes(l.fixes)))).map((l) => ({ ...l })); }

  // ---- rating a workplace ----
  /** Only somebody whose passport says they worked there, once a year; the rating keeps the line, never the name. */
  rate(person: string, org: string, stars: number, words = ""): JbRes {
    const t = this.H.today(), l = this.lines.find((x) => x.person === person && x.org === org && (x.kind === "job" || x.kind === "shift") && x.proof === "employer"); if (!l) return jsNo("not_worked"); if (!jbWhole(stars, 1) || stars > JOBS.reviews.most) return jsNo("marks"); if (jbContact(words) !== null) return jsNo("contact");
    const mine = new Set(this.lines.filter((x) => x.person === person && x.org === org).map((x) => x.id)); if (this.rated.some((r) => r.org === org && mine.has(r.line) && jbDays(r.day, t) < 365)) return jsNo("twice"); this.rated.push({ org, line: l.id, stars, day: t, words: words.trim(), answer: "" }); return { ok: true };
  }
  /** The business answers what somebody wrote; the rating itself never changes and nobody learns who wrote it. Only while ratings show. */
  reply(by: string, org: string, words: string, answer: string): JbRes { if (!this.H.may(by, org, JOBS.job.approve)) return jsNo("not_allowed"); const r = this.rating(org) && this.rated.find((x) => x.org === org && x.words === words && words); if (!r) return jsNo("gone"); if (!answer.trim()) return jsNo("words"); if (jbContact(answer) !== null) return jsNo("contact"); r.answer = answer.trim(); return { ok: true }; }
  /** Nothing below five. The average in hundredths, the words without who or when. */
  rating(org: string): { all: number; from: number; words: { words: string; answer: string }[] } | null { const l = this.rated.filter((r) => r.org === org), n = l.length; if (n < JOBS.reviews.from) return null; return { all: Math.floor((l.reduce((s, r) => s + r.stars, 0) * 200 + n) / (n * 2)), from: n, words: l.filter((r) => r.words).map((r) => ({ words: r.words, answer: r.answer })).sort((a, b) => (a.words < b.words ? -1 : 1)) }; }
}
