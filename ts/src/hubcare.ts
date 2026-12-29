/** Beside LynkHub's list (build section 11; rules in catalog/hub.v1.json care; the cloud's own copy is services/hub_care.py): what a business
 *  saved, compares and asks, how a review helps and is answered, why it left, and what the developer sees of it. Figures are totals; a
 *  searched word or a reason shows only from the number of times the register says, and never who. */
import { DEVELOPERS } from "./developers.generated.js";
import { devMay, devWrites } from "./devrules.js";
import type { LiveDev } from "./devlive.js";
import type { HbDone, HbReview, HbShown, HbWhy, LiveHub } from "./hublive.js";

const HC = DEVELOPERS.hub.care, HC_DAY = 86400;
export type HcSort = (typeof HC.sorts)[number];
export interface HcSeek { words?: string; group?: string; kind?: string; works?: string; risk?: string; price?: string; lang?: string; stars?: boolean; quality?: boolean; sort?: string }
export interface HcAsk { id: string; app: string; business: string; text: string; at: number; answer: string; answered: number | null }
const hcNo = (why: HbWhy): { ok: false; why: HbWhy } => ({ ok: false, why });
const hcLen = (t: string, [a, b]: readonly number[]): boolean => { const n = [...t.trim()].length; return n >= a! && n <= b!; };
export const hcApis = (x: HbShown): string[] => [...new Set(Object.keys(x.page.permissions).map((s) => s.split(":")[0]!))].sort();
/** The list after every choice of the person, in the order chosen. Money never moves it. */
export function hcSeek(l: readonly HbShown[], q: HcSeek): HbShown[] {
  const out = l.filter((x) => (!q.works || hcApis(x).includes(q.works)) && (!q.risk || x.risk === q.risk) && (!q.price || (q.price === "free") === (x.page.price === null)) && (!q.stars || (x.stars.tenths ?? 0) >= HC.stars_at_least) && (!q.quality || x.quality)), name = (a: HbShown, b: HbShown): number => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0);
  return q.sort === "newest" ? [...out].sort((a, b) => (b.news[0]?.at ?? 0) - (a.news[0]?.at ?? 0) || name(a, b)) : q.sort === "stars" ? [...out].sort((a, b) => (b.stars.tenths ?? -1) - (a.stars.tenths ?? -1) || b.stars.reviews - a.stars.reviews || name(a, b)) : q.sort === "name" ? [...out].sort(name) : out;
}
/** How many gave each number of stars, five first. */
export const hcSpread = (l: readonly HbReview[]): { stars: number; n: number }[] => [5, 4, 3, 2, 1].map((stars) => ({ stars, n: l.filter((r) => r.stars === stars).length }));

export class HubCare {
  saved = new Map<string, string[]>(); beside: string[] = []; asks: HcAsk[] = []; helped = new Map<string, string[]>(); private seen = new Map<string, number>(); private words = new Map<string, number>(); private why: { app: string; reason: string }[] = [];
  constructor(private X: LiveDev, private H: LiveHub) {}
  private mine(app: string, who: string): boolean { const a = this.X.app(app); return !!a && devMay(this.X.role(a, who) ?? "", "team"); }
  private day(back = 0): string { return new Date((this.X.now() - back * HC_DAY) * 1000).toISOString().slice(0, 10); }

