/** LynkExchange's rates, sellers and crypto (EXCHANGE UPDATE, master blueprint section 65; catalog/exchange.v1.json): everything that
 *  moves no money, so it works in every country. A rate always carries its source and its time, and an old one says it is old.
 *  Licensed sellers are compared by what arrives, never by who pays. Crypto is prices, lessons and a referral, nothing else. */
import { LiveCoins } from "./xccoinlive.js";
import { EXCHANGE_RULES } from "./exchange.generated.js";
import { xcArrives, xcCross, xcReached } from "./exchange.js";
import type { XcRate } from "./exchange.js";

export interface XrPoint { pair: string; rate: XcRate; t: number; source: string }
export interface XrSeen { rate: XcRate; t: number; source: string; old: boolean; worked_out: boolean }
export interface XrAlert { id: string; who: string; pair: string; target: XcRate; up: boolean; armed: boolean; told: number[]; ended: boolean }
export interface XrSeller { id: string; name: string; country: string; /** the currency its prices are in */ home: string; licence: string; regulator: string; until: number; counter: boolean; sells: Record<string, { rate: XcRate; fee: number; least: number; most: number; t: number }> }
export interface XrCrypto { id: string; name: string; country: string; licence: string; until: number; fee_text: string; checked: number; site: string }
/** One line of a seller's own prices: ten-thousandths of the home currency for `per` whole units; null where it does not buy or sell. */
export interface XrPrice { cur: string; per: number; buy: number | null; sell: number | null }
export interface XrRes { ok: boolean; why?: string; id?: string }
const xrNo = (why: string): XrRes => ({ ok: false, why }), xrCur = (c: string): boolean => /^[A-Z]{3,5}$/.test(c), XR = EXCHANGE_RULES.rates;

export class LiveRates {
  points: XrPoint[] = [];
  alerts: XrAlert[] = [];
  sellers: XrSeller[] = [];
  crypto: XrCrypto[] = [];
  /** Prices of coins, and the lessons before anybody goes on to an exchange. */
  readonly coins: LiveCoins = new LiveCoins(() => this.now());
  /** Countries where a lawyer said yes to crypto referral. Everywhere else it is off. */
  cryptoYes: string[] = [];
  watch: Record<string, string[]> = {};
  warned: { who: string; exchange: string; t: number }[] = [];
  /** Who changed or confirmed a seller's prices, and when. */
  priced: { seller: string; by: string; t: number; what: "changed" | "still" }[] = [];
  private n = 0;
  private lastBy = new Map<string, XrPoint[]>();
  constructor(public now: () => number, public limit: () => number | null = () => EXCHANGE_RULES.limits.rate_alerts[0]) {}
  private id(k: string): string { return `${k}${++this.n}`; }

  /** A rate from a named source. The same one again changes nothing; one from the future or without a source is refused. Returns
   *  the alerts it set off, each told once until the rate has gone back. */
  put(p: XrPoint): { ok: boolean; why?: string; alerts: string[] } {
    const [a, b] = p.pair.split("-"), bad = (why: string) => ({ ok: false, why, alerts: [] }); if (!a || !b || a === b || !xrCur(a) || !xrCur(b)) return bad("pair"); if (!p.rate.every((n) => Number.isSafeInteger(n) && n > 0)) return bad("rate"); if (!p.source.trim()) return bad("source"); if (!Number.isSafeInteger(p.t) || p.t > this.now()) return bad("time");
    const L = this.lastBy.get(p.pair) ?? []; if (L.some((x) => x.t === p.t && x.source === p.source)) return { ok: true, alerts: [] }; const newest = !L.length || p.t >= L.at(-1)!.t; L.push({ ...p }); L.sort((x, y) => x.t - y.t); this.lastBy.set(p.pair, L); this.points.push({ ...p }); return { ok: true, alerts: newest ? this.ring(p) : [] };
  }
  /** The newest rate of a pair: its own, the other way round, or worked out through a common currency (and said so). */
  rate(from: string, to: string): XrSeen | null {
    if (from === to) return { rate: [1, 1], t: this.now(), source: "", old: false, worked_out: false }; const one = (a: string, b: string): XrPoint | null => { const x = this.lastBy.get(`${a}-${b}`)?.at(-1), y = this.lastBy.get(`${b}-${a}`)?.at(-1); return x && (!y || x.t >= y.t) ? x : y ? { ...y, pair: `${a}-${b}`, rate: [y.rate[1], y.rate[0]] } : null; }, seen = (p: XrPoint, worked_out: boolean): XrSeen => ({ rate: p.rate, t: p.t, source: p.source, old: this.now() - p.t > XR.stale_s, worked_out });
    const own = one(from, to); if (own) return seen(own, false);
    for (const m of XR.through) { const a = one(from, m), b = one(m, to); if (a && b) { try { return seen({ pair: `${from}-${to}`, rate: xcCross(a.rate, b.rate), t: Math.min(a.t, b.t), source: a.source === b.source ? a.source : `${a.source}, ${b.source}` }, true); } catch { continue; } } } return null;
  }
  /** The last rate of a pair on a day, or of up to three days before it (a weekend), with its source and time; null when nothing is known. */
  on(from: string, to: string, day: number): { rate: XcRate; t: number; source: string } | null { const near = (a: string, b: string): XrPoint | undefined => (this.lastBy.get(`${a}-${b}`) ?? []).filter((x) => { const d = Math.floor(x.t / 86_400); return d <= day && d > day - 4; }).at(-1), x = near(from, to), y = near(to, from); return x && (!y || x.t >= y.t) ? { rate: x.rate, t: x.t, source: x.source } : y ? { rate: [y.rate[1], y.rate[0]], t: y.t, source: y.source } : null; }
  /** What an amount is worth in another currency, or null when no fresh enough rate is known: never a guess. */
  worth(amount: number, from: string, to: string): number | null { const r = this.rate(from, to); return !r || r.old ? null : Number((BigInt(amount) * BigInt(r.rate[0])) / BigInt(r.rate[1])); }
  /** A pair over time: only days that have a rate, each day's last one; nothing is drawn where nothing is known. */
  history(pair: string, days: number): { day: number; rate: XcRate }[] { const D = 86_400, from = Math.floor(this.now() / D) - Math.min(days, XR.keep_days) + 1, out = new Map<number, XcRate>(); for (const p of this.lastBy.get(pair) ?? []) { const d = Math.floor(p.t / D); if (d >= from) out.set(d, p.rate); } return [...out].map(([day, rate]) => ({ day, rate })); }

