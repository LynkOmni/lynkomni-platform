/** LynkExchange's working engine (EXCHANGE UPDATE, master blueprint section 65; catalog/exchange.v1.json): one full price, orders that
 *  only the licensed partner's answer moves on, two people to approve, many payments at once, held rates, standing instructions,
 *  asking to be paid, proof, and the protections every plan has. LynkOmni never holds the money. It works alone: partners, and
 *  every other service, are handed in. Money is whole minor units and a rate is a fraction. */
import { EXCHANGE_RULES, XC_LEVELS, TIER_PART_BPS } from "./exchange.generated.js";
import { aboveMidBps, partBps, xcArrives, xcNeed, xcReached, xcShares, xcWhy } from "./exchange.js";
import type { XcRate } from "./exchange.js";
import { repeatDates } from "./books.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { LiveRates } from "./xcratelive.js";

export type XcTier = (typeof EXCHANGE_RULES.tiers)[number];
export type XcWay = (typeof EXCHANGE_RULES.ways)[number];
export type XcState = keyof typeof EXCHANGE_RULES.states;
export type XcLog = (typeof EXCHANGE_RULES.log)[number];
export type XcKind = (typeof EXCHANGE_RULES.kinds)[number];
export interface XcRes { ok: boolean; why?: string; id?: string }
export interface XcPage { name: string; licence: string; regulator: string; until: number; protects: string }
/** A licensed partner, behind its own connector. Everything it answers later comes through paid, settled and the rest. */
export interface XcPartner {
  id: string; page: XcPage; signed: boolean;
  quote(from: string, to: string, amount: number): { rate: XcRate; mid: XcRate; seconds: number } | null;
  ways(country: string, to: string): { way: XcWay; fee: number; arrives_s: number; promised: boolean }[];
  needs(country: string, purpose: string): { least: number; most: number; papers: string[] } | null;
  hold?(from: string, to: string, days: number): { rate: XcRate; fee_bps: number } | null;
}
export interface XcPayee { id: string; name: string; own: boolean; country: string; currency: string; bank: string; ready: number; stopped: boolean; trusted: boolean; by: string }
export interface XcQuote { id: string; partner: string; kind: XcKind; from: string; to: string; amount: number; to_amount: number; way: XcWay; fee: number; part_bps: number; rate: XcRate; mid: XcRate; above_mid_bps: number; until: number; arrives_s: number; promised: boolean; practice: boolean; country: string; purpose: string; hold: string | null }
export interface XcOrder extends Omit<XcQuote, "until"> { state: XcState; payee: string; by: string; approved: string | null; t: number; seen_to: number; paid: number | null; expects: number | null; settled: number | null; arrived: number | null; ref: string; papers: string[]; shares: { payee: string; bp: number }[]; got: number[]; batch: string | null; instruction: string | null; usd: number; fee_back: "owed" | "paid" | null; why: string; check: string[] }
export interface XcBatch { id: string; name: string; from: string; orders: string[]; by: string }
export interface XcInstruction { id: string; kind: "schedule" | "target"; from: string; to: string; each: number; cap: number; spent: number; payee: string; until: number; every: "week" | "month" | null; start: number; target: XcRate | null; state: "asked" | "live" | "ended"; made: number[]; told: number[]; missed: number[]; why: string; by: string }
export interface XcHold { id: string; partner: string; from: string; to: string; rate: XcRate; left: number; fee: number; until: number; ended: boolean }
export interface XcAsk { id: string; code: string; to: string; amount: number; note: string; until: number; state: "open" | "paid" | "ended"; by: string; ref: string }

export const xcNo = (why: string): XcRes => ({ ok: false, why });
const xcInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0, XCP = EXCHANGE_RULES.protect, XCU = EXCHANGE_RULES.level_currency, xcIso = (t: number): string => new Date(t * 1000).toISOString().slice(0, 10), xcDay = (d: string): number => Date.parse(`${d}T00:00:00Z`) / 1000;

export class LiveExchange {
  payees: XcPayee[] = [];
  quotes: XcQuote[] = [];
  orders: XcOrder[] = [];
  batches: XcBatch[] = [];
  instructions: XcInstruction[] = [];
  holds: XcHold[] = [];
  asks: XcAsk[] = [];
  desk: { id: string; from: string; to: string; amount: number; payee: string; by: string; state: "asked" | "answered"; person: string }[] = [];
  templates: { id: string; name: string; purpose: (typeof EXCHANGE_RULES.templates)[number]; payee: string; from: string; papers: string[] }[] = [];
  proofs: { order: string; code: string; hash: string }[] = [];
  /** What only the partner hears about. The person is told plainly, and nothing is held or refused here because of it. */
  flags: { order: string; partner: string; kind: (typeof EXCHANGE_RULES.flags.kinds)[number]; t: number }[] = [];
  log: { t: number; what: XcLog; by: string | null; on: string }[] = [];
  rules: { approve_over: number | null; each: number | null; day: number | null; trusted_only: boolean } = { approve_over: null, each: null, day: null, trusted_only: false };
  words: Record<string, string> = {};
  paused = 0;
  online = true;
  private let_in = new Set<string>();
  private n = 0;
  constructor(public people: { id: string; role: "owner" | "manager" | "accountant" | "staff"; name: string }[], private key: string, public now: () => number, public plan: XcTier, public home: string, public rates: LiveRates, public partners: XcPartner[]) { for (const p of people) if (p.role === "owner") this.let_in.add(p.id); }

