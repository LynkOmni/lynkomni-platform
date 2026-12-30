/** LynkHub on the page (build section 11): the same rules as core/hub.py (shared cases: contract/vectors/developers.v1.json hub) and the same
 *  steps as services/hub.py, on practice businesses. An app is joined only after exactly what runs was looked at and the business said yes
 *  to each permission by name; on leaving everything stops at once and the app has to say the data is gone. */
import { DEVELOPERS } from "./developers.generated.js";
import { DEV_EVENTS, devEndpointProblem, devMay, devWrites } from "./devrules.js";
import type { DevApp, DevHook, LiveDev } from "./devlive.js";

const HB = DEVELOPERS.hub, HB_DAY = 86400;
export interface HbAsk { why: string; needed: boolean }
export interface HbPrice { cents: number; period: string }
export interface HbPage { name: string; short: string; long: string; notes: string; kind: string; group: string; seen_by: string; privacy: string; help: string; permissions: Record<string, HbAsk>; price: HbPrice | null; leave_hook: string; more?: HbMore }
export interface HbPlan extends HbPrice { name: string }
/** What a page may hold besides: pictures, the languages the app speaks, its words in other languages, more plans, two more addresses. */
export interface HbMore { logo: string; shots: { src: string; alt: string }[]; langs: string[]; texts: Record<string, { short: string; long: string }>; plans: HbPlan[]; terms: string; video: string; demo?: string }
export const hbMore = (): HbMore => ({ logo: "", shots: [], langs: [], texts: {}, plans: [], terms: "", video: "" });
export type HbState = "draft" | "sent" | "checking" | "returned" | "listed" | "paused" | "removed";
export interface HbRow { app: string; state: HbState; live: HbPage | null; draft: HbPage | null; mark: string; looked: number; version: number; sent: number | null; yes: number; note: string; test: { id: string; answered: boolean } | null; invited: string[]; rest?: boolean; appeal?: string; news: { n: number; notes: string; at: number }[] }
export interface HbJoined { app: string; business: string; at: number; ends: number | null; left: number | null; price: HbPrice | null }
export interface HbLeft { id: string; app: string; business: string; at: number; done: number | null; late: boolean }
export interface HbReview { app: string; business: string; stars: number; words: string; at: number; answer?: string }
export type HbRisk = "low" | "middle" | "high";
export type HbWhy = "owner" | "changed" | "tried" | "early" | "needed" | "trial_reads" | "copy_on" | "copy_many" | "terms" | "closed" | "gone" | "mend" | "nothing";
export type HbDone<X = object> = ({ ok: true } & X) | { ok: false; why: HbWhy };
const hbNo = (why: HbWhy): { ok: false; why: HbWhy } => ({ ok: false, why });