  // ---- alerts: told once when a rate is reached; an alert never exchanges anything
  alert(who: string, pair: string, target: XcRate): XrRes { const [a, b] = pair.split("-"), cap = this.limit(), r = a && b ? this.rate(a, b) : null; if (!r) return xrNo("no_rate"); if (!target.every((n) => Number.isSafeInteger(n) && n > 0)) return xrNo("rate"); if (cap !== null && this.alerts.filter((x) => x.who === who && !x.ended).length >= cap) return xrNo("higher_plan"); const up = !xcReached(r.rate, target), id = this.id("xa"); this.alerts.push({ id, who, pair, target, up, armed: true, told: [], ended: false }); return { ok: true, id }; }
  stopAlert(id: string, who: string): XrRes { const a = this.alerts.find((x) => x.id === id && x.who === who); if (!a || a.ended) return xrNo("no_alert"); a.ended = true; return { ok: true, id }; }
  private ring(p: XrPoint): string[] {
    const out: string[] = [], T = 10_000 + XR.back_bps, B = 10_000 - XR.back_bps;
    for (const a of this.alerts) { if (a.ended || a.pair !== p.pair) continue; const at = xcReached(p.rate, a.target) && xcReached(a.target, p.rate), hit = a.up ? xcReached(p.rate, a.target) : at || !xcReached(p.rate, a.target); if (hit) { if (a.armed) { a.armed = false; a.told.push(p.t); out.push(a.id); } continue; } const [n, d] = a.target, back: XcRate = [n * (a.up ? B : T), d * 10_000]; if (a.up ? !xcReached(p.rate, back) : xcReached(p.rate, back)) a.armed = true; }
    return out;
  }

  // ---- licensed money changers and transfer companies
  /** Shown only while LynkOmni has checked the licence and it still runs. LynkOmni takes nothing from what is exchanged. */
  compare(from: string, to: string, amount: number, country: string): { seller: string; arrives: number; fee: number; counter: boolean; behind: number; t: number }[] {
    const t = this.now(), L = this.sellers.flatMap((s) => { const o = s.sells[`${from}-${to}`]; if (!o || s.country !== country || t >= s.until || t - o.t > XR.stale_s || amount < o.least || amount > o.most || amount <= 0) return []; return [{ seller: s.id, arrives: xcArrives(amount, o.fee, o.rate[0], o.rate[1], 0), fee: o.fee, counter: s.counter, behind: 0, t: o.t }]; }).filter((x) => x.arrives > 0).sort((x, y) => y.arrives - x.arrives || (x.seller < y.seller ? -1 : 1)); for (const x of L) x.behind = L[0]!.arrives - x.arrives; return L;
  }
  /** The rate board in a shop window: that seller's own rates, and nothing older than an hour. */
  board(seller: string): { pair: string; rate: XcRate; t: number }[] { const s = this.sellers.find((x) => x.id === seller), t = this.now(); return !s || t >= s.until ? [] : Object.entries(s.sells).filter(([, o]) => t - o.t <= XR.stale_s).map(([pair, o]) => ({ pair, rate: o.rate, t: o.t })).sort((a, b) => (a.pair < b.pair ? -1 : 1)); }