  // ---- the business
  keep(business: string, app: string): void { const l = this.saved.get(business) ?? []; this.saved.set(business, l.includes(app) ? l.filter((x) => x !== app) : [...l, app]); }
  kept(business: string): HbShown[] { return (this.saved.get(business) ?? []).map((a) => this.H.show(a)).filter((x): x is HbShown => !!x); }
  /** Two or three beside each other; one more takes the place of the first. */
  put(app: string): void { this.beside = this.beside.includes(app) ? this.beside.filter((x) => x !== app) : [...this.beside, app].slice(-HC.compare); }
  /** Apps not joined yet that need only services this business already lets an app read. */
  suits(business: string): HbShown[] {
    const has = new Set<string>(); for (const j of this.H.joined) if (j.business === business && j.left === null) for (const s of this.X.gives(business, j.app)) has.add(s.split(":")[0]!);
    return has.size ? this.H.find(business).filter((x) => !this.H.inside(x.app, business) && Object.entries(x.page.permissions).every(([s, a]) => !a.needed || has.has(s.split(":")[0]!))).slice(0, 3) : [];
  }
  /** What a business inside lets the app do from now on. What the app needs stays; without it the business leaves. */
  change(business: string, app: string, scopes: readonly string[]): HbDone {
    const j = this.H.inside(app, business), p = this.H.row(app)?.live?.permissions; if (!j || !p) return hcNo("gone"); if (scopes.some((s) => !(s in p)) || Object.entries(p).some(([s, a]) => a.needed && !scopes.includes(s) && !(j.ends !== null && devWrites(s)))) return hcNo("needed"); if (j.ends !== null && scopes.some(devWrites)) return hcNo("trial_reads");
    for (const s of Object.keys(p)) if (this.X.gives(business, app).has(s) !== scopes.includes(s)) { const r = this.X.allow(business, app, s, scopes.includes(s)); if (!r.ok) return hcNo("changed"); } return { ok: true };
  }
  /** A question only this business and the developer see. */
  ask(business: string, app: string, text: string): HbDone { if (!this.H.row(app)?.live) return hcNo("gone"); if (!hcLen(text, HC.questions.words)) return hcNo("mend"); if (this.asks.filter((x) => x.business === business && x.app === app && x.answered === null).length >= HC.questions.open_at_once) return hcNo("nothing"); this.asks.unshift({ id: `hq${this.X.next()}`, app, business, text: text.trim(), at: this.X.now(), answer: "", answered: null }); return { ok: true }; }
  because(app: string, reason: string): void { if ((HC.left_because as readonly string[]).includes(reason)) this.why.push({ app, reason }); }

  // ---- reviews
  of(app: string, stars = 0): HbReview[] { const l = this.H.reviews.filter((r) => r.app === app && (!stars || r.stars === stars)); return [...l].sort((a, b) => this.helps(b).length - this.helps(a).length || b.at - a.at); }
  private key(r: { app: string; business: string }): string { return `${r.app}|${r.business}`; }
  helps(r: { app: string; business: string }): string[] { return this.helped.get(this.key(r)) ?? []; }
  /** One tick for each business, never for its own review. */
  help(by: string, app: string, of: string): HbDone { if (by === of) return hcNo("nothing"); const r = this.H.reviews.find((x) => x.app === app && x.business === of); if (!r) return hcNo("gone"); const l = this.helps(r); this.helped.set(this.key(r), l.includes(by) ? l.filter((x) => x !== by) : [...l, by]); return { ok: true }; }
  usedDays(r: { app: string; business: string; at: number }): number | null { const j = this.H.joined.find((x) => x.app === r.app && x.business === r.business); return j ? Math.max(0, Math.floor((r.at - j.at) / HC_DAY)) : null; }
  takeAway(business: string, app: string): HbDone { const n = this.H.reviews.length; this.H.reviews = this.H.reviews.filter((r) => r.app !== app || r.business !== business); this.helped.delete(this.key({ app, business })); return n === this.H.reviews.length ? hcNo("gone") : { ok: true }; }