const HB_REACH = /[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+\.[\p{L}\p{N}_]+|\+?\d[\d\s().-]{7,}\d|https?:\/\/|www\./iu;
const hbHas = (text: string, w: string): boolean => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(text);
const hbLen = (v: unknown, k: "name" | "short" | "long" | "notes" | "why"): boolean => { const n = typeof v === "string" ? [...v.trim()].length : -1, [lo, hi] = HB.listing[k]; return n >= lo && n <= hi; };
export const hbPriceOk = (p: HbPrice): boolean => Number.isSafeInteger(p.cents) && p.cents > 0 && p.cents <= 1e8 && (HB.offers.periods as readonly string[]).includes(p.period);
/** Every problem of an app's page at once, each with its place. */
export function hbProblems(x: Partial<HbPage>, scopes: readonly string[]): [string, string][] {
  const T = ["name", "short", "long", "notes"] as const, bad: [string, string][] = T.filter((k) => !hbLen(x[k], k)).map((k) => [k, "length"]);
  if (!(HB.kinds as readonly string[]).includes(x.kind ?? "")) bad.push(["kind", "choose"]); if (!(HB.groups as readonly string[]).includes(x.group ?? "")) bad.push(["group", "choose"]); if (!(HB.seen_by as readonly string[]).includes(x.seen_by ?? "")) bad.push(["seen_by", "choose"]);
  for (const k of T) { const v = x[k]; if (typeof v !== "string") continue; for (const w of HB.never) if (hbHas(v, w)) bad.push([k, `never_say:${w}`]); if (HB_REACH.test(v)) bad.push([k, "reach_outside"]); }
  for (const k of ["privacy", "help"] as const) if (typeof x[k] !== "string" || devEndpointProblem(x[k]!)) bad.push([k, "address"]);
  const asks = x.permissions ?? {}; for (const s of [...new Set([...scopes, ...Object.keys(asks)])].sort()) { const a = asks[s]; if (!scopes.includes(s)) bad.push([`permissions.${s}`, "not_asked"]); else if (!a || !hbLen(a.why, "why") || typeof a.needed !== "boolean") bad.push([`permissions.${s}`, "why"]); }
  if (Object.keys(asks).length && !Object.values(asks).some((a) => a.needed === true)) bad.push(["permissions", "none_needed"]); if (x.price && !hbPriceOk(x.price)) bad.push(["price", "price"]); return bad;
}
/** Every problem of what a page holds besides; the languages are the interface languages of LynkOmni. */
export function hbMoreProblems(m: HbMore, langs: readonly string[]): [string, string][] {
  const M = HB.more, bad: [string, string][] = [], n = (s: string): number => [...s.trim()].length, words = (at: string, v: string): void => { for (const w of HB.never) if (hbHas(v, w)) bad.push([at, `never_say:${w}`]); if (HB_REACH.test(v)) bad.push([at, "reach_outside"]); };
  if (m.langs.some((l) => !langs.includes(l)) || m.langs.length > M.languages) bad.push(["langs", "choose"]);
  for (const [l, x] of Object.entries(m.texts).sort(([a], [b]) => (a < b ? -1 : 1))) { if (!langs.includes(l)) bad.push([`texts.${l}`, "choose"]); for (const k of ["short", "long"] as const) { if (!hbLen(x[k], k)) bad.push([`texts.${l}`, `length:${k}`]); words(`texts.${l}`, x[k]); } }
  if (m.plans.length > M.plans) bad.push(["plans", "too_many"]); m.plans.forEach((p) => { if (n(p.name) < M.plan_name[0]! || n(p.name) > M.plan_name[1]!) bad.push(["plans", "length:plan"]); else if (!hbPriceOk({ cents: p.cents, period: p.period })) bad.push(["plans", "price"]); words("plans", p.name); }); if (new Set(m.plans.map((p) => p.name.trim().toLowerCase())).size < m.plans.length) bad.push(["plans", "taken"]);
  if (m.shots.length > M.pictures) bad.push(["shots", "too_many"]); if (m.shots.some((x) => n(x.alt) < M.alt[0]! || n(x.alt) > M.alt[1]!)) bad.push(["shots", "length:alt"]); for (const k of ["terms", "video", "demo"] as const) if (m[k] && devEndpointProblem(m[k]!)) bad.push([k, "address"]); return bad;
}
/** The short and the long text in the reader's language when the developer wrote it, else the first ones. */
export const hbWords = (p: HbPage, lang: string): { short: string; long: string } => p.more?.texts[lang] ?? { short: p.short, long: p.long };
export const hbPersonal = (s: string): boolean => (HB.personal_apis as readonly string[]).includes(s.split(":")[0]!);
export const hbRisk = (scopes: readonly string[]): HbRisk => (scopes.some(devWrites) ? "high" : scopes.some(hbPersonal) ? "middle" : "low");
export const hbPeople = (scopes: readonly string[]): number => (hbRisk(scopes) === "low" ? HB.people.reads : HB.people.changes_or_personal);
export function hbStars(given: readonly number[]): { reviews: number; tenths: number | null } { const n = given.length; return { reviews: n, tenths: n < HB.reviews.shown_from ? null : Math.floor((given.reduce((a, b) => a + b, 0) * 20 + n) / (2 * n)) }; }
export interface HbFound { name: string; short: string; long: string; kind: string; group: string; quality: boolean; about: string }
/** How well the words fit, then checked quality, then the name. Never paid. */
export function hbFind<A extends HbFound>(apps: readonly A[], words = "", group = "", kind = ""): A[] {
  const ask = (words.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).filter((w) => [...w].length > 1), low = (s: string): string => s.toLowerCase();
  return apps.filter((a) => (!group || a.group === group) && (!kind || a.kind === kind)).map((a) => ({ a, fit: ask.reduce((n, w) => n + (low(a.name).includes(w) ? 3 : low(a.short).includes(w) ? 2 : low(`${a.long} ${a.about}`).includes(w) ? 1 : 0), 0) })).filter((x) => !ask.length || x.fit)
    .sort((x, y) => y.fit - x.fit || Number(y.a.quality) - Number(x.a.quality) || (low(x.a.name) < low(y.a.name) ? -1 : low(x.a.name) > low(y.a.name) ? 1 : 0)).map((x) => x.a);
}

export interface HbShown extends HbFound { app: string; page: HbPage; risk: HbRisk; looked: number; stars: { reviews: number; tenths: number | null }; news: HbRow["news"] }
export class LiveHub {
  rows: HbRow[] = []; joined: HbJoined[] = []; gone: HbLeft[] = []; reviews: HbReview[] = []; reports: { app: string; business: string; why: string; words: string; at: number }[] = [];
  constructor(private X: LiveDev) { X.gate = (b, a, s) => this.inside(a, b) !== undefined && s in (this.row(a)?.live?.permissions ?? {}); }
  row(app: string): HbRow | undefined { return this.rows.find((r) => r.app === app); }
  inside(app: string, business: string): HbJoined | undefined { return this.joined.find((j) => j.app === app && j.business === business && j.left === null); }
  private mine(app: string, who: string): DevApp | null { const a = this.X.app(app); return a && devMay(this.X.role(a, who) ?? "", "team") ? a : null; }
  private hook(a: DevApp, p: HbPage | null): DevHook | undefined { return a.hooks.find((h) => h.id === p?.leave_hook && h.on === "on"); }
  private mark(p: HbPage, a: DevApp): string { return JSON.stringify([p.kind, p.leave_hook, p.price, ...(p.more?.plans.length ? [p.more.plans.map((x) => [x.cents, x.period])] : []), Object.entries(p.permissions).map(([s, v]) => [s, v.needed]).sort(), a.rules.filter((r) => r.on).map((r) => JSON.stringify([r.when, r.do, r.how, r.fields])).sort()]); }

  /** A way to reach somebody outside, in a text meant for everyone. */
  reaches(text: string): boolean { return HB_REACH.test(text); }

  // ---- the developer
  write(app: string, who: string, page: HbPage): HbDone {
    if (!this.mine(app, who)) return hbNo("owner"); const r = this.row(app); if (r) { r.draft = page; r.sent = null; } else this.rows.push({ app, state: "draft", live: null, draft: page, mark: "", looked: 0, version: 0, sent: null, yes: 0, note: "", test: null, invited: [], news: [] }); return { ok: true };
  }
  /** The leave notice with a made-up business: the practice server answers it like a real one. */
  testLeave(app: string, who: string): HbDone { const a = this.mine(app, who), r = this.row(app); if (!a || !r) return hbNo("owner"); if (!this.hook(a, r.draft ?? r.live)) return hbNo("mend"); r.test = { id: `lv${this.X.next()}`, answered: this.X.server === 200 }; return r.test.answered ? { ok: true } : hbNo("gone"); }
  /** The interface languages, handed in by the page. */
  langs: readonly string[] = [];
  problems(app: string): [string, string][] {
    const a = this.X.app(app), r = this.row(app), p = r?.draft ?? r?.live; if (!a || !r || !p) return []; const A = HB.automatic, from = this.X.now() - A.test_days * HB_DAY;
    const bad = [...hbProblems(p, a.scopes), ...(p.more ? hbMoreProblems(p.more, this.langs) : [])], l = this.X.log.filter((q) => q.app === app && q.at > from), t = l.filter((q) => q.env === "test"), good = t.filter((q) => q.status < 400).length, wrong = t.length - good;
    if (this.rows.some((o) => o.app !== app && o.live && o.live.name.trim().toLowerCase() === p.name.trim().toLowerCase())) bad.push(["name", "taken"]); if (!this.hook(a, p)) bad.push(["leave_hook", "address"]);
    const used = new Set([...l.filter((q) => q.status < 400).map((q) => q.scope), ...a.hooks.flatMap((h) => h.sends.filter((s) => s.state === "confirmed").map((s) => `${DEV_EVENTS[s.type]!.api}:${DEV_EVENTS[s.type]!.scope}`))]);
    if (good < A.good_calls) bad.push(["practice", "too_few"]); if (wrong * 100 > A.most_bad_percent * t.length) bad.push(["practice", "too_many_bad"]);
    for (const s of a.scopes) if (!used.has(s)) bad.push([`permissions.${s}`, "never_used"]); if (!r.test?.answered) bad.push(["leave", "not_answered"]); return bad;
  }
  send(app: string, who: string): HbDone<{ listed: boolean }> {
    const a = this.mine(app, who), r = this.row(app); if (!a || !r) return hbNo("owner"); if (!r.draft || r.sent !== null) return hbNo("nothing"); if (this.problems(app).length) return hbNo("mend");
    if (r.live && r.state === "listed" && this.mark(r.draft, a) === r.mark && this.X.now() - r.looked < (HB.people.again_after_days - 60) * HB_DAY) { this.publish(r, a, r.looked); return { ok: true, listed: true }; }
    r.sent = this.X.now(); r.yes = 0; r.note = ""; if (r.state !== "listed" && r.state !== "paused") r.state = "sent"; return { ok: true, listed: false };
  }
  /** One reviewer's answer; each call is another person. A no sends it back with its reason. */
  look(app: string, yes: boolean, note = ""): HbState | null {
    const r = this.row(app), a = this.X.app(app); if (!r || !a || !r.draft || r.sent === null) return null; if (!yes) { r.sent = null; r.note = note; if (!r.live) r.state = "returned"; return r.state; }
    r.yes++; if (r.yes < hbPeople(Object.keys(r.draft.permissions))) { if (r.state === "sent") r.state = "checking"; return r.state; } this.publish(r, a, this.X.now()); return r.state;
  }
  private publish(r: HbRow, a: DevApp, looked: number): void { r.live = r.draft; r.draft = null; r.sent = null; r.mark = this.mark(r.live!, a); r.looked = looked; r.version++; r.news.unshift({ n: r.version, notes: r.live!.notes, at: this.X.now() }); r.state = "listed"; }
  /** Is what runs still what was looked at? */
  current(app: string): boolean { const r = this.row(app), a = this.X.app(app); return !!r?.live && !!a && [...a.scopes].sort().join() === Object.keys(r.live.permissions).sort().join() && this.mark(r.live, a) === r.mark; }
  figures(app: string): { inside: number; trying: number; left: number } { const j = this.joined.filter((x) => x.app === app && x.left === null); return { inside: j.filter((x) => x.ends === null).length, trying: j.filter((x) => x.ends !== null).length, left: this.gone.filter((g) => g.app === app).length }; }

  // ---- the business
  show(app: string): HbShown | null { const r = this.row(app), p = r?.live; return r && p ? { app, page: p, name: p.name, short: p.short, long: p.long, kind: p.kind, group: p.group, about: Object.keys(p.permissions).join(" ").replace(/[:.]/g, " "), quality: this.missing(app).length === 0, risk: hbRisk(Object.keys(p.permissions)), looked: r.looked, stars: hbStars(this.reviews.filter((v) => v.app === app).map((v) => v.stars)), news: r.news } : null; }
  find(business: string, words = "", group = "", kind = ""): HbShown[] { return hbFind(this.rows.filter((r) => r.state === "listed" && r.live && (r.live.seen_by === "everyone" || r.invited.includes(business))).map((r) => this.show(r.app)!), words, group, kind); }
  /** Why this business may not come in now, or null. */
  mayJoin(business: string, app: string): HbWhy | null { const r = this.row(app), p = r?.live; return !r || !p || r.state !== "listed" || (p.seen_by === "invited" && !r.invited.includes(business)) ? "closed" : this.current(app) ? null : "changed"; }
  /** terms: the address of the app's own terms the person said yes to, exactly as it is shown. */
  join(business: string, app: string, scopes: readonly string[], trial = false, plan = "", terms = ""): HbDone<{ ends: number | null }> {
    const why = this.mayJoin(business, app), p = this.row(app)?.live; if (why || !p) return hbNo(why ?? "closed");
    if (trial && scopes.some(devWrites)) return hbNo("trial_reads"); if (scopes.some((s) => !(s in p.permissions)) || !scopes.length || Object.entries(p.permissions).some(([s, v]) => v.needed && !(trial && devWrites(s)) && !scopes.includes(s))) return hbNo("needed");
    const old = this.joined.find((j) => j.app === app && j.business === business); if (trial && old) return hbNo("tried"); if ((p.more?.terms ?? "") && terms !== p.more?.terms) return hbNo("terms"); const t = this.X.now(), ends = trial ? t + HB.trial.days * HB_DAY : null;
    if (old) { this.stop(business, app); this.joined = this.joined.filter((j) => j !== old); } this.joined.push({ app, business, at: t, ends, left: null, price: trial ? null : (plan && p.more?.plans.find((x) => x.name === plan)) || this.priceFor(app, business) }); for (const s of scopes) this.X.allow(business, app, s, true); return { ok: true, ends };
  }
  /** One yes for several businesses of a person: all of them or none. */
  joinAll(businesses: readonly string[], app: string, scopes: readonly string[], terms = ""): HbDone { const l = businesses.filter((b) => !this.inside(app, b)); for (const b of l) { const r = this.join(b, app, scopes, false, "", terms); if (!r.ok) { for (const x of l) if (x !== b && this.inside(app, x)) { this.stop(x, app); this.joined = this.joined.filter((j) => j.app !== app || j.business !== x); } return r; } } return { ok: true }; }
  offers: { id: string; app: string; business: string; price: HbPrice; ends: number; state: "open" | "accepted" | "declined" }[] = [];
  /** A price for one business; the owner or a manager answers it. */
  offer(app: string, who: string, business: string, price: HbPrice, days = 30): HbDone { const r = this.row(app); if (!this.mine(app, who) || !r?.live) return hbNo("owner"); if (!hbPriceOk(price)) return hbNo("mend"); this.offers = this.offers.filter((o) => o.app !== app || o.business !== business || o.state !== "open"); if (r.live.seen_by === "invited" && !r.invited.includes(business)) r.invited.push(business); this.offers.push({ id: `of${this.X.next()}`, app, business, price, ends: this.X.now() + days * HB_DAY, state: "open" }); return { ok: true }; }
  answer(id: string, yes: boolean): HbDone { const o = this.offers.find((x) => x.id === id && x.state === "open" && x.ends > this.X.now()); if (!o) return hbNo("gone"); o.state = yes ? "accepted" : "declined"; return { ok: true }; }
  priceFor(app: string, business: string): HbPrice | null { return this.offers.find((o) => o.app === app && o.business === business && o.state === "accepted" && o.ends > this.X.now())?.price ?? this.row(app)?.live?.price ?? null; }
  /** What is missing for checked quality, from the app's own figures. */
  missing(app: string): string[] {
    const Q = HB.quality, from = this.X.now() - Q.days * HB_DAY, l = this.X.log.filter((q) => q.app === app && q.env === "live" && q.at > from), n = (this.X.app(app)?.hooks ?? []).filter((h) => h.env === "live").flatMap((h) => h.sends).filter((x) => x.state === "confirmed" || x.state === "failed"), out: string[] = [];
    if (l.length < Q.least_calls) out.push("calls"); if (l.filter((q) => q.status >= 400).length * 100 > Q.most_bad_percent * l.length) out.push("bad"); if (n.length && n.filter((x) => x.state === "confirmed").length * 100 < Q.least_notices_percent * n.length) out.push("notices");
    const s = hbStars(this.reviews.filter((v) => v.app === app).map((v) => v.stars)); if (s.tenths === null || s.tenths < Q.least_stars_tenths) out.push("stars"); if (this.gone.some((g) => g.app === app && g.late)) out.push("leaves"); return out;
  }
  private stop(business: string, app: string): void { for (const s of [...this.X.gives(business, app)]) this.X.allow(business, app, s, false); for (const r of this.X.app(app)?.rules ?? []) { r.yes = r.yes.filter((b) => b !== business); for (const x of r.runs) if (x.from === business && x.state === "waiting") { x.state = "failed"; x.code = "no_consent"; } } }
  /** LynkOmni takes an app away: nobody new, and everything it was allowed stops everywhere. */
  remove(app: string): void { const r = this.row(app); if (!r) return; for (const j of [...this.joined]) if (j.app === app && j.left === null) this.leave(j.business, app); r.state = "removed"; }
  leave(business: string, app: string): HbDone { const j = this.inside(app, business); if (!j) return hbNo("gone"); j.left = this.X.now(); this.stop(business, app); this.gone.unshift({ id: `lv${this.X.next()}`, app, business, at: j.left, done: null, late: false }); return { ok: true }; }
  /** The app says that everything of this business is gone. */
  deleted(id: string): void { const g = this.gone.find((x) => x.id === id); if (!g) return; g.done ??= this.X.now(); g.late = false; const r = this.row(g.app); if (r?.state === "paused" && !r.rest && !this.gone.some((x) => x.app === g.app && x.late)) r.state = "listed"; }
  deleteBy(g: HbLeft): number { return g.at + HB.leave.answer_days * HB_DAY; }
  review(business: string, app: string, stars: number, words: string): HbDone {
    const j = this.joined.find((x) => x.app === app && x.business === business), t = this.X.now(); if (!j || t - j.at < HB.reviews.after_days * HB_DAY || !this.X.log.some((q) => q.app === app && q.business === business && q.env === "live" && q.status < 400)) return hbNo("early");
    if (!Number.isInteger(stars) || stars < 1 || stars > 5 || [...words].length > HB.reviews.words[1] || HB_REACH.test(words)) return hbNo("mend"); this.reviews = this.reviews.filter((v) => v.app !== app || v.business !== business); this.reviews.unshift({ app, business, stars, words: words.trim(), at: t }); return { ok: true };
  }
  report(business: string, app: string, why: string, words: string): HbDone { if (!(HB.reports as readonly string[]).includes(why)) return hbNo("mend"); this.reports.push({ app, business, why, words: [...words].slice(0, 1000).join(""), at: this.X.now() }); return { ok: true }; }
  /** Trials that end, answers that are late, and checks that are too old. */
  tick(): void {
    const t = this.X.now(); for (const j of [...this.joined]) if (j.left === null && j.ends !== null && j.ends <= t) this.leave(j.business, j.app);
    for (const g of this.gone) if (g.done === null && t >= this.deleteBy(g)) { g.late = true; const r = this.row(g.app); if (r?.state === "listed") r.state = "paused"; }
    for (const r of this.rows) if (r.state === "listed" && t - r.looked >= (HB.people.again_after_days + HB.people.grace_days) * HB_DAY) r.state = "paused";
  }
}