  /** The seller types its own prices: all of them or none. A price far from the market is asked about once and kept when the person is
   *  sure. A licence that has ended shows nothing, so it saves nothing. */
  setPrices(seller: string, home: string, rows: readonly XrPrice[], fee: number, by: string, decimals: (cur: string) => number, sure = false): XrRes & { wrong: { line: number; why: string }[] } {
    const s = this.sellers.find((x) => x.id === seller), no = (why: string, wrong: { line: number; why: string }[] = []) => ({ ok: false, why, wrong }); if (!s) return no("no_seller"); if (this.now() >= s.until) return no("licence"); if (!rows.length) return no("empty"); if (!Number.isSafeInteger(fee) || fee < 0) return no("fee");
    const wrong: { line: number; why: string }[] = [], H = 10 ** decimals(home), sells: XrSeller["sells"] = {}, seen = new Set<string>(), t = this.now(), least = (p: string): { least: number; most: number } => ({ least: s.sells[p]?.least ?? 1, most: s.sells[p]?.most ?? 10 ** 12 });
    rows.forEach((r, line) => {
      const bad = (why: string): void => { wrong.push({ line, why }); }, D = 10 ** decimals(r.cur), okN = (n: number | null): boolean => n === null || (Number.isSafeInteger(n) && n > 0 && Number.isSafeInteger(n * H));
      if (!xrCur(r.cur) || r.cur === home) return bad("currency"); if (seen.has(r.cur)) return bad("twice"); seen.add(r.cur); if (![1, 10, 100, 1000].includes(r.per) || !okN(r.buy) || !okN(r.sell) || (r.buy === null && r.sell === null)) return bad("price"); if (r.buy !== null && r.sell !== null && r.sell < r.buy) return bad("below");
      const base = 10_000 * r.per * D, m = this.rate(r.cur, home); if (!sure && m && !m.old && [r.buy, r.sell].some((n) => { if (n === null) return false; const at = BigInt(n * H) * BigInt(m.rate[1]) * 10_000n, mid = BigInt(base) * BigInt(m.rate[0]); return at > mid * BigInt(10_000 + XR.far_bps) || at < mid * BigInt(10_000 - XR.far_bps); })) return bad("far");
      if (r.buy !== null) sells[`${r.cur}-${home}`] = { rate: [r.buy * H, base], fee, ...least(`${r.cur}-${home}`), t }; if (r.sell !== null) sells[`${home}-${r.cur}`] = { rate: [base, r.sell * H], fee, ...least(`${home}-${r.cur}`), t };
    });
    if (wrong.length) return no(wrong[0]!.why, wrong); s.sells = sells; this.priced.push({ seller, by, t, what: "changed" }); return { ok: true, wrong };
  }
  /** "The prices are still right": the same prices for one more hour, said by a person and never by themselves. */
  stillRight(seller: string, by: string): XrRes { const s = this.sellers.find((x) => x.id === seller), t = this.now(); if (!s) return xrNo("no_seller"); if (t >= s.until) return xrNo("licence"); if (!Object.keys(s.sells).length) return xrNo("empty"); for (const o of Object.values(s.sells)) o.t = t; this.priced.push({ seller, by, t, what: "still" }); return { ok: true }; }
  /** Until when the wall and LynkExchange show this seller's prices, or null when they show none now. */
  shownUntil(seller: string): number | null { const b = this.board(seller), s = this.sellers.find((x) => x.id === seller); return b.length ? Math.min(s!.until, Math.min(...b.map((x) => x.t)) + XR.stale_s) : null; }

  // ---- crypto: a list of licensed exchanges with the fees they publish; the person chooses
  exchanges(country: string): XrCrypto[] { return this.cryptoYes.includes(country) ? this.crypto.filter((x) => x.country === country && this.now() < x.until).sort((a, b) => (a.name < b.name ? -1 : 1)) : []; }
  /** Leaves for a licensed exchange, after the risk warning. No price is promised, and the fee LynkOmni gets is shown (0 today). */
  refer(who: string, adult: boolean, exchange: string, country: string, understood: boolean): XrRes & { we_get?: number } { if (!adult) return xrNo("adults_only"); if (!this.cryptoYes.includes(country)) return xrNo("not_here"); if (!this.exchanges(country).some((x) => x.id === exchange)) return xrNo("no_exchange"); if (!this.coins.learned(who)) return xrNo("lessons_first"); if (!understood) return xrNo("warning_first"); this.warned.push({ who, exchange, t: this.now() }); return { ok: true, id: exchange, we_get: EXCHANGE_RULES.crypto.referral_cents }; }
}