  // ---- people
  private id(k: string): string { return `${k}${++this.n}`; }
  private code(id: string): string { return shaHex(sha256(shaUtf8(`${this.key}|${id}`))).slice(0, 24); }
  private note(what: XcLog, by: string | null, on: string): void { this.log.push({ t: this.now(), what, by, on }); }
  private tier(): number { return EXCHANGE_RULES.tiers.indexOf(this.plan); }
  has(part: keyof typeof EXCHANGE_RULES.needs): boolean { return this.tier() >= EXCHANGE_RULES.tiers.indexOf(EXCHANGE_RULES.needs[part]); }
  limit(k: keyof typeof EXCHANGE_RULES.limits): number | null { return EXCHANGE_RULES.limits[k][this.tier()]!; }
  /** Only people the owner let in: a business's exchanges are not for every member of staff. */
  may(who: string, what: keyof typeof EXCHANGE_RULES.roles): boolean { const p = this.people.find((x) => x.id === who); return !!p && this.let_in.has(who) && (EXCHANGE_RULES.roles[what] as readonly string[]).includes(p.role); }
  letIn(who: string, by: string): XcRes { const cap = this.limit("people"); if (!this.may(by, "set")) return xcNo("not_allowed"); if (!this.people.some((p) => p.id === who)) return xcNo("no_person"); if (this.let_in.has(who)) return { ok: true }; if (cap !== null && this.let_in.size >= cap) return xcNo("higher_plan"); this.let_in.add(who); this.note("person_let_in", by, who); return { ok: true }; }
  letOut(who: string, by: string): XcRes { if (!this.may(by, "set") || who === by) return xcNo("not_allowed"); if (!this.let_in.delete(who)) return xcNo("no_person"); this.note("person_out", by, who); return { ok: true }; }
  setRules(x: Partial<LiveExchange["rules"]>, by: string): XcRes { if (!this.may(by, "set")) return xcNo("not_allowed"); if ([x.approve_over, x.each, x.day].some((v) => v !== undefined && v !== null && !(Number.isSafeInteger(v) && v >= 0))) return xcNo("not_whole"); if (x.approve_over !== undefined && x.approve_over !== null && !this.has("two_people")) return xcNo("higher_plan"); Object.assign(this.rules, x); this.note("rule_set", by, Object.keys(x).join(",")); return { ok: true }; }
  /** A word only this person knows. Every real message from LynkExchange carries it, so a false one is easy to see. */
  setWord(who: string, word: string): XcRes { const w = word.trim(), p = this.people.find((x) => x.id === who); if (!p) return xcNo("no_person"); if ([...w].length < XCP.word_min || [...w].length > XCP.word_max) return xcNo("word_length"); if (/^[\d\s]+$/.test(w)) return xcNo("word_number"); if (p.name.toLowerCase().includes(w.toLowerCase())) return xcNo("word_name"); this.words[who] = w; this.note("word_set", who, who); return { ok: true }; }
  /** Stops all money going out for some days. Nobody can end it early, so nobody can be forced to. */
  pause(days: number, by: string): XcRes { if (!this.may(by, "approve")) return xcNo("not_allowed"); if (!xcInt(days) || days > XCP.pause_days_max) return xcNo("days"); this.paused = Math.max(this.paused, this.now() + days * 86_400); this.note("paused", by, String(days)); return { ok: true }; }

  // ---- who may be paid
  payee(id: string): XcPayee | undefined { return this.payees.find((p) => p.id === id); }
  /** bank is only a fingerprint of the details; the details stay in the vault. Usable after a wait, told on every channel. */
  addPayee(x: { name: string; own?: boolean; country: string; currency: string; details: string }, by: string): XcRes & { same_as?: string } { if (!this.may(by, "prepare")) return xcNo("not_allowed"); if (!x.name.trim() || !x.details.trim()) return xcNo("details"); const bank = this.code(`bank|${x.details.replace(/[\s-]/g, "").toUpperCase()}`), same = this.payees.find((p) => p.bank === bank && !p.stopped); if (same && same.name.trim().toLowerCase() === x.name.trim().toLowerCase()) return { ...xcNo("already"), id: same.id }; const id = this.id("xp"); this.payees.push({ id, name: x.name.trim(), own: x.own ?? false, country: x.country, currency: x.currency, bank, ready: this.now() + XCP.new_payee_wait_s, stopped: false, trusted: false, by }); this.note("payee_added", by, id); return { ok: true, id, ...(same ? { same_as: same.id } : {}) }; }
  /** New bank details wait again, exactly like a new person, and orders not yet approved go back to be checked. */
  changePayee(id: string, details: string, by: string): XcRes { const p = this.payee(id); if (!p || p.stopped) return xcNo("no_payee"); if (!this.may(by, "prepare")) return xcNo("not_allowed"); const bank = this.code(`bank|${details.replace(/[\s-]/g, "").toUpperCase()}`); if (!details.trim() || bank === p.bank) return xcNo("details"); p.bank = bank; p.ready = this.now() + XCP.new_payee_wait_s; p.by = by; p.trusted = false; for (const o of this.orders) if (o.state === "waiting" && this.paysTo(o).includes(id)) this.move(o, "cancelled", by, "payee_changed"); this.note("payee_changed", by, id); return { ok: true, id }; }
  stopPayee(id: string, by: string): XcRes { const p = this.payee(id); if (!p || p.stopped) return xcNo("no_payee"); if (!this.may(by, "see")) return xcNo("not_allowed"); p.stopped = true; for (const o of this.orders) if (o.state === "waiting" && this.paysTo(o).includes(id)) this.move(o, "cancelled", by, "payee_stopped"); this.note("payee_stopped", by, id); return { ok: true, id }; }
  /** With the trusted list on, money goes only to people the owner marked, after their wait. New bank details take the mark away. */
  trust(id: string, on: boolean, by: string): XcRes { const p = this.payee(id); if (!p || p.stopped) return xcNo("no_payee"); if (!this.may(by, "set")) return xcNo("not_allowed"); if (on && this.now() < p.ready) return xcNo("payee_waits"); p.trusted = on; this.note("rule_set", by, id); return { ok: true, id }; }
  private paysTo(o: Pick<XcOrder, "payee" | "shares">): string[] { return o.shares.length ? o.shares.map((s) => s.payee) : [o.payee]; }

