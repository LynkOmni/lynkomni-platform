/** The full pages on live bookings, to try without a server (LynkBooking section 8): a practice cloud inside the page that answers the calls of services/booking_orders.py with the same engine
 *  (ts/src/booklive.ts). Each way to take a sample offer is an offer of its own here, as a real business would put it. It takes a moment like a real connection and throws when there is
 *  none; only paid() makes anything paid. Nothing here is real and nothing leaves the device. */
import { STAYS } from "./stays.generated.js";
import { PracticeMoney } from "./moneypractice.js";
import { BookCloud } from "./bookcloud.js";
import type { BdAnswer, BdPage, BdWish } from "./bookcloud.js";
import { bkAt, bkDate, bkDay, LiveBooking } from "./booklive.js";
import type { Bk, BkAsk, BkOther, BkQuote } from "./booklive.js";
import { PracticeFans } from "./fancloud.js";
import { PracticeFollows } from "./followcloud.js";
import { OfferCloud } from "./offercloud.js";
import { OFFERS } from "./offers.generated.js";
import type { MpHost } from "./bookmore.js";
import type { LiveOffers, OfNew, OfSvc } from "./offershop.js";
import { OfferPart } from "./offerview.js";

export interface OpHost { me: string; now: () => number; online: () => boolean; fails: () => boolean; code: () => string; digest: (x: string) => string; keep: (booking: string, code: string) => void; codeOf: (booking: string) => string | undefined; after: () => void; refused: (why: string) => void; /** Where its ids begin. */ from?: number; /** What a business answers to a message. */ hello?: () => string; /** How long an answer takes. */ wait?: number; /** One unit of the money of the page; without it no insurer and no lender is signed here. */ unit?: number; /** The friends have paid their parts: the page asks the cloud what is booked. */ friend?: (order: string) => void }
export interface OpWant { kind: "order" | "add" | "move" | "tip" | "group"; m: string; order: string; amount: number; asks: BkOther[]; parts: number[]; in: number; /** The bookings a change is about. */ refs?: string[] }
const OP_WAYS = { session: "tickets", table: "table", time: "time", hours: "thing" } as const;
/** What a sample business is to the practice cloud: its services by business, and the rows found on LynkBooking. */
export interface OpRow { m: string; service: string; name: string; handle: string; svc: string; at: readonly [number, number]; stars: { n: number; tenths: number | null }; page?: BdPage; asks: readonly { q: string; a: string }[]; said: readonly { score: number; good: string; reply: string; t: number }[]; form?: readonly { q: string; must: boolean }[] }
/** The orders of a practice cloud: held, paid, changed and cancelled by the calls of services/booking_orders.py. */
export abstract class OrderPractice {
  protected E: LiveBooking;
  protected rows: OpRow[] = []; protected orders = new Map<string, { m: string; refs: string[]; gone?: string[] }>(); private wants = new Map<string, OpWant>(); private asks: { id: string; m: string; service: string; q: string; a: string | null }[] = []; private keep_list = new Map<string, string>(); protected n = 0;
  constructor(protected h: OpHost) { this.E = new LiveBooking([{ id: "owner", role: "owner" }], h.now, { code: () => h.code(), digest: h.digest }); this.E.startAt(h.from ?? 0);
    this.mon = new PracticeMoney({ now: () => this.h.now(), at: (o) => { const l = this.own(o); return { total: l.reduce((n, b) => n + b.quote.total, 0), open: l.reduce((n, b) => n + this.open_(b), 0), from: Math.min(...l.map((b) => b.from)), free: Math.min(...l.map((b) => (b.quote.late_fee ? b.quote.free_until ?? 0 : b.from))), held: l.every((b) => b.state === "held" && b.until! > this.h.now()) }; }, keep: (o) => { for (const b of this.own(o)) this.E.keep(b.id, this.h.me); },
      pay: (o, amount, ref) => { if (ref.startsWith("loan-")) this.lent.add(o); let left = amount; for (const b of this.own(o)) { const n = Math.min(left, this.open_(b)); if (n) this.E.paid(b.id, n, ref); left -= n; } }, back: (o) => { let n = 0; for (const b of this.own(o)) { const g = this.gifted(b); if (g > 0) { this.E.refunded(b.id, g, `gift:back-${b.id}`); n += g; } } return n; },
      after: (o) => { if (this.lent.delete(o)) this.h.friend?.(o); else void this.fresh(o).then(() => this.h.after()); }, code: () => this.h.code(), unit: this.h.unit ?? 100, signed: this.h.unit !== undefined, answers: !!this.h.friend }); }
  private talks = new Map<string, { key: string; from: "guest" | "desk"; t: number; words: string }[]>(); private read = new Map<string, number>(); private told_it = new Map<string, Set<number>>();
  /** What a page reads of the person's own booking beside the booking itself. */
  protected about(_b: Bk): object { return {}; }
  /** The cover, the lender and gifts beside an order. */ readonly mon: PracticeMoney; /** Paid by the lender just now: the page asks what is booked. */ private lent = new Set<string>();
  protected cloud(book: LiveBooking): BookCloud { const h = this.h; return new BookCloud(async (m, op, a) => { await new Promise((r) => setTimeout(r, h.wait ?? (op === "look" || op === "mine" ? 60 : 350))); if (!h.online()) throw new Error("offline"); return structuredClone(this.answer(m, op, a)); }, { me: h.me, after: h.after, refused: h.refused, code: h.keep }, book); }
  /** What a page reads of a business beside its services. */
  protected more(_m: string): object { return {}; }
  /** Services of a business that are part of an offer and not listed by themselves. */ protected also(_m: string): string[] { return []; }
  /** What a person has of a business beside bookings. */ protected mineMore(_m: string): object { return {}; }
  /** The clock of this kind of page. */ protected clock(): void { return; }
  /** The money of something that is no order. */ protected moneyIn(_id: string, _amount: number, _ref: string): void { return; }
  /** Steps only this kind of page has. Null: not one of them. */
  protected own_step(_m: string, _op: string, _a: Record<string, unknown>): BdAnswer | null { return null; }
  /** Something else that has a ticket. */ protected ticketFor(_id: string): boolean { return false; }
  /** When a booking that is paid later is due; null: it is not offered. */ protected dueFor(l: readonly Bk[]): number | null { const t = l.map((b) => b.quote.free_until), due = l.some((b) => b.quote.rule !== "flexible" || !this.rows.find((r) => r.service === b.service)?.page?.later) || t.some((x) => x === null) ? 0 : Math.min(...(t as number[])) - STAYS.later.before_s; return due > this.E.now() ? due : null; }
  /** The page asks its cloud again after a payment. */
  protected abstract fresh(order: string): Promise<unknown>;
  protected abstract reread(service: string): Promise<void>;
  protected own(o: string): Bk[] { const r = this.orders.get(o); if (!r) throw new Error("offline"); return r.refs.map((i) => this.E.get(i)!); }
  protected canMove(b: Bk, a: BkOther): BkQuote | string { if (a.adds && Object.keys(a).length === 1) { const s = this.E.service(b.service)!, had = b.ask.adds ?? []; if (b.from <= this.E.now() || had.some((x) => (a.adds!.find((y) => y.kind === x.kind)?.n ?? 0) < x.n)) return "too_late"; const n = a.adds.reduce((k, x) => k + (s.adds!.find((y) => y.kind === x.kind)?.price ?? NaN) * x.n, 0); return Number.isSafeInteger(n) ? { ...b.quote, total: b.quote.total - (b.quote.adds ?? 0) + n } : "adds"; } return this.E.feeNow(b) ? "too_late" : this.E.canMove(b.id, a); }
  /** What is owed back of a gift: it goes back as a gift, never as money. */
  private gifted(b: Bk): number { const n = (l: readonly { amount: number; ref: string }[]): number => l.filter((p) => p.ref.startsWith("gift:")).reduce((k, p) => k + p.amount, 0); return Math.max(0, Math.min(b.owed_back, n(b.paid) - n(b.back))); }
  protected open_(b: Bk): number { return Math.max(0, b.quote.total - b.paid.reduce((n, p) => n + p.amount, 0) + b.back.reduce((n, p) => n + p.amount, 0)); }
  protected want(w: OpWant): BdAnswer { const pay = this.h.code(); for (const [k, v] of this.wants) if (v.order === w.order && v.kind === w.kind) this.wants.delete(k); this.wants.set(pay, w); return { ok: true, pay, amount: w.amount, until: this.E.now() + 900 }; }
  private follows = new PracticeFollows((x) => {
    const E = this.E; if (x.in === "bookings") { let n = 0; for (const y of x.ask["list"] as { service: string; ask: BkAsk }[]) { const q = E.quote(y.service, y.ask); if (typeof q === "string" || E.can(y.service, y.ask) !== null) return null; n += q.total; } return n; }
    const { service, date, guests, ...more } = x.ask as { service: string; date: string; guests: number; groups?: Record<string, number>; minutes?: number }, v = E.service(service); if (!v) return null; const asks: BkAsk[] = ["seats", "tickets", "class"].includes(v.way) ? [...E.sessions.values()].filter((s) => s.service === service && bkDate(s.from, E.zone(v)) === date && s.from > E.now()).map((s) => ({ ...more, session: s.id, guests })) : E.free(service, date, guests, more.minutes ? { minutes: more.minutes } : {}).map((start) => ({ ...more, start, guests })), l = asks.flatMap((k) => { const q = E.quote(service, k); return typeof q === "string" ? [] : [q.total]; }); return l.length ? Math.min(...l) : null;
  });
  private fans = new PracticeFans(() => this.rows.flatMap((r) => { const at = Math.min(...[...this.E.sessions.values()].filter((s) => s.service === r.service && !s.stopped && s.from > this.E.now()).map((s) => s.from)); return r.page?.with?.length && Number.isFinite(at) ? [{ with: r.page.with, what: this.E.service(r.service)!.name, by: r.name, at, id: `${r.m}/${r.service}`, in: "listing" as const }] : []; }));
  private answer(m: string, op: string, a: Record<string, unknown>): BdAnswer {
    const followed = this.follows.answer(op, a) ?? this.fans.answer(op, a); if (followed) return followed;
    const mn = this.mon.answer(op, a); if (mn) return mn;
    const E = this.E, me = this.h.me, t = E.now(), here = this.rows.filter((r) => r.m === m), svc = new Set([...here.map((r) => r.service), ...this.also(m)]), no = (why: string, x: object = {}): BdAnswer => ({ ok: false, why, ...x }), service = String(a["service"] ?? ""), live = (b: Bk): boolean => ["confirmed", "checked_in", "asked"].includes(b.state) || (b.state === "held" && b.until! > t); E.tick(); this.clock();
    switch (op) {
      case "shelf": return { ok: true, more: false, rows: this.rows.map((r) => ({ listing: `${r.m}/${r.service}`, business: r.m, service: r.service, svc: r.svc, needs: [], name: r.name, handle: r.handle, what: E.service(r.service)!.name, stars: r.stars, at: r.at, ...(r.page ? { page: r.page } : {}) })) };
      case "look": { const theirs = E.bookings.filter((b) => svc.has(b.service) && b.customer !== me && live(b)), used = new Set(E.services.filter((s) => svc.has(s.id)).flatMap((s) => s.needs.flat())); return { ok: true, places: E.places.filter((p) => E.services.some((s) => svc.has(s.id) && s.place === p.id)), units: E.units.filter((u) => used.has(u.id)), services: E.services.filter((s) => svc.has(s.id)).map((s) => ({ ...s, codes: {} })), sessions: E.sessions.filter((x) => svc.has(x.service) && x.from > t).map((x) => { const on = theirs.filter((b) => b.session === x.id); return { ...x, taken: on.reduce((n, b) => n + b.guests, 0), gone: [] }; }), busy: theirs.flatMap((b) => b.units.map((unit) => ({ unit, from: b.from, to: b.to }))), more: { rules: {}, last: {}, forms: Object.fromEntries(here.filter((r) => r.form?.length).map((r) => [r.service, r.form!])), passes: [], deposits: {}, ...this.more(m) } }; }
      case "mine": return { ok: true, ...this.mineMore(m), asks: [], passes: [], bookings: E.bookings.filter((b) => svc.has(b.service) && b.customer === me && (b.state !== "released" || b.owed_back)).map(({ customer: _c, digest: _d, ...b }) => ({ ...b, shared: [], talk: { list: this.talks.get(b.id) ?? [], new: (this.talks.get(b.id) ?? []).filter((x) => x.from === "desk").length - (this.read.get(b.id) ?? 0), open: true }, answered: [...(this.told_it.get(b.id) ?? [])], ...this.about(E.get(b.id)!) })), orders: [...this.orders].filter(([, o]) => o.m === m).map(([id, o]) => { const w = [...this.wants.values()].find((x) => x.order === id && x.kind === "order" && x.parts.length > 1); return { id, ...this.mon.card(id), refs: o.refs, gone: o.gone ?? [], parts: w ? w.parts.map((amount, i) => ({ who: String(i + 1), amount, paid: i < w.in })) : [] }; }) };
      case "price": { const q = E.quote(service, a["ask"] as BkAsk); return typeof q === "string" ? no(q) : { ok: true, quote: q }; }
      case "order": { const key = `${me}-${String(a["key"])}`; if (!this.orders.has(key)) { const refs: string[] = []; for (const x of a["list"] as { service: string; ask: BkAsk }[]) { const r = E.hold(x.service, x.ask, { customer: me, source: "lynkbooking" }); if (!r.ok) { for (const i of refs) E.cancel(i, "customer", me); return no(r.why!, { at: refs.length }); } refs.push(r.id!); } this.orders.set(key, { m, refs }); } return { ok: true, order: key }; }
      case "saved": return { ok: true, saved: [...this.keep_list].map(([id, kind]) => ({ id, kind })) };
      case "save": { if (a["on"] === false) this.keep_list.delete(String(a["id"])); else this.keep_list.set(String(a["id"]), String(a["kind"])); return { ok: true }; }
      case "ask_first": { const id = `q${++this.n}`; this.asks.push({ id, m, service, q: String(a["words"]), a: null }); if (this.h.friend) setTimeout(() => void this.says("Yes. We are happy to help."), 5000); return { ok: true, id }; }
      case "answers_first": return { ok: true, asks: [...(this.rows.find((r) => r.service === service)?.asks ?? []).map((q, i) => ({ id: `s${i}`, ...q })), ...this.asks.filter((q) => q.service === service).map((q) => ({ id: q.id, q: q.q, a: q.a, mine: true }))] };
      case "wait": { const r = E.wait(service, a["ask"] as BkAsk, me); return r.ok ? { ok: true, id: r.id! } : no(r.why!); }
      case "said": return { ok: true, said: (this.rows.find((r) => r.service === service)?.said ?? []).map((s, i) => ({ key: `s${i}`, stars: Math.max(1, Math.round(s.score / 2)), words: s.good, reply: s.reply || null, t: s.t })) };
      case "ticket": { if (this.ticketFor(String(a["booking"]))) return { ok: true, id: String(a["booking"]), code: this.h.code() }; const b = E.get(String(a["booking"])); if (!b || b.customer !== me || b.state !== "confirmed") return no("state"); return { ok: true, id: b.id, code: E.freshTicket(b.id)! }; }
      case "talk": { const b = E.get(String(a["booking"])), key = String(a["key"]); if (!b || b.customer !== me) return no("none"); const l = this.talks.get(b.id) ?? []; if (!l.some((x) => x.key === key)) { l.push({ key, from: "guest", t, words: String(a["words"]) }); this.talks.set(b.id, l); if (this.h.hello) setTimeout(() => { l.push({ key: `h${key}`, from: "desk", t: E.now(), words: this.h.hello!() }); void this.fresh([...this.orders].find(([, o]) => o.refs.includes(b.id))?.[0] ?? "").then(this.h.after); }, 4000); } return { ok: true }; }
      case "talk_read": { const i = String(a["booking"]); this.read.set(i, (this.talks.get(i) ?? []).filter((x) => x.from === "desk").length); return { ok: true }; }
      case "answers": { const i = String(a["booking"]), b = E.get(i), f = this.rows.find((r) => r.service === b?.service)?.form ?? [], l = a["list"] as [number, string][]; if (!b || b.customer !== me || l.some(([n, w]) => !f[n] || !w.trim())) return no("answer"); const got = this.told_it.get(i) ?? new Set<number>(); for (const [n] of l) got.add(n); this.told_it.set(i, got); return { ok: true, missing: f.flatMap((x, n) => (x.must && !got.has(n) ? [n] : [])) }; }
      case "self_in": { const b = E.get(String(a["booking"])); return !b || b.customer !== me ? no("none") : { ...E.selfIn(b.id, me) }; }
      case "tip": { const i = String(a["booking"]), r = E.tip(i, a["amount"] as number, me), o = [...this.orders].find(([, x]) => x.refs[0] === i); return r.ok && o ? this.want({ kind: "tip", m, order: o[0], amount: a["amount"] as number, asks: [], parts: [], in: 0 }) : no(r.why ?? "none"); }
    }
    const mine = this.own_step(m, op, a); if (mine) return mine; const one = String(a["booking"] ?? ""), id = String(a["order"] ?? "") || [...this.orders].find(([, o]) => o.refs.includes(one))?.[0] || "", l = one ? this.own(id).filter((b) => b.id === one) : this.own(id);
    switch (op) {
      case "order_pay": { const n = a["n"] as number, due0 = l.reduce((k, b) => k + this.open_(b), 0), open = due0 + (due0 && a["order"] ? this.mon.due(id) : 0), each = Math.floor(open / n); if (!l.every(live)) return no("hold_over"); if (!open) return no("nothing_due"); if (n > 1) for (const b of l) E.keep(b.id, me); if (n > 1 && this.h.friend) setTimeout(() => { if (this.h.fails()) return; this.others(id); this.h.friend!(id); }, 6000); return this.want({ kind: "order", m, order: id, amount: open, asks: [], parts: Array.from({ length: n }, (_, i) => (i ? each : open - each * (n - 1))), in: 0 }); }
      case "order_book": { const held = l.filter((b) => b.state === "held"); const later = a["later"] === true ? this.dueFor(held) : null; if (a["later"] === true && later === null) return no("too_near"); if (later === null && held.some((b) => b.quote.total && !E.service(b.service)!.cash)) return no("pay_first"); if (later !== null) for (const b of held) b.later = later; return { ok: true, bookings: held.map((b) => ({ id: b.id, code: E.book(b.id).code ?? null })) }; }
      case "cost": case "order_cancel": { if (l.some((b) => !["held", "asked", "confirmed"].includes(b.state) || b.from <= t)) return no("state"); const f = l.map((b) => (b.state === "confirmed" ? Math.min(E.feeNow(b), b.quote.total) : 0)), back = l.reduce((n, b, i) => n + Math.max(0, b.quote.total - this.open_(b) - f[i]!), 0), fee = f.reduce((n, x) => n + x, 0); const last = !one || (this.orders.get(id)?.refs.length ?? 0) < 2, helps = last ? this.mon.helps(id, fee) : 0; if (op === "cost") return { ok: true, fee, back, ...(helps ? { helps } : {}) }; if (a["back"] !== back) return no("changed", { back, fee }); if (last) this.mon.cancelled(id, fee); for (const b of l) E.cancel(b.id, "customer", me); const rec = this.orders.get(id)!; if (one && rec.refs.length > 1) { rec.refs = rec.refs.filter((x) => x !== one); rec.gone = [...(rec.gone ?? []), one]; } return { ok: true, fee, back }; }
      case "seen_change": case "add": {
        const asks = op === "add" ? l.map((b, i): BkOther => ({ adds: i ? b.ask.adds ?? [] : (a["adds"] as BkAsk["adds"])! })) : (a["asks"] as BkOther[]), q = l.map((b, i) => this.canMove(b, asks[i]!)), bad = q.find((x) => typeof x === "string"); if (bad !== undefined) return no(bad as string); const Q = q as BkQuote[], was = l.reduce((n, b) => n + b.quote.total, 0), now = Q.reduce((n, x) => n + x.total, 0), ask = l.reduce((n, b, i) => n + (b.paid.length ? Math.max(0, Math.min(Q[i]!.total - b.quote.total, Q[i]!.total - (b.quote.total - this.open_(b)))) : asks[i]!.service && !E.service(asks[i]!.service!)?.cash ? Q[i]!.total : 0), 0), told = { was, now, ask };
        if (a["now"] === undefined) return { ok: true, ...told }; if (a["now"] !== now) return no("changed", told); if (ask) return { ...this.want({ kind: op === "add" ? "add" : "move", m, order: id, amount: ask, asks, refs: l.map((b) => b.id), parts: [], in: 0 }), ...told }; for (const [i, b] of l.entries()) E.change(b.id, asks[i]!, me); return { ok: true, ...told, done: true };
      }
    }
    return no("none");
  }