  // ---- the developer
  answerReview(app: string, who: string, business: string, words: string): HbDone { if (!this.mine(app, who)) return hcNo("owner"); const r = this.H.reviews.find((x) => x.app === app && x.business === business); if (!r) return hcNo("gone"); if (!hcLen(words, DEVELOPERS.hub.reviews.answer) || this.H.reaches(words)) return hcNo("mend"); r.answer = words.trim(); return { ok: true }; }
  answer(id: string, who: string, words: string): HbDone { const q = this.asks.find((x) => x.id === id); if (!q) return hcNo("gone"); if (!this.mine(q.app, who)) return hcNo("owner"); if (!hcLen(words, HC.questions.answer)) return hcNo("mend"); q.answer = words.trim(); q.answered = this.X.now(); return { ok: true }; }
  invite(app: string, who: string, business: string, yes: boolean): HbDone { const r = this.H.row(app); if (!r || !this.mine(app, who)) return hcNo("owner"); r.invited = yes ? [...new Set([...r.invited, business])] : r.invited.filter((b) => b !== business); return { ok: true }; }
  /** The developer closes the app to new businesses, or opens it again; those inside go on. */
  rest(app: string, who: string, yes: boolean): HbDone { const r = this.H.row(app); if (!r?.live || !this.mine(app, who)) return hcNo("owner"); if (yes ? r.state !== "listed" : r.state !== "paused" || !r.rest) return hcNo("nothing"); r.state = yes ? "paused" : "listed"; r.rest = yes; return { ok: true }; }
  appeal(app: string, who: string, words: string): HbDone { const r = this.H.row(app); if (!r || !this.mine(app, who)) return hcNo("owner"); if (r.state !== "removed" || r.appeal) return hcNo("nothing"); if (!hcLen(words, HC.questions.words)) return hcNo("mend"); r.appeal = words.trim(); return { ok: true }; }

  // ---- how the page does: totals only
  count(what: "list" | "open", app: string): void { const k = `${what}|${app}|${this.day()}`; this.seen.set(k, (this.seen.get(k) ?? 0) + 1); }
  searched(text: string, found: readonly HbShown[]): void { for (const w of new Set((text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).filter((x) => [...x].length > 1))) for (const x of found) { const k = `${x.app}|${w}`; this.words.set(k, (this.words.get(k) ?? 0) + 1); } }
  /** How often the page was listed and opened, in up to 30 equal parts of the days chosen, the oldest first. */
  days(app: string, days: number): { from: string; list: number; open: number }[] {
    const parts = Math.min(30, days), size = days / parts, at = (w: string, back: number): number => this.seen.get(`${w}|${app}|${this.day(back)}`) ?? 0;
    return Array.from({ length: parts }, (_, i) => { const last = Math.round((parts - 1 - i) * size), first = Math.round((parts - i) * size) - 1, out = { from: this.day(first), list: 0, open: 0 }; for (let b = last; b <= first; b++) { out.list += at("list", b); out.open += at("open", b); } return out; });
  }
  figures(app: string, over: number = HC.figures_days): { list: number; open: number; words: { word: string; n: number }[]; reasons: { reason: string; n: number }[]; month: number; year: number } {
    const days = new Set(Array.from({ length: over }, (_, i) => this.day(i))), sum = (w: string): number => [...this.seen].reduce((n, [k, v]) => { const [a, b, c] = k.split("|"); return a === w && b === app && days.has(c!) ? n + v : n; }, 0), by = new Map<string, number>(); for (const x of this.why) if (x.app === app) by.set(x.reason, (by.get(x.reason) ?? 0) + 1);
    const pay = (p: string): number => this.H.joined.reduce((n, j) => (j.app === app && j.left === null && j.ends === null && j.price?.period === p ? n + j.price.cents : n), 0);
    return { list: sum("list"), open: sum("open"), words: [...this.words].filter(([k, n]) => k.startsWith(`${app}|`) && n >= HC.words_from).map(([k, n]) => ({ word: k.slice(app.length + 1), n })).sort((a, b) => b.n - a.n || (a.word < b.word ? -1 : 1)).slice(0, 10), reasons: [...by].filter(([, n]) => n >= HC.reasons_from).map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n), month: pay("month"), year: pay("year") };
  }
}
/** The day of the next bill: the same day each month or year, or that month's last day. */
export function hcNext(at: number, period: string, now: number): number {
  const d = new Date(at * 1000), step = period === "year" ? 12 : 1, on = (k: number): number => { const y = d.getUTCFullYear(), m = d.getUTCMonth() + k * step, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return Date.UTC(y, m, Math.min(d.getUTCDate(), last)) / 1000; };
  let k = 1; while (on(k) <= now) k++; return on(k);
}