  // ---- the price
  open(p: XcPartner): boolean { return p.signed && this.now() < p.page.until; }
  /** Everything sent in the last 30 days, in US cents, for LynkOmni's part. Practice never counts. */
  volume(): number { const t = this.now() - 30 * 86_400; return this.orders.filter((o) => o.state === "settled" && !o.practice && o.settled! > t).reduce((n, o) => n + o.usd, 0); }
  part(): number { return partBps(TIER_PART_BPS[this.tier()]!, XC_LEVELS, this.volume()); }
  /** Before anything is started: the country's limits and the papers this kind of payment needs. */
  before(country: string, purpose: string, papers: string[] = []): { ok: boolean; least: number; most: number; missing: string[] } | null { const L = this.partners.filter((p) => this.open(p)).map((p) => p.needs(country, purpose)).filter((x) => x !== null); if (!L.length) return null; const x = L[0]!, missing = x.papers.filter((d) => !papers.includes(d)); return { ok: !missing.length, least: x.least, most: x.most, missing }; }
  /** The best full price from every partner signed for this, by what arrives. Give an amount to pay, or what must arrive. Without a
   *  signed partner only practice works, and says so. */
  price(x: { from: string; to: string; amount?: number; want?: number; country: string; way?: XcWay; kind?: XcKind; purpose?: string; practice?: boolean }, by: string): XcRes & { quote?: XcQuote; others?: number } {
    if (!this.may(by, "prepare")) return xcNo("not_allowed"); if (!this.online) return xcNo("no_connection"); if (x.from === x.to) return xcNo("same_currency"); if ((x.amount === undefined) === (x.want === undefined) || !xcInt(x.amount ?? x.want)) return xcNo("amount");
    const L = this.partners.filter((p) => (x.practice ? true : this.open(p))), part = this.part(), found: XcQuote[] = []; if (!L.length) return xcNo("coming_soon"); let why = "no_price";
    for (const p of L) {
      const rules = p.needs(x.country, x.purpose ?? ""), W = p.ways(x.country, x.to).filter((w) => !x.way || w.way === x.way); if (!W.length) { why = why === "no_price" ? "no_way" : why; continue; }
      for (const w of W) {
        let amount = x.amount ?? 0, q = p.quote(x.from, x.to, amount || x.want!); if (!q) continue; if (x.want !== undefined) { amount = xcNeed(x.want, w.fee, q.rate[0], q.rate[1], part); q = p.quote(x.from, x.to, amount); if (!q) continue; amount = xcNeed(x.want, w.fee, q.rate[0], q.rate[1], part); }
        if (rules && (amount < rules.least || amount > rules.most)) { why = amount < rules.least ? "too_little" : "too_much"; continue; } const to_amount = xcArrives(amount, w.fee, q.rate[0], q.rate[1], part); if (to_amount <= 0) { why = "too_little"; continue; }
        found.push({ id: "", partner: p.id, kind: x.kind ?? "send", from: x.from, to: x.to, amount, to_amount, way: w.way, fee: w.fee, part_bps: part, rate: q.rate, mid: q.mid, above_mid_bps: aboveMidBps(amount, to_amount, q.mid[0], q.mid[1]), until: this.now() + q.seconds, arrives_s: w.arrives_s, promised: w.promised, practice: !!x.practice, country: x.country, purpose: x.purpose ?? "", hold: null });
      }
    }
    if (!found.length) return xcNo(why); found.sort((a, b) => (x.want !== undefined ? a.amount - b.amount : b.to_amount - a.to_amount) || a.arrives_s - b.arrives_s || (a.partner < b.partner ? -1 : 1)); const quote = { ...found[0]!, id: this.id("xq") }; this.quotes.push(quote); return { ok: true, id: quote.id, quote, others: found.length - 1 };
  }
  /** Every way it can arrive, side by side, with its price and time. */
  ways(x: { from: string; to: string; amount: number; country: string; practice?: boolean }, by: string): XcQuote[] { return EXCHANGE_RULES.ways.flatMap((way) => { const r = this.price({ ...x, way }, by); if (!r.quote) return []; this.quotes = this.quotes.filter((q) => q !== r.quote); return [r.quote]; }).sort((a, b) => b.to_amount - a.to_amount || a.arrives_s - b.arrives_s); }
  whyThis(q: Pick<XcQuote, "amount" | "fee" | "rate" | "mid" | "part_bps">): ReturnType<typeof xcWhy> { return xcWhy(q.amount, q.fee, q.rate, q.mid, q.part_bps); }