  // ---- the payment partner and the others
  /** The partner's answer for a payment of this order; one part of it, when several people pay. Null: it said no. */
  paid(order: string, ref: string): boolean { const w = [...this.wants].reverse().find(([, x]) => x.order === order); if (!w || this.h.fails()) return false; this.settle(w[0], ref); return true; }
  /** The friends pay their parts. */
  others(order: string): void { const w = [...this.wants].find(([, x]) => x.order === order && x.parts.length > 1); if (!w) return; while (this.wants.has(w[0])) this.settle(w[0], `other-${++this.n}`); }
  /** The customer is there: checked in. */
  came(order: string): boolean { return this.own(order).some((b) => this.E.door(this.h.codeOf(b.id) ?? "", this.E.service(b.service)!.place, "owner").answer === "ok"); }
  private settle(pay: string, ref: string): void {
    const w = this.wants.get(pay)!, E = this.E; if (w.kind === "group") { this.wants.delete(pay); this.moneyIn(w.order, w.amount, ref); return; } const l = w.refs ? w.refs.map((i) => E.get(i)!) : this.own(w.order); w.in++; if (w.kind === "order" && w.in < w.parts.length) return; this.wants.delete(pay); if (w.kind === "order") { for (const b of l) { const n = this.open_(b); if (n) E.paid(b.id, n, ref); } this.mon.paid(w.order); return; } if (w.kind === "tip") { E.paid(l[0]!.id, w.amount, ref); return; } for (const [i, b] of l.entries()) E.change(b.id, w.asks[i]!, this.h.me); let left = w.amount; for (const [i, b] of l.entries()) { const n = i === l.length - 1 ? left : Math.min(left, this.open_(b)); if (n) { E.paid(b.id, n, ref); left -= n; } }
  }
  async back(order: string): Promise<void> { if (!this.h.fails()) this.mon.refunded(order); if (this.orders.has(order)) for (const b of [...this.own(order), ...(this.orders.get(order)?.gone ?? []).map((i) => this.E.get(i)!)]) { const n = b.owed_back - this.gifted(b); if (n > 0 && !this.h.fails()) this.E.refunded(b.id, n, `back-${b.id}-${b.back.length}`); } await this.fresh(order); this.h.after(); }
  /** The business answers what it was asked. */
  async says(words: string): Promise<void> { for (const q of this.asks) q.a ??= words; for (const q of new Set(this.asks.map((x) => x.service))) await this.reread(q); this.h.after(); }
}
export class OfferPractice extends OrderPractice {
  readonly C: BookCloud; readonly O: OfferCloud;
  constructor(h: OpHost, offers: readonly OfNew[], L: LiveOffers) {
    super(h); for (const x of offers) this.open(x); this.C = this.cloud(L.B);
    this.O = new OfferCloud(this.C, L, { me: h.me, code: h.codeOf, key: () => `k${h.from ?? 0}-${++this.n}`, metres: (at) => offers.find((x) => at && x.at[0] === at[0] && x.at[1] === at[1])?.metres ?? 1000, pic: (svc, cat) => offers.find((x) => x.svc === svc && x.cat === cat)?.pic ?? `${svc}-${cat.replace("_", "-")}` });
  }
  // ---- a price of its own and a look first, as services/booking_wishes.py answers
  private wishes = new Map<string, { m: string; w: BdWish; ref: string }>();
  private wishNow(x: { w: BdWish; ref: string }): BdWish { const b = x.ref ? this.E.get(x.ref) : undefined, t = this.E.now(); return { ...x.w, state: b ? (b.state === "held" && b.until! > t ? "offered" : b.state === "held" || b.state === "released" ? "ended" : b.state === "cancelled" ? "cancelled" : "booked") : x.w.state === "asked" && x.w.start <= t ? "ended" : x.w.state }; }
  protected override mineMore(m: string): object { return { wishes: [...this.wishes.values()].filter((x) => x.m === m).map((x) => this.wishNow(x)) }; }
  protected override own_step(m: string, op: string, a: Record<string, unknown>): BdAnswer | null {
    if (op === "wish_off") { const x = this.wishes.get(String(a["wish"])); if (!x || x.w.state !== "asked") return { ok: false, why: "state" }; x.w.state = "cancelled"; return { ok: true }; } if (op !== "wish") return null;
    const W = OFFERS.wishes, id = `w-${String(a["key"])}`, kind = a["kind"] as BdWish["kind"], service = String(a["service"]), look = kind === "visit", s = this.E.service(service), ask: BkAsk = { start: a["start"] as number, minutes: look ? W.visit_minutes : (a["minutes"] as number), guests: look ? 1 : (a["guests"] as number) }; if (this.wishes.has(id)) return { ok: true, wish: id }; if (!s || s.way !== "thing" || s.per !== "hour") return { ok: false, why: "no_service" }; const why = this.E.can(service, ask); if (why) return { ok: false, why };
    const open = [...this.wishes.values()].map((x) => ({ m: x.m, w: this.wishNow(x) })).filter((x) => x.w.state === "asked"); if (open.some((x) => x.m === m && x.w.service === service && x.w.kind === kind)) return { ok: false, why: "same" }; if (open.length >= W.open_most) return { ok: false, why: "too_many" };
    this.wishes.set(id, { m, ref: "", w: { id, service, kind, start: ask.start!, minutes: ask.minutes!, guests: a["guests"] as number, t: this.E.now(), total: 0, until: 0, state: "asked", words: String(a["words"]), word: "", order: "" } }); if (this.h.friend) setTimeout(() => void this.wishYes(id), 5_000 + 1_500 * open.length); return { ok: true, wish: id };
  }
  /** The business says yes: to a look, or with a price a tenth below its usual one. */
  async wishYes(id: string, total?: number): Promise<boolean> {
    const x = this.wishes.get(id)!, w = x.w, E = this.E, look = w.kind === "visit", h = w.state === "asked" ? E.hold(w.service, { start: w.start, minutes: w.minutes, guests: w.guests }, { customer: this.h.me, source: "lynkbooking" }) : null; if (!h) return false; if (!h.ok) w.state = "no"; else {
      const b = E.get(h.id!)!, n = look ? 0 : total ?? Math.round((b.quote.total * 9) / 1_000) * 100; b.yes = true; b.until = Math.min(w.start, E.now() + OFFERS.wishes.offer_s); b.quote = { ...b.quote, lines: n ? [{ what: "price", n: 1, each: n, amount: n, tag: "" }] : [], total: n, deposit: n, late_fee: Math.round(n / 2), no_show_fee: n, ...(look ? { rule: "flexible" as const, free_until: w.start } : {}) };
      if (look) E.book(b.id); Object.assign(w, { total: n, until: b.until, order: id }); x.ref = b.id; this.orders.set(id, { m: x.m, refs: [b.id] });
    } await this.C.open(x.m); this.O.mirror(); this.h.after(); return h.ok;
  }
  protected fresh(order: string): Promise<unknown> { return this.O.paid(order); }
  protected async reread(service: string): Promise<void> { for (const x of this.O.offers()) if (Object.values(x.service).some((i) => i.endsWith(`.${service}`))) await this.O.read(x); }
  /** Finds everything on LynkBooking for these pages. */
  async seek(): Promise<boolean> { const r = await this.C.shelf(); if (r) this.O.fill(r.listings); return !!r; }
  /** A sample business opens: its place, its people or tables, and an offer for each way to take it. Halls with their own seats sell through the houses' own desks. */
  private open(x: OfNew): void {
    if (x.row) return; const E = this.E, by = "owner", w = OFFERS.ways[x.svc], m = x.handle.replace(/^@/, "").replace(/\./g, "-"), place = E.addPlace(x.by, x.zone, by).id!, open = x.open ?? [0, 1440], hours = Array.from({ length: 7 }, (_, d) => (!x.days || x.days.includes(d) ? [[...open] as [number, number]] : [])), units = (x.units ?? []).map((u) => ({ u, id: E.addUnit({ place, name: u.name, kind: x.svc === "table" ? "table" : x.svc === "appointment" ? "person" : x.svc === "ride" ? "vehicle" : "space", fits: u.fits, hours, by }).id! }));
    for (const o of x.options) {
      const r = E.addService({ place, name: x.options.length > 1 ? `${x.name}: ${o.name}` : x.name, way: x.svc === "class" ? "class" : OP_WAYS[w], kind: w === "table" ? "table" : w === "time" ? "appointment" : w === "hours" ? "space" : x.svc === "class" || x.svc === "event" || x.svc === "cinema" ? x.svc : "tour", per: w === "session" || w === "table" ? "guest" : w === "hours" ? "hour" : "booking", price: o.price, currency: x.currency, minutes: o.minutes, step: x.step ?? 30, rule: x.free_h, late_bp: 5_000, no_show_bp: 10_000, groups: x.groups ?? {}, cash: x.there, long_hold_s: 7_200, codes: { WELCOME: 1_000 }, by, adds: x.extras.map((e) => ({ kind: e.kind, name: e.name, price: e.price, per: e.per, most: e.most })), ...(w === "session" ? {} : { needs: [units.filter((u) => w !== "table" || o.most === undefined || u.u.fits <= o.most).map((u) => u.id)] }) }); if (!r.ok) throw new Error(`${x.id}: ${r.why}`);
      if (w === "session") { const t = E.now(), from = bkDate(t, x.zone); for (let i = 0; i < 28; i++) { const d = bkDay(from, i); if ((x.on && !x.on.includes(d)) || (x.days && !x.days.includes(new Date(`${d}T00:00:00Z`).getUTCDay()))) continue; for (const k of x.times ?? []) { const s = bkAt(d, k, x.zone); if (s > t) E.addSession({ service: r.id!, from: s, minutes: o.minutes, room: x.room ?? 10, by }); } } }
      this.rows.push({ m, service: r.id!, name: x.by, handle: x.handle, svc: x.svc, at: x.at, stars: { n: x.score?.n ?? 0, tenths: x.score ? Math.round(x.score.tenths / 2) : null }, asks: x.asks ?? [], said: x.said, ...(x.form ? { form: x.form } : {}), page: { svc: x.svc, cat: x.cat, about: x.about, meet: x.meet, area: x.area, facts: [...x.facts], langs: [...x.langs], inside: [...x.inside], outside: [...x.outside], bring: [...x.bring], ...(x.with ? { with: [...x.with] } : {}), ...(x.film ? { film: x.film } : {}), rules: [...x.rules], from_age: x.from_age, ...(x.later ? { later: true } : {}) } });
    }
  }
}
export interface OpOpen { parts: OfferPart[]; /** The practice cloud of an order; undefined: the order is not one of these. */ of: (order: string) => { V: OfferPractice; P: OfferPart } | undefined; seek: () => Promise<void> }
/** Opened once the later part has arrived: the pages of these services, each asking its practice cloud. Friends pay and a business answers a little later. */
export function opOpen(h: Omit<OpHost, "refused" | "keep" | "codeOf" | "friend">, page: MpHost, offers: readonly OfNew[], sets: readonly (readonly OfSvc[])[], codeOf: (booking: string) => string | undefined): OpOpen {
  const l = sets.map((svcs, i) => {
    const x = {} as { V: OfferPractice; P: OfferPart }, { ticket: _own, ...rest } = page; x.P = new OfferPart({ ...rest, offers: (L) => (x.V = new OfferPractice({ ...h, from: (h.from ?? 0) + (i + 1) * 10_000, keep: (b, c) => page.keep?.(b, c), codeOf, refused: (w) => { x.P.refusedBy(w); h.after(); }, friend: (o) => void x.P.answered(o).then(h.after) }, offers.filter((y) => svcs.includes(y.svc)), L)).O }, svcs); x.P.waits = []; return x;
  });
  return { parts: l.map((x) => x.P), of: (o) => l.find((x) => x.P.orders.has(o)), seek: async () => { await Promise.all(l.map(async (x) => { x.P.ready(); await x.V.seek(); })); h.after(); } };
}