  // ---- placing an order
  private worth(amount: number, cur: string): number | null { return this.rates.worth(amount, cur, this.home); }
  private lately(f: (o: XcOrder) => boolean): XcOrder[] { const t = this.now() - XCP.same_day_s; return this.orders.filter((o) => !o.practice && o.t > t && !["cancelled", "failed", "refunded"].includes(o.state) && f(o)); }
  private bar(x: { amount: number; from: string; practice: boolean }, to: string[]): string | null {
    if (this.now() < this.paused) return "paused"; for (const id of to) { const p = this.payee(id); if (!p || p.stopped) return "no_payee"; if (this.now() < p.ready) return "payee_waits"; if (this.rules.trusted_only && !p.trusted) return "not_trusted"; }
    if (this.rules.each === null && this.rules.day === null) return null; const v = this.worth(x.amount, x.from); if (v === null) return "limit_unknown"; if (this.rules.each !== null && v > this.rules.each) return "over_your_limit"; if (this.rules.day !== null) { let sum = v; for (const o of this.lately(() => true)) { const w = this.worth(o.amount, o.from); if (w === null) return "limit_unknown"; sum += w; } if (sum > this.rules.day) return "over_your_day"; } return null;
  }
  /** checked: when the extra check (password, passkey or 2FA) was passed. */
  place(quote: string, x: { payee?: string; shares?: { payee: string; bp: number }[]; papers?: string[]; checked: number }, by: string, list?: { id: string; second: boolean }): XcRes & { state?: XcState; check?: string[] } {
    const q = this.quotes.find((k) => k.id === quote); if (!this.may(by, "prepare")) return xcNo("not_allowed"); if (!this.online) return xcNo("no_connection"); if (!q) return xcNo("no_price"); if (this.now() >= q.until) return xcNo("price_over"); if (!(this.now() - x.checked >= 0 && this.now() - x.checked <= XCP.step_s)) return xcNo("check_first");
    const shares = x.shares ?? [], to = shares.length ? shares.map((s) => s.payee) : [x.payee ?? ""]; if (shares.length) { if (!this.has("several_receivers")) return xcNo("higher_plan"); if (shares.some((s) => !xcInt(s.bp)) || shares.reduce((n, s) => n + s.bp, 0) !== 10_000 || new Set(to).size !== to.length) return xcNo("shares"); }
    if (to.some((id) => { const p = this.payee(id); return p && (p.currency !== q.to || p.country !== q.country || (q.kind === "convert" && !p.own)); })) return xcNo("payee_other"); const papers = x.papers ?? [], bar = list ? null : this.bar(q, to); if (bar && !(q.practice && bar !== "no_payee")) { this.note("refused", by, bar); return xcNo(bar); }
    const P = this.partners.find((p) => p.id === q.partner)!, need = P.needs(q.country, q.purpose); if (need && need.papers.some((d) => !papers.includes(d))) return xcNo("papers"); const h = q.hold ? this.holds.find((k) => k.id === q.hold)! : null; if (h && (h.ended || h.left < q.amount)) return xcNo("hold_over");
    const { until: _u, ...rest } = q, check = this.doubles(q, to), second = list ? list.second : !q.practice && this.second(q, to); if (second === null) return xcNo("limit_unknown"); this.quotes = this.quotes.filter((k) => k !== q); if (h) h.left -= q.amount;
    const o: XcOrder = { ...rest, id: this.id("xo"), state: second ? "waiting" : "placed", payee: to[0]!, by, approved: null, t: this.now(), seen_to: q.to_amount, paid: null, expects: null, settled: null, arrived: null, ref: "", papers, shares, got: [], batch: list?.id ?? null, instruction: null, usd: 0, fee_back: null, why: "", check }; this.orders.push(o); this.note(second ? "prepared" : "placed", by, o.id); if (!second) this.flag(o); return { ok: true, id: o.id, state: o.state, check };
  }
  /** A payment another app prepared (LynkAPI, with the business's yes): it only ever waits, whatever the amount, and goes on when a person
   *  approves it at a fresh price they see. The same limits, a pause and Please check hold as for a person's own. */
  fromApp(quote: string, payee: string, app: string): XcRes {
    const q = this.quotes.find((k) => k.id === quote), name = app.trim(); if (!name) return xcNo("not_allowed"); if (!this.online) return xcNo("no_connection"); if (!q || q.practice) return xcNo("no_price"); if (this.now() >= q.until) return xcNo("price_over");
    const p = this.payee(payee); if (p && (p.currency !== q.to || p.country !== q.country)) return xcNo("payee_other"); const bar = this.bar(q, [payee]); if (bar) { this.note("refused", null, bar); return xcNo(bar); }
    if (this.partners.find((k) => k.id === q.partner)?.needs(q.country, q.purpose)?.papers.length) return xcNo("papers");   // an app cannot add the papers the law asks for: a person prepares this one
    const { until: _u, ...rest } = q; this.quotes = this.quotes.filter((k) => k !== q);
    const o: XcOrder = { ...rest, id: this.id("xo"), state: "waiting", payee, by: `app:${name}`, approved: null, t: this.now(), seen_to: q.to_amount, paid: null, expects: null, settled: null, arrived: null, ref: "", papers: [], shares: [], got: [], batch: null, instruction: null, usd: 0, fee_back: null, why: "", check: this.doubles(q, [payee]) }; this.orders.push(o); this.note("prepared", null, o.id); return { ok: true, id: o.id };
  }
  /** Over the owner's amount, a second person says yes. What went to the same place in the last day counts too, so cutting a
   *  payment into small ones changes nothing. null: no fresh rate, so it cannot be told. */
  private second(q: { amount: number; from: string }, to: string[]): boolean | null { const cap = this.rules.approve_over; if (cap === null) return false; let sum = this.worth(q.amount, q.from); if (sum === null) return null; for (const o of this.lately((k) => !k.approved && this.paysTo(k).some((p) => to.includes(p)))) { const w = this.worth(o.amount, o.from); if (w === null) return null; sum += w; } return sum > cap; }
  /** The same amount to the same place in the last 30 days: Please check, never refused. */
  private doubles(q: XcQuote, to: string[]): string[] { const t = this.now() - XCP.double_days * 86_400; return this.orders.filter((o) => !o.practice && o.t > t && !["cancelled", "failed", "refunded"].includes(o.state) && o.to === q.to && o.to_amount === q.to_amount && this.paysTo(o).some((p) => to.includes(p))).map((o) => o.id); }
  /** The second person sees a fresh price. If less would arrive than the first person saw, they must say yes to that too. */
  approve(id: string, x: { checked: number; quote?: string; less_ok?: boolean }, by: string): XcRes & { less?: number } {
    const o = this.orders.find((k) => k.id === id); if (!o || o.state !== "waiting") return xcNo("no_order"); if (!this.may(by, "approve")) return xcNo("not_allowed"); if (by === o.by) return xcNo("needs_second"); if (!this.online) return xcNo("no_connection"); if (!(this.now() - x.checked >= 0 && this.now() - x.checked <= XCP.step_s)) return xcNo("check_first"); const bar = this.bar({ ...o, amount: 0 }, this.paysTo(o)); if (bar) return xcNo(bar);
    if (!o.hold) { const q = this.quotes.find((k) => k.id === x.quote); if (!q || this.now() >= q.until || q.from !== o.from || q.to !== o.to || q.amount !== o.amount || q.country !== o.country) return xcNo("price_over"); const less = o.seen_to - q.to_amount; if (less * 10_000 > o.seen_to * XCP.price_slip_bps && !x.less_ok) return { ...xcNo("less_arrives"), less }; Object.assign(o, { partner: q.partner, rate: q.rate, mid: q.mid, to_amount: q.to_amount, way: q.way, fee: q.fee, part_bps: q.part_bps, above_mid_bps: q.above_mid_bps, arrives_s: q.arrives_s, promised: q.promised }); this.quotes = this.quotes.filter((k) => k !== q); }
    o.approved = by; o.t = this.now(); this.move(o, "placed", by); this.note("approved", by, id); this.flag(o); return { ok: true, id };
  }
  refuse(id: string, why: string, by: string): XcRes { const o = this.orders.find((k) => k.id === id); if (!o || o.state !== "waiting") return xcNo("no_order"); if (!this.may(by, "approve") && by !== o.by) return xcNo("not_allowed"); if (!why.trim()) return xcNo("reason"); this.move(o, "cancelled", by, why.trim()); this.note("approval_refused", by, id); return { ok: true, id }; }
  /** Before the partner has the money it can simply be stopped. */
  cancel(id: string, by: string): XcRes { const o = this.orders.find((k) => k.id === id); if (!o || o.state !== "placed") return xcNo("too_late"); if (!this.may(by, "prepare")) return xcNo("not_allowed"); this.move(o, "cancelled", by, "asked"); this.note("cancelled", by, id); return { ok: true, id }; }
  private move(o: XcOrder, to: XcState, _by: string | null, why = ""): boolean { if (!(EXCHANGE_RULES.states[o.state] as readonly string[]).includes(to)) return false; if (to === "cancelled" && o.hold) { const h = this.holds.find((k) => k.id === o.hold); if (h && !h.ended) h.left += o.amount; } o.state = to; if (why) o.why = why; return true; }
  private flag(o: XcOrder): void { if (o.practice) return; const F = EXCHANGE_RULES.flags, t = this.now(), done = this.orders.filter((k) => k.state === "settled" && !k.practice), most = Math.max(0, ...done.map((k) => this.worth(k.amount, k.from) ?? 0)), v = this.worth(o.amount, o.from); if (done.length >= F.bigger_after && v !== null && v > most * F.bigger_times) this.flags.push({ order: o.id, partner: o.partner, kind: "much_bigger", t }); if (!o.batch && this.orders.filter((k) => !k.batch && !k.practice && t - k.t <= F.quick_s).length >= F.quick_count) this.flags.push({ order: o.id, partner: o.partner, kind: "many_quickly", t }); if (this.flags.at(-1)?.order === o.id) this.note("flagged", null, o.id); }

  // ---- the partner's answers, written by the cloud alone; the same answer again changes nothing
  private at(id: string, to: XcState, what: XcLog, why = ""): XcOrder | null { const o = this.orders.find((k) => k.id === id); if (!o || !this.move(o, to, null, why)) return null; this.note(what, null, id); return o; }
  paid(id: string, ref: string): boolean { const o = this.at(id, "paid", "paid"); if (!o) return false; o.ref = ref; o.paid ??= this.now(); o.expects ??= this.now() + o.arrives_s; return true; }
  checking(id: string): boolean { return !!this.at(id, "checking", "checking"); }
  settled(id: string, arrived: number, ref: string): boolean {
    const was = this.orders.find((k) => k.id === id); if (!was || !xcInt(arrived)) return false; const o = this.at(id, "settled", "settled"); if (!o) return false; o.settled = this.now(); o.arrived = arrived; o.ref = ref; o.usd = o.practice ? 0 : o.from === XCU ? o.amount : o.to === XCU ? arrived : this.rates.worth(o.amount, o.from, XCU) ?? 0; if (o.shares.length) o.got = xcShares(arrived, o.shares.map((s) => s.bp)); if (o.promised && o.expects !== null && o.settled > o.expects && o.fee > 0) o.fee_back = "owed"; return true;
  }
  /** Not paid: nothing was taken. Paid but not delivered: the whole amount goes back, LynkOmni's part too. */
  notDelivered(id: string, why: string): boolean { const o = this.orders.find((k) => k.id === id); return !!o && (o.state === "placed" ? !!this.at(id, "failed", "failed", why) : !!this.at(id, "refund_due", "refund_due", why)); }
  refunded(id: string, amount: number, ref: string): XcRes { const o = this.orders.find((k) => k.id === id); if (!o || o.state !== "refund_due") return xcNo("no_order"); if (amount !== o.amount) return xcNo("not_all"); this.at(id, "refunded", "refunded"); o.ref = ref; return { ok: true, id }; }
  feeBack(id: string, ref: string): boolean { const o = this.orders.find((k) => k.id === id); if (o?.fee_back !== "owed") return false; o.fee_back = "paid"; o.why = ref; this.note("fee_back", null, id); return true; }
  /** Paid, and later than was said. */
  late(): string[] { return this.orders.filter((o) => (o.state === "paid" || o.state === "checking") && this.now() > o.expects!).map((o) => o.id); }

  // ---- many payments at once
  /** Each line says what must arrive. Nothing is made when one line is wrong: every wrong line is named with its reason. */
  prepareBatch(x: { name: string; from: string; lines: { payee: string; want: number; papers?: string[]; purpose?: string }[]; checked: number }, by: string): XcRes & { wrong?: { line: number; why: string }[]; total?: number; check?: number[] } {
    const cap = this.limit("batch_payees"), n = x.lines.length; if (!this.may(by, "prepare")) return xcNo("not_allowed"); if (cap === 0 || (cap !== null && n > cap)) return xcNo("higher_plan"); if (!n) return xcNo("empty"); const wrong: { line: number; why: string }[] = [], Q: XcQuote[] = [], seen = new Map<string, number>(), check: number[] = [];
    x.lines.forEach((l, i) => { const p = this.payee(l.payee), bad = (why: string): void => { wrong.push({ line: i + 1, why }); }; if (!p || p.stopped) return bad("no_payee"); if (this.now() < p.ready) return bad("payee_waits"); if (!xcInt(l.want)) return bad("amount"); const need = this.before(p.country, l.purpose ?? "", l.papers ?? []); if (need && !need.ok) return bad("papers"); const r = this.price({ from: x.from, to: p.currency, want: l.want, country: p.country, purpose: l.purpose ?? "" }, by); if (!r.quote) return bad(r.why!); const k = `${l.payee}|${l.want}`; if (seen.has(k)) check.push(i + 1); seen.set(k, i); Q.push(r.quote); });
    const total = Q.reduce((s, q) => s + q.amount, 0); if (!wrong.length) { const bar = this.bar({ amount: total, from: x.from, practice: false }, x.lines.map((l) => l.payee)); if (bar) wrong.push({ line: 0, why: bar }); } if (wrong.length) { this.quotes = this.quotes.filter((q) => !Q.includes(q)); return { ...xcNo("wrong_lines"), wrong }; }
    const id = this.id("xb"), second = this.rules.approve_over !== null && !((this.worth(total, x.from) ?? Infinity) <= this.rules.approve_over), orders = Q.map((q, i) => this.place(q.id, { payee: x.lines[i]!.payee, papers: x.lines[i]!.papers ?? [], checked: x.checked }, by, { id, second })), failed = orders.find((r) => !r.ok); if (failed) { this.orders = this.orders.filter((o) => o.batch !== id); return xcNo(failed.why!); }
    this.batches.push({ id, name: x.name, from: x.from, orders: orders.map((r) => r.id!), by }); return { ok: true, id, total, check };
  }
  /** One yes for the whole list, at fresh prices: exactly the same amounts arrive, and the new total is shown when it is higher. */
  approveBatch(id: string, x: { checked: number; more_ok?: boolean }, by: string): XcRes & { more?: number } {
    const b = this.batches.find((k) => k.id === id), L = b ? this.orders.filter((o) => o.batch === id && o.state === "waiting") : []; if (!L.length) return xcNo("no_order"); if (!this.may(by, "approve")) return xcNo("not_allowed"); if (by === b!.by) return xcNo("needs_second"); if (!(this.now() - x.checked >= 0 && this.now() - x.checked <= XCP.step_s)) return xcNo("check_first"); for (const o of L) { const p = this.payee(o.payee)!; if (p.stopped || this.now() < p.ready) return xcNo("payee_waits"); } if (this.now() < this.paused) return xcNo("paused");
    const Q = L.map((o) => this.price({ from: o.from, to: o.to, want: o.seen_to, country: o.country, purpose: o.purpose }, by).quote); if (Q.some((q) => !q)) return xcNo("no_price"); const was = L.reduce((s, o) => s + o.amount, 0), is = Q.reduce((s, q) => s + q!.amount, 0), more = is - was; if (more * 10_000 > was * XCP.price_slip_bps && !x.more_ok) { this.quotes = this.quotes.filter((q) => !Q.includes(q)); return { ...xcNo("costs_more"), more }; }
    L.forEach((o, i) => { const q = Q[i]!; Object.assign(o, { partner: q.partner, amount: q.amount, to_amount: q.to_amount, rate: q.rate, mid: q.mid, way: q.way, fee: q.fee, part_bps: q.part_bps, above_mid_bps: q.above_mid_bps, arrives_s: q.arrives_s, promised: q.promised, approved: by, t: this.now(), state: "placed" }); }); this.quotes = this.quotes.filter((q) => !Q.includes(q)); this.note("approved", by, id); return { ok: true, id };
  }

  // ---- held rates and large amounts
  /** Today's rate for a payment due later, only where the partner offers it; its fee is shown before the yes. */
  holdRate(x: { from: string; to: string; amount: number; days: number }, by: string): XcRes & { fee?: number } { if (!this.has("hold_rate")) return xcNo("higher_plan"); if (!this.may(by, "approve")) return xcNo("not_allowed"); if (!xcInt(x.amount) || !xcInt(x.days)) return xcNo("amount"); const L = this.partners.filter((p) => this.open(p) && p.hold).flatMap((p) => { const h = p.hold!(x.from, x.to, x.days); return h ? [{ p, h }] : []; }).sort((a, b) => (xcReached(a.h.rate, b.h.rate) ? (xcReached(b.h.rate, a.h.rate) ? 0 : -1) : 1)), one = L[0]; if (!one) return xcNo("not_offered"); const id = this.id("xh"), fee = Math.ceil((x.amount * one.h.fee_bps) / 10_000); this.holds.push({ id, partner: one.p.id, from: x.from, to: x.to, rate: one.h.rate, left: x.amount, fee, until: this.now() + x.days * 86_400, ended: false }); this.note("held_rate", by, id); return { ok: true, id, fee }; }
  useHold(id: string, amount: number, country: string, by: string): XcRes & { quote?: XcQuote } { const h = this.holds.find((k) => k.id === id), P = this.partners.find((p) => p.id === h?.partner); if (!h || h.ended || this.now() >= h.until || !P) return xcNo("hold_over"); if (!this.may(by, "prepare")) return xcNo("not_allowed"); if (!xcInt(amount) || amount > h.left) return xcNo("amount"); const w = P.ways(country, h.to).sort((a, b) => a.fee - b.fee)[0], m = this.rates.rate(h.from, h.to); if (!w) return xcNo("no_way"); const part = this.part(), to_amount = xcArrives(amount, w.fee, h.rate[0], h.rate[1], part), mid = m?.rate ?? h.rate, quote: XcQuote = { id: this.id("xq"), partner: P.id, kind: "send", from: h.from, to: h.to, amount, to_amount, way: w.way, fee: w.fee, part_bps: part, rate: h.rate, mid, above_mid_bps: aboveMidBps(amount, to_amount, mid[0], mid[1]), until: Math.min(h.until, this.now() + XCP.step_s), arrives_s: w.arrives_s, promised: w.promised, practice: false, country, purpose: "", hold: id }; this.quotes.push(quote); return { ok: true, id: quote.id, quote }; }
  /** For big sums: a person at the partner's dealing desk answers with a price that then goes the ordinary way. */
  askDesk(x: { from: string; to: string; amount: number; payee: string }, by: string): XcRes { if (!this.has("large_amounts_desk")) return xcNo("higher_plan"); if (!this.may(by, "prepare")) return xcNo("not_allowed"); if (!xcInt(x.amount) || !this.payee(x.payee)) return xcNo("amount"); const id = this.id("xd"); this.desk.push({ id, ...x, by, state: "asked", person: "" }); this.note("desk_asked", by, id); return { ok: true, id }; }
  deskAnswers(id: string, x: { partner: string; person: string; rate: XcRate; fee: number; seconds: number; arrives_s: number }): XcRes & { quote?: XcQuote } { const d = this.desk.find((k) => k.id === id), P = this.partners.find((p) => p.id === x.partner), p = d ? this.payee(d.payee) : undefined, m = d ? this.rates.rate(d.from, d.to) : null; if (!d || d.state !== "asked" || !P || !this.open(P) || !p || !m) return xcNo("no_request"); const part = this.part(), to_amount = xcArrives(d.amount, x.fee, x.rate[0], x.rate[1], part), quote: XcQuote = { id: this.id("xq"), partner: P.id, kind: "send", from: d.from, to: d.to, amount: d.amount, to_amount, way: "bank", fee: x.fee, part_bps: part, rate: x.rate, mid: m.rate, above_mid_bps: aboveMidBps(d.amount, to_amount, m.rate[0], m.rate[1]), until: this.now() + x.seconds, arrives_s: x.arrives_s, promised: false, practice: false, country: p.country, purpose: "", hold: null }; d.state = "answered"; d.person = x.person; this.quotes.push(quote); return { ok: true, id: quote.id, quote }; }

  // ---- the customer's own standing instruction, held by the partner
  /** Asked here; it lives only once the partner confirms it. It has an amount each time, a highest total and an end. */
  instruct(x: { kind: "schedule" | "target"; from: string; to: string; each: number; cap: number; payee: string; until: number; every?: "week" | "month"; start?: number; target?: XcRate; checked: number; second?: string }, by: string): XcRes {
    const cap = this.limit("scheduled_and_targets"), p = this.payee(x.payee), t = this.now(); if (!this.may(by, "approve")) return xcNo("not_allowed"); if (cap !== null && this.instructions.filter((i) => i.state !== "ended").length >= cap) return xcNo("higher_plan"); if (!(t - x.checked >= 0 && t - x.checked <= XCP.step_s)) return xcNo("check_first"); if (!xcInt(x.each) || !xcInt(x.cap) || x.cap < x.each) return xcNo("amount"); if (!p || p.stopped || p.currency !== x.to) return xcNo("no_payee"); if (t < p.ready) return xcNo("payee_waits"); if (x.until <= t || x.until > t + EXCHANGE_RULES.instruction.most_days * 86_400) return xcNo("days"); if (x.kind === "schedule" ? !x.every || !x.start || x.start < t : !x.target) return xcNo("when");
    if (this.rules.approve_over !== null) { const v = this.worth(x.cap, x.from); if (v === null) return xcNo("limit_unknown"); if (v > this.rules.approve_over && (!x.second || x.second === by || !this.may(x.second, "approve"))) return xcNo("needs_second"); }
    const id = this.id("xi"); this.instructions.push({ id, kind: x.kind, from: x.from, to: x.to, each: x.each, cap: x.cap, spent: 0, payee: x.payee, until: x.until, every: x.kind === "schedule" ? x.every! : null, start: x.start ?? t, target: x.target ?? null, state: "asked", made: [], told: [], missed: [], why: "", by }); this.note("instruction_asked", by, id); return { ok: true, id };
  }
  instructionLive(id: string): boolean { const i = this.instructions.find((k) => k.id === id); if (i?.state !== "asked") return false; i.state = "live"; this.note("instruction_live", null, id); return true; }
  endInstruction(id: string, by: string): XcRes { const i = this.instructions.find((k) => k.id === id); if (!i || i.state === "ended") return xcNo("no_instruction"); if (!this.may(by, "see")) return xcNo("not_allowed"); i.state = "ended"; this.note("instruction_ended", by, id); return { ok: true, id }; }
  dueTimes(i: XcInstruction): number[] { if (i.kind !== "schedule") return []; const at = i.start - xcDay(xcIso(i.start)); return repeatDates(xcIso(i.start), i.every!, 60).map((d) => xcDay(d) + at).filter((t) => t < i.until); }
  /** Run by the clock. Tells the person a day before, makes each due time once, never a missed one twice, never above the total. */
  tick(): { instruction: string; what: "soon" | "made" | "missed" | "stopped"; order?: string; why?: string }[] {
    const t = this.now(), out: ReturnType<LiveExchange["tick"]> = []; for (const h of this.holds) if (!h.ended && t >= h.until) { h.ended = true; this.note("hold_ended", null, h.id); }
    const end = (i: XcInstruction, why: string): void => { i.state = "ended"; this.note("instruction_ended", null, i.id); out.push({ instruction: i.id, what: "stopped", why }); };
    const make = (i: XcInstruction): string => { const p = this.payee(i.payee)!, owner = this.people.find((k) => k.role === "owner")!.id, bar = this.bar({ amount: i.each, from: i.from, practice: false }, [i.payee]); if (bar) return bar; const r = this.price({ from: i.from, to: i.to, amount: i.each, country: p.country, kind: p.own ? "convert" : "send" }, owner), q = r.quote; if (!q) return r.why!; if (i.target && !xcReached(q.rate, i.target)) return "not_yet"; const { until: _u, ...rest } = q; this.quotes = this.quotes.filter((k) => k !== q); const o: XcOrder = { ...rest, id: this.id("xo"), state: "placed", payee: i.payee, by: i.by, approved: null, t, seen_to: q.to_amount, paid: null, expects: null, settled: null, arrived: null, ref: "", papers: [], shares: [], got: [], batch: null, instruction: i.id, usd: 0, fee_back: null, why: "", check: [] }; this.orders.push(o); i.spent += i.each; this.note("placed", null, o.id); out.push({ instruction: i.id, what: "made", order: o.id }); return ""; };
    for (const i of this.instructions) {
      if (i.state !== "live") continue; if (t >= i.until) { end(i, "over"); continue; }
      if (i.kind === "target") { const m = this.rates.rate(i.from, i.to); if (m && !m.old && xcReached(m.rate, i.target!) && make(i) === "") end(i, "done"); continue; }
      for (const d of this.dueTimes(i)) { if (i.state !== "live" || i.made.includes(d) || i.missed.includes(d)) continue; if (d > t) { if (d - t <= EXCHANGE_RULES.instruction.tell_before_s && !i.told.includes(d)) { i.told.push(d); out.push({ instruction: i.id, what: "soon" }); } continue; } if (i.spent + i.each > i.cap) { end(i, "total"); break; } if (t - d > EXCHANGE_RULES.instruction.late_s) { i.missed.push(d); out.push({ instruction: i.id, what: "missed", why: i.why || "late" }); continue; } const bar = make(i); if (bar === "") i.made.push(d); else i.why = bar; }
    }
    return out;
  }

  // ---- asking to be paid, telling the receiver, proof
  /** A link that asks for an amount in this business's money. The code is shown once and kept only as a fingerprint. */
  ask(x: { amount: number; currency: string; note: string; days: number }, by: string): XcRes & { code?: string } { if (!this.may(by, "prepare")) return xcNo("not_allowed"); if (!xcInt(x.amount)) return xcNo("amount"); if (!xcInt(x.days) || x.days > EXCHANGE_RULES.ask.most_days) return xcNo("days"); const id = this.id("xk"), code = this.code(id); this.asks.push({ id, code: shaHex(sha256(shaUtf8(code))), to: x.currency, amount: x.amount, note: x.note.trim(), until: this.now() + x.days * 86_400, state: "open", by, ref: "" }); this.note("ask_made", by, id); return { ok: true, id, code }; }
  private byCode(code: string): XcAsk | undefined { const h = shaHex(sha256(shaUtf8(code))); return this.asks.find((a) => a.code === h); }
  /** What the payer sees: the amount asked, and the full price in their own currency. */
  askPrice(code: string, from: string, country: string): XcRes & { pay?: number; want?: number; partner?: XcPage } { const a = this.byCode(code), owner = this.people.find((k) => k.role === "owner")!.id; if (!a || a.state !== "open" || this.now() >= a.until) return xcNo("ask_over"); const r = this.price({ from, to: a.to, want: a.amount, country, kind: "invoice_in" }, owner); if (!r.quote) return xcNo(r.why!); this.quotes = this.quotes.filter((q) => q !== r.quote); return { ok: true, id: a.id, pay: r.quote.amount, want: a.amount, partner: this.partners.find((p) => p.id === r.quote!.partner)!.page }; }
  askPaid(code: string, arrived: number, ref: string): XcRes { const a = this.byCode(code); if (!a) return xcNo("ask_over"); if (a.state === "paid") return a.ref === ref ? { ok: true, id: a.id } : xcNo("paid_twice"); if (arrived !== a.amount) return xcNo("other_amount"); a.state = "paid"; a.ref = ref; this.note("settled", null, a.id); return { ok: true, id: a.id }; }
  endAsk(id: string, by: string): XcRes { const a = this.asks.find((k) => k.id === id); if (!a || a.state !== "open") return xcNo("ask_over"); if (!this.may(by, "prepare")) return xcNo("not_allowed"); a.state = "ended"; this.note("ask_ended", by, id); return { ok: true, id }; }
  followCode(id: string): string { return this.code(`follow|${id}`); }
  /** What the person being paid sees, with no account: never who approved it, what it cost, or any bank detail. */
  follow(code: string): { state: "on_the_way" | "being_checked" | "arrived" | "not_coming"; amount: number; currency: string; expects: number | null; late: boolean } | null { const o = this.orders.find((k) => !k.practice && k.state !== "waiting" && this.followCode(k.id) === code); if (!o) return null; const state = o.state === "settled" ? "arrived" : o.state === "checking" ? "being_checked" : o.state === "placed" || o.state === "paid" ? "on_the_way" : "not_coming"; return { state, amount: o.arrived ?? o.to_amount, currency: o.to, expects: state === "on_the_way" ? o.expects : null, late: this.late().includes(o.id) }; }
  private facts(o: XcOrder): string { return [o.id, o.from, o.amount, o.to, o.arrived, o.rate.join("/"), o.partner, o.ref, o.settled].join("|"); }
  proof(id: string, by: string): XcRes & { code?: string } { const o = this.orders.find((k) => k.id === id); if (!o || o.state !== "settled" || o.practice) return xcNo("not_settled"); if (!this.may(by, "see")) return xcNo("not_allowed"); const code = this.code(`proof|${id}`); if (!this.proofs.some((p) => p.order === id)) { this.proofs.push({ order: id, code: shaHex(sha256(shaUtf8(code))), hash: shaHex(sha256(shaUtf8(this.facts(o)))) }); this.note("proof_made", by, id); } return { ok: true, id, code }; }
  /** A bank, a school or a tax office checks a proof: what was exchanged and when, never by whom or to which account. */
  checkProof(code: string): { result: "passed" | "not_passed"; from?: string; amount?: number; to?: string; arrived?: number; day?: string; partner?: string } { const h = shaHex(sha256(shaUtf8(code))), p = this.proofs.find((k) => k.code === h), o = p ? this.orders.find((k) => k.id === p.order) : undefined; return !p || !o || shaHex(sha256(shaUtf8(this.facts(o)))) !== p.hash ? { result: "not_passed" } : { result: "passed", from: o.from, amount: o.amount, to: o.to, arrived: o.arrived!, day: xcIso(o.settled!), partner: this.partners.find((k) => k.id === o.partner)!.page.name }; }

  // ---- templates, what is left over, and the month
  addTemplate(x: { name: string; purpose: (typeof EXCHANGE_RULES.templates)[number]; payee: string; from: string; papers: string[] }, by: string): XcRes { if (!this.has("templates")) return xcNo("higher_plan"); if (!this.may(by, "prepare")) return xcNo("not_allowed"); const p = this.payee(x.payee); if (!p || p.stopped) return xcNo("no_payee"); const need = this.before(p.country, x.purpose, x.papers); if (need && !need.ok) return xcNo("papers"); const id = this.id("xt"); this.templates.push({ id, ...x, name: x.name.trim(), papers: [...x.papers] }); return { ok: true, id }; }
  fromTemplate(id: string, want: number, by: string): XcRes & { quote?: XcQuote; payee?: string; papers?: string[] } { const m = this.templates.find((k) => k.id === id), p = m ? this.payee(m.payee) : undefined; if (!m || !p || p.stopped) return xcNo("no_template"); return { ...this.price({ from: m.from, to: p.currency, want, country: p.country, purpose: m.purpose }, by), payee: p.id, papers: m.papers }; }
  /** Settled orders by pair, with LynkOmni's part and how far the prices were from the mid-market rate. Practice is never in it. */
  report(from: number, until: number, by: string): { pair: string; orders: number; amount: number; arrived: number; part: number; above_mid_bps: number }[] | null { if (!this.may(by, "see")) return null; const M = new Map<string, XcOrder[]>(); for (const o of this.orders) if (o.state === "settled" && !o.practice && o.settled! >= from && o.settled! < until) M.set(`${o.from}-${o.to}`, [...(M.get(`${o.from}-${o.to}`) ?? []), o]); return [...M].sort(([a], [b]) => (a < b ? -1 : 1)).map(([pair, L]) => { const S = (f: (o: XcOrder) => number): number => L.reduce((n, o) => n + f(o), 0), mid = S((o) => Number((BigInt(o.amount) * BigInt(o.mid[0])) / BigInt(o.mid[1]))), arrived = S((o) => o.arrived!); return { pair, orders: L.length, amount: S((o) => o.amount), arrived, part: S((o) => Math.floor((o.amount * o.part_bps + 5_000) / 10_000)), above_mid_bps: aboveMidBps(mid, arrived, 1, 1) }; }); }
  /** The partner's monthly list against our own: what one side has and the other has not, and amounts that differ. */
  matchList(partner: string, rows: { ref: string; amount: number; arrived: number }[], from: number, until: number, by: string): { same: number; not_with_us: string[]; not_with_them: string[]; differs: string[] } | null { if (!this.may(by, "see")) return null; const L = this.orders.filter((o) => o.partner === partner && !o.practice && o.state === "settled" && o.settled! >= from && o.settled! < until), refs = new Set(rows.map((r) => r.ref)), twice = rows.filter((r, i) => rows.findIndex((k) => k.ref === r.ref) !== i).map((r) => r.ref); let same = 0; const differs: string[] = [...twice], not_with_us: string[] = []; for (const r of rows) { if (twice.includes(r.ref)) continue; const o = L.find((k) => k.ref === r.ref); if (!o) not_with_us.push(r.ref); else if (o.amount !== r.amount || o.arrived !== r.arrived) differs.push(r.ref); else same++; } this.note("statement_checked", by, partner); return { same, not_with_us, not_with_them: L.filter((o) => !refs.has(o.ref)).map((o) => o.id), differs: [...new Set(differs)] }; }
}
