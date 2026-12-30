/** More of LynkBooking on its engine (section 8; master blueprint 64.9): rules for a stay or a sitting, the price calendar, last-minute
 *  offers, repeating bookings, passes, gifts, sharing the cost, several bookings made as one, forms before the visit, reviews, company
 *  rules and calendars kept in step with other sites. Only the provider's answer makes a pass, a gift or a share paid; codes are kept
 *  only as digests; words people write are kept only as references. It brings in no other service. */
import type { WkPeople } from "./whodesk.js";
import type { BdPage, BdHouse, BdWish } from "./bookcloud.js";
import { hrWhy } from "./houserules.js";
import { skPrice } from "./stayask.js";
import type { PhCard } from "./photoedit.js";
import type { SkGroup, SkPick, SkWrong } from "./stayask.js";
import { BOOKINGS } from "./bookings.generated.js";
import { bkAt, bkDate, bkDay, bkMinute, bkWeekday } from "./booklive.js";
import type { Bk, BkAsk, BkRes, BkService, BkSource, LiveBooking } from "./booklive.js";

const BP_PLUS = BOOKINGS.plus;
export interface BpRules { min_nights?: number; max_nights?: number; /** Days a stay may not start on (0 is Monday). */ no_arrival?: readonly number[]; notice_s?: number; ahead_days?: number; /** Guests who may arrive at one start time. */ arrive_max?: number }
export interface BpPass { id: string; name: string; services: string[]; uses: number; days: number; price: number; currency: string; customer: string; paid: { ref: string; t: number } | null }
/** A pass a business sells on its own page. */
export interface BpKind { id: string; name: string; services: string[]; uses: number; days: number; price: number; currency: string }
export interface BpGift { id: string; digest: string; amount: number; currency: string; until: number; paid: string | null; used: string | null }
export interface BpShare { id: string; booking: string; parts: { who: string; amount: number; ref: string | null }[] }
export interface BpOrder { id: string; customer: string; bookings: string[] }
export interface BpReview { booking: string; stars: number; words: string | null; t: number; reply: string | null }
/** Messages between a guest and the business about one booking (services/booking_talk.py); `new`: how many the reader has not seen. */
export interface BtLine { key: string; from: "guest" | "desk"; t: number; words: string; /** Written here, not at the cloud yet. */ waits?: boolean }
export interface BtTalk { list: BtLine[]; new: number }
export const BT_OPEN = 30 * 86400;
export interface BpCompany { id: string; name: string; people: string[]; approvers: string[]; /** Above this a manager says yes first; null means always. */ free_to: number | null; most: number | null; currency: string; kinds: readonly string[] }
export interface BpTrip { id: string; company: string; booking: string; who: string; state: "asked" | "approved" | "refused"; by: string | null; why: string }

const bpNo = (why: string): BkRes => ({ ok: false, why });
const bpWhole = (n: number, least = 0): boolean => Number.isSafeInteger(n) && n >= least;

export class LiveBookingPlus {
  rules = new Map<string, BpRules>(); last = new Map<string, { within_s: number; bp: number }>(); passes: BpPass[] = []; kinds: BpKind[] = []; gifts: BpGift[] = []; shares: BpShare[] = []; orders: BpOrder[] = []; reviews: BpReview[] = [];
  forms = new Map<string, { q: string; must: boolean }[]>(); answers = new Map<string, Map<number, string>>(); companies: BpCompany[] = []; trips: BpTrip[] = [];
  private n = 0;
  constructor(public book: LiveBooking, private digest: (code: string) => string) {
    book.guards.push((s, a, from, _to, but) => this.stop(s, a, from, but));
    book.offersOn.push((s, _a, start) => { const o = this.last.get(s.id); return o && start > book.now() && start - book.now() <= o.within_s ? { tag: "last_minute", bp: o.bp } : null; });
  }
  private role(who: string): string { return this.book.people.find((p) => p.id === who)?.role ?? ""; }
  private sets(who: string): boolean { return (BOOKINGS.roles.set_up as readonly string[]).includes(this.role(who)); }
  private desk(who: string): boolean { return (BOOKINGS.roles.desk as readonly string[]).includes(this.role(who)); }
  private id(p: string): string { return `${p}${++this.n}`; }

  // ---- rules of a stay or a sitting
  /** What a guest sets aside on their own card, by service; the payment partner holds it (services/deposits.py). */ readonly keepFree = new Map<string, number>();
  /** How to reach a room, in words; only who checked in reads it, on their own ticket. */ readonly ways = new Map<string, string>();
  setWay(unit: string, way: string, by: string): BkRes { if (!this.sets(by) || !this.book.units.some((u) => u.id === unit)) return bpNo("not_allowed"); const w = way.trim().split(/\s+/).join(" ").slice(0, 400); if (w) this.ways.set(unit, w); else this.ways.delete(unit); return { ok: true }; }
  /** The lock of a room in the business's own lock system, and the bookings whose phone key a desk stopped (services/room_keys.py). */ readonly locks = new Map<string, string>(); readonly stops = new Set<string>();
  setLock(unit: string, lock: string, by: string): BkRes { if (!this.sets(by) || this.book.units.find((u) => u.id === unit)?.kind !== "room") return bpNo("not_allowed"); const w = lock.trim().split(/\s+/).join(" ").slice(0, 80); if (w && [...this.locks].some(([u, l]) => l === w && u !== unit)) return bpNo("taken"); if (w) this.locks.set(unit, w); else this.locks.delete(unit); return { ok: true }; }
  stopKey(id: string, on: boolean, by: string): BkRes { if (!(BOOKINGS.roles.desk as readonly string[]).includes(this.role(by)) || !this.book.get(id)) return bpNo("not_allowed"); if (on) this.stops.add(id); else this.stops.delete(id); return { ok: true }; }
  readonly talks = new Map<string, BtTalk>(); /** Who a booking is for, as the customer wrote it. */ readonly whos = new Map<string, WkPeople>();
  talkOpen(id: string): boolean { const b = this.book.get(id); return !!b && !["held", "released"].includes(b.state) && this.book.now() < b.to + BT_OPEN; }
  /** One message of the business to its guest. A key is one message, however often it is sent. */
  say(id: string, words: string, key: string, by: string, _lang = "en", from: BtLine["from"] = "desk"): BkRes { const w = words.trim().slice(0, 1000), x = this.talks.get(id) ?? { list: [], new: 0 }; if (from === "desk" && !(BOOKINGS.roles.desk as readonly string[]).includes(this.role(by))) return bpNo("not_allowed"); if (!w) return bpNo("name"); if (!this.talkOpen(id)) return bpNo("state"); if (!x.list.some((l) => l.key === key)) x.list = [...x.list, { key, from, t: this.book.now(), words: w }]; x.new = from === "desk" ? 0 : x.new + 1; this.talks.set(id, x); return { ok: true }; }
  heard(id: string, _by: string): BkRes { const x = this.talks.get(id); if (!x?.new) return bpNo("already"); x.new = 0; return { ok: true }; }
  setKeep(service: string, amount: number, by: string): BkRes { if (!this.sets(by)) return bpNo("not_allowed"); if (!bpWhole(amount)) return bpNo("not_whole"); if (amount) this.keepFree.set(service, amount); else this.keepFree.delete(service); return { ok: true }; }
  setRules(service: string, r: BpRules, by: string): BkRes {
    if (!this.sets(by)) return bpNo("not_allowed");
    if (!this.book.service(service)) return bpNo("no_service");
    if ([r.min_nights, r.max_nights, r.arrive_max].some((x) => x !== undefined && !bpWhole(x, 1)) || [r.notice_s, r.ahead_days].some((x) => x !== undefined && !bpWhole(x)) || (r.min_nights ?? 1) > (r.max_nights ?? 365) || (r.no_arrival ?? []).some((d) => d < 0 || d > 6) || new Set(r.no_arrival ?? []).size > 6) return bpNo("rules");
    this.rules.set(service, { ...r }); return { ok: true };
  }
  private stop(s: BkService, a: BkAsk, from: number, but: string): string | null {
    const r = this.rules.get(s.id), now = this.book.now(), zone = this.book.zone(s);
    if (!r) return null;
    if (s.way === "nights" && a.nights !== undefined) { if (a.nights < (r.min_nights ?? 1)) return "stay_too_short"; if (a.nights > (r.max_nights ?? 365)) return "stay_too_long"; if (r.no_arrival?.includes(bkWeekday(a.date!))) return "no_arrival"; }
    if (r.notice_s !== undefined && from - now < r.notice_s) return "too_soon";
    if (r.ahead_days !== undefined && bkDate(from, zone) > bkDay(bkDate(now, zone), r.ahead_days)) return "too_far";
    if (r.arrive_max !== undefined && this.book.bookings.filter((b) => b.id !== but && b.service === s.id && b.from === from && ["confirmed", "asked", "checked_in", "held"].includes(b.state) && (b.state !== "held" || b.until! > now)).reduce((n, b) => n + b.guests, 0) + a.guests > r.arrive_max) return "too_many_at_once";
    return null;
  }
  /** The full price of a stay for each first night, null when it cannot be booked, and the cheapest days. */
  prices(service: string, from: string, days: number, nights: number, guests: number): { days: { date: string; total: number | null }[]; cheapest: number | null } {
    const out: { date: string; total: number | null }[] = [], s = this.book.service(service);
    for (let i = 0; s?.way === "nights" && i < Math.min(days, 366); i++) {
      const date = bkDay(from, i), a: BkAsk = { date, nights, guests }, q = this.book.quote(service, a);
      out.push({ date, total: typeof q === "string" || this.book.can(service, a) !== null ? null : q.total });
    }
    const ok = out.flatMap((d) => (d.total === null ? [] : [d.total]));
    return { days: out, cheapest: ok.length ? Math.min(...ok) : null };
  }
  /** A price for places still empty shortly before, always with its own line on the price. */
  setLast(service: string, within_s: number, bp: number, by: string): BkRes {
    if (!this.sets(by)) return bpNo("not_allowed");
    if (!this.book.service(service)) return bpNo("no_service");
    if (!bpWhole(within_s) || !bpWhole(bp) || bp > 9000) return bpNo("share");
    if (bp) this.last.set(service, { within_s, bp }); else this.last.delete(service);
    return { ok: true };
  }

  // ---- the same time again
  /** The same time of day every so many days: every time that is free is held, the others are named. `all` books every one or none. */
  repeat(service: string, a: BkAsk & { start: number }, x: { every: number; times: number; customer: string; source: BkSource; all?: boolean }): BkRes & { made?: string[]; missed?: { start: number; why: string }[] } {
    const s = this.book.service(service);
    if (!s || !["time", "table", "thing"].includes(s.way)) return bpNo("no_service");
    if (!(BP_PLUS.repeat.every_days as readonly number[]).includes(x.every) || !bpWhole(x.times, 2) || x.times > BP_PLUS.repeat.max) return bpNo("times");
    const zone = this.book.zone(s), day = bkDate(a.start, zone), minute = bkMinute(a.start, zone), made: string[] = [], missed: { start: number; why: string }[] = [];
    for (let i = 0; i < x.times; i++) {
      const start = bkAt(bkDay(day, i * x.every), minute, zone), r = this.book.hold(service, { ...a, start }, { customer: x.customer, source: x.source });
      if (r.ok) made.push(r.id!); else missed.push({ start, why: r.why! });
    }
    if (x.all && missed.length) { for (const id of made) this.book.cancel(id, "customer", x.customer); return { ok: false, why: "not_all_free", missed }; }
    return made.length ? { ok: true, made, missed } : { ok: false, why: "full", missed };
  }

  // ---- passes
  sellPass(x: { name: string; services: readonly string[]; uses: number; days: number; price: number; currency: string; customer: string; by: string }): BkRes {
    if (!this.desk(x.by)) return bpNo("not_allowed");
    if (!x.name.trim() || !x.customer.trim()) return bpNo("name");
    if (!x.services.length || x.services.some((s) => this.book.service(s)?.currency !== x.currency)) return bpNo("no_service");
    if (!bpWhole(x.uses, 1) || x.uses > BP_PLUS.uses_max || !bpWhole(x.days, 1) || !bpWhole(x.price)) return bpNo("not_whole");
    const id = this.id("ps"); this.passes.push({ id, name: x.name.trim(), services: [...x.services], uses: x.uses, days: x.days, price: x.price, currency: x.currency, customer: x.customer, paid: x.price ? null : { ref: "free", t: this.book.now() } });
    return { ok: true, id };
  }
  setKind(x: Omit<BpKind, "id">, by: string): BkRes {
    if (!this.sets(by)) return bpNo("not_allowed"); if (!x.name.trim()) return bpNo("name"); if (!x.services.length || x.services.some((s) => this.book.service(s)?.currency !== x.currency)) return bpNo("no_service");
    if (!bpWhole(x.uses, 1) || x.uses > BP_PLUS.uses_max || !bpWhole(x.days, 1) || x.days > BP_PLUS.gift_days_max || !bpWhole(x.price, 1)) return bpNo("not_whole");
    const id = this.id("pk"); this.kinds.push({ ...x, id, name: x.name.trim(), services: [...x.services] }); return { ok: true, id };
  }
  /** No longer sold; passes already sold go on. */
  endKind(id: string, by: string): BkRes { if (!this.sets(by)) return bpNo("not_allowed"); this.kinds = this.kinds.filter((k) => k.id !== id); return { ok: true }; }
  /** A person buys one: theirs, and worth something, only once it is paid. */
  buyKind(id: string, customer: string): BkRes { const k = this.kinds.find((x) => x.id === id); if (!k) return bpNo("no_pass"); const { id: _k, ...x } = k, p = this.id("ps"); this.passes.push({ ...x, id: p, services: [...k.services], customer, paid: null }); return { ok: true, id: p }; }
  passPaid(id: string, amount: number, ref: string): BkRes {
    const p = this.passes.find((x) => x.id === id);
    if (!p) return bpNo("no_pass");
    if (p.paid) return p.paid.ref === ref ? { ok: true } : bpNo("paid_already");
    if (amount !== p.price) return bpNo("amount");
    p.paid = { ref, t: this.book.now() }; return { ok: true };
  }
  /** Uses left: a booking that was cancelled for free, or freed, gives its use back by itself. */
  usesLeft(id: string): number {
    const p = this.passes.find((x) => x.id === id);
    if (!p?.paid) return 0;
    return p.uses - this.book.bookings.filter((b) => b.pass === id && (["held", "asked", "confirmed", "checked_in"].includes(b.state) || ((b.state === "cancelled" || b.state === "no_show") && b.fee > 0))).length;
  }
  usePass(booking: string, pass: string): BkRes & { code?: string } {
    const b = this.book.get(booking), p = this.passes.find((x) => x.id === pass);
    if (!b || !p) return bpNo("no_pass");
    if (b.customer !== p.customer) return bpNo("not_allowed");
    if (!p.paid) return bpNo("pay_first");
    if (!p.services.includes(b.service)) return bpNo("no_service");
    if (b.from >= p.paid.t + p.days * 86400) return bpNo("over");
    if (b.paid.length || b.pass) return bpNo("paid_already");
    if (this.usesLeft(pass) < 1) return bpNo("no_uses");
    b.pass = pass; const r = b.quote.total ? this.book.paid(booking, b.quote.total, `pass:${pass}:${booking}`) : this.book.book(booking);
    if (!r.ok) { b.pass = null; b.paid = []; b.owed_back = 0; }
    return r;
  }

  // ---- gifts
  gift(x: { amount: number; currency: string; days: number; code: string }): BkRes {
    if (!bpWhole(x.amount, 1) || !bpWhole(x.days, 1) || x.days > BP_PLUS.gift_days_max || !x.code.trim()) return bpNo("not_whole");
    const digest = this.digest(x.code);
    if (this.gifts.some((g) => g.digest === digest)) return bpNo("code");
    const id = this.id("gf"); this.gifts.push({ id, digest, amount: x.amount, currency: x.currency, until: this.book.now() + x.days * 86400, paid: null, used: null }); return { ok: true, id };
  }
  giftPaid(id: string, amount: number, ref: string): BkRes {
    const g = this.gifts.find((x) => x.id === id);
    if (!g) return bpNo("no_gift");
    if (g.paid) return g.paid === ref ? { ok: true } : bpNo("paid_already");
    if (amount !== g.amount) return bpNo("amount");
    g.paid = ref; return { ok: true };
  }
  /** A gift pays for one booking, up to its amount; what is over stays on a new gift that keeps the same last day. */
  useGift(booking: string, code: string, rest?: string): BkRes & { code?: string; rest?: number } {
    const b = this.book.get(booking), g = this.gifts.find((x) => x.digest === this.digest(code));
    if (!b || !g || !g.paid) return bpNo("no_gift");
    if (g.used) return bpNo("used");
    if (this.book.now() > g.until) return bpNo("over");
    if (g.currency !== b.quote.currency) return bpNo("currency");
    const due = b.quote.total - this.book.paidIn(b), take = Math.min(due, g.amount), over = g.amount - take;
    if (take < 1) return bpNo("nothing_to_pay");
    if (over && (!rest?.trim() || this.gifts.some((x) => x.digest === this.digest(rest)))) return bpNo("code");
    const r = this.book.paid(booking, take, `gift:${g.id}`);
    if (!r.ok) return r;
    g.used = booking;
    if (over) this.gifts.push({ id: this.id("gf"), digest: this.digest(rest!), amount: over, currency: g.currency, until: g.until, paid: `gift:${g.id}`, used: null });
    return { ...r, rest: over };
  }

  /** What a gift paid goes back as a gift, never as money to somebody else; the money the customer paid goes back through the provider. */
  giftBack(booking: string, code: string): BkRes {
    const b = this.book.get(booking); if (!b) return bpNo("no_booking");
    const from = b.paid.filter((p) => p.ref.startsWith("gift:")), done = this.gifts.filter((g) => g.paid === `back:${booking}`).reduce((n, g) => n + g.amount, 0), amount = Math.min(b.owed_back, from.reduce((n, p) => n + p.amount, 0) - done);
    if (amount < 1) return bpNo("nothing_owed");
    if (!code.trim() || this.gifts.some((g) => g.digest === this.digest(code))) return bpNo("code");
    const until = Math.max(...from.map((p) => this.gifts.find((g) => `gift:${g.id}` === p.ref)!.until)), r = this.book.refunded(booking, amount, `back:${booking}`);
    if (!r.ok) return r;
    const id = this.id("gf"); this.gifts.push({ id, digest: this.digest(code), amount, currency: b.quote.currency, until, paid: `back:${booking}`, used: null }); return { ok: true, id };
  }

  // ---- sharing the cost
  /** Equal parts that add up exactly: the first ones pay the odd minor units. The booking is booked once every part is confirmed. */
  share(booking: string, who: readonly string[]): BkRes & { parts?: { who: string; amount: number }[] } {
    const b = this.book.get(booking), n = who.length;
    if (!b || b.state !== "held") return bpNo("no_booking");
    if (n < 2 || n > BP_PLUS.share_max || new Set(who).size !== n || b.quote.total < n) return bpNo("people");
    if (b.paid.length || this.shares.some((s) => s.booking === booking)) return bpNo("paid_already");
    const each = Math.floor(b.quote.total / n), odd = b.quote.total - each * n, parts = who.map((w, i) => ({ who: w, amount: each + (i < odd ? 1 : 0), ref: null }));
    const id = this.id("sh"); this.shares.push({ id, booking, parts }); return { ok: true, id, parts: parts.map(({ who: w, amount }) => ({ who: w, amount })) };
  }
  sharePaid(id: string, who: string, amount: number, ref: string): BkRes & { code?: string; left?: number } {
    const s = this.shares.find((x) => x.id === id), p = s?.parts.find((x) => x.who === who);
    if (!s || !p) return bpNo("not_allowed");
    if (p.ref) return p.ref === ref ? { ok: true } : bpNo("paid_already");
    if (amount !== p.amount) return bpNo("amount");
    const r = this.book.paid(s.booking, amount, ref);
    if (r.ok) p.ref = ref;
    return r.ok ? { ...r, left: s.parts.filter((x) => !x.ref).length } : r;
  }

  // ---- several bookings made as one
  /** All held or none, for one person: a flight's transfer, a room and a tour, or three treatments one after the other. */
  order(list: readonly { service: string; ask: BkAsk }[], customer: string, source: BkSource): BkRes & { totals?: { currency: string; total: number }[]; at?: number } {
    if (list.length < 2 || list.length > BP_PLUS.order_max) return bpNo("times");
    const made: string[] = [];
    for (const [i, x] of list.entries()) {
      const r = this.book.hold(x.service, x.ask, { customer, source });
      if (!r.ok) { for (const id of made) this.book.cancel(id, "customer", customer); return { ok: false, why: r.why!, at: i }; }
      made.push(r.id!);
    }
    const id = this.id("or"), totals = new Map<string, number>();
    for (const b of made) { const q = this.book.get(b)!.quote; totals.set(q.currency, (totals.get(q.currency) ?? 0) + q.total); }
    this.orders.push({ id, customer, bookings: made });
    return { ok: true, id, totals: [...totals].map(([currency, total]) => ({ currency, total })) };     // currencies are never added together
  }
  /** The order as one timeline, with the parts that are too close together, that overlap, or that lost the part before them. */
  timeline(order: string, travel_min: Readonly<Record<string, number>> = {}): { parts: { booking: string; from: number; to: number; state: Bk["state"] }[]; trouble: { booking: string; why: "overlap" | "tight" | "part_before_gone"; short_min: number }[] } | null {
    const o = this.orders.find((x) => x.id === order);
    if (!o) return null;
    const all = o.bookings.map((b) => this.book.get(b)!).sort((a, b) => a.from - b.from), trouble: { booking: string; why: "overlap" | "tight" | "part_before_gone"; short_min: number }[] = [];
    const live = (b: Bk): boolean => ["held", "asked", "confirmed", "checked_in"].includes(b.state);
    all.forEach((b, i) => {
      if (!i || !live(b)) return;
      const before = all[i - 1]!;
      if (!live(before)) { trouble.push({ booking: b.id, why: "part_before_gone", short_min: 0 }); return; }
      const gap = Math.floor((b.from - before.to) / 60), need = travel_min[b.id] ?? BP_PLUS.connect_min;
      if (this.nightsOver(before, b)) return;                                                              // a tour during a stay is not a clash
      if (gap < 0) trouble.push({ booking: b.id, why: "overlap", short_min: -gap }); else if (gap < need) trouble.push({ booking: b.id, why: "tight", short_min: need - gap });
    });
    return { parts: all.map((b) => ({ booking: b.id, from: b.from, to: b.to, state: b.state })), trouble };
  }
  private nightsOver(a: Bk, b: Bk): boolean { return this.book.service(a.service)!.way === "nights" && b.from < a.to && this.book.service(b.service)!.way !== "nights"; }

  // ---- what customers read about an offer, and what they ask before booking
  /** The business's own words about its offers, by service (services/booking_orders.py). */ pages = new Map<string, BdPage>(); asks: { id: string; service: string; q: string; a: string | null; t: number }[] = [];
  setPage(service: string, page: BdPage, by: string): BkRes { if (!this.sets(by)) return bpNo("not_allowed"); if (!this.book.service(service)) return bpNo("no_service"); if ((page.about ?? "").length > 2_000 || (page.meet ?? "").length > 300 || (page.area ?? "").length > 80 || (["inside", "outside", "bring", "rules"] as const).some((k) => (page[k] ?? []).length > 30 || (page[k] ?? []).some((x) => !x.trim() || x.length > 200))) return bpNo("page"); this.pages.set(service, page); return { ok: true }; }
  /** What a place to sleep is, by place (services/booking_houses.py). */ houses = new Map<string, BdHouse>();
  setHouse(place: string, house: BdHouse, by: string): BkRes { if (!this.sets(by)) return bpNo("not_allowed"); const why = hrWhy(this.book, place, house); if (why) return bpNo(why); this.houses.set(place, house); return { ok: true }; }
  answerFirst(id: string, words: string, by: string): BkRes { if (!this.desk(by)) return bpNo("not_allowed"); const q = this.asks.find((x) => x.id === id); if (!q) return bpNo("no_booking"); if (!words.trim()) return bpNo("answer"); q.a = words.trim(); return { ok: true }; }

  // ---- what guests of a hotel or a home ask the house for (services/booking_stay.py)
  wrongs: SkWrong[] = []; groups: SkGroup[] = [];
  answerWrong(order: string, words: string, by: string): BkRes { if (!this.desk(by)) return bpNo("not_allowed"); const x = this.wrongs.find((w) => w.order === order); if (!x || x.state !== "sent") return bpNo("state"); if (!words.trim()) return bpNo("answer"); x.word = words.trim(); x.state = "coming"; return { ok: true }; }
  /** One price for all rooms of a group, for the whole price that was shown first. */
  groupOffer(id: string, each: number, rooms: readonly SkPick[], now: number, by: string): BkRes { if (!this.desk(by)) return bpNo("not_allowed"); const g = this.groups.find((x) => x.id === id); if (!g || g.state !== "asked") return bpNo("state"); const p = skPrice(this.book, this.houses.get(g.place), g, each, rooms); if (typeof p === "string") return bpNo(p); if (p.total !== now) return bpNo("changed"); if (rooms.some((x) => x.n > (g.free.find((f) => f.service === x.service)?.n ?? 0))) return bpNo("full"); Object.assign(g, { state: "offered", each, total: p.total, ask: p.first, due: p.due }); return { ok: true }; }
  groupNo(id: string, by: string): BkRes { if (!this.desk(by)) return bpNo("not_allowed"); const g = this.groups.find((x) => x.id === id); if (!g || g.state !== "asked") return bpNo("state"); g.state = "no"; return { ok: true }; }

  // ---- a price of its own, and a look at the place first (services/booking_wishes.py)
  wishes: BdWish[] = [];
  /** The business's own photos (services/booking_photos.py). */ photos: PhCard[] = [];
  /** A price is the whole price: the time is held for the person at exactly that. A look is booked at once and free. */
  wishYes(id: string, total: number, words: string, by: string): BkRes { if (!this.desk(by)) return bpNo("not_allowed"); const w = this.wishes.find((x) => x.id === id); if (!w || w.state !== "asked") return bpNo("state"); if (w.start <= this.book.now()) return bpNo("past"); if (w.kind === "price" && (!Number.isSafeInteger(total) || total < 1)) return bpNo("number"); if (!w.free) return bpNo("full"); w.state = w.kind === "visit" ? "booked" : "offered"; w.total = w.kind === "visit" ? 0 : total; w.word = words.trim(); return { ok: true }; }
  wishNo(id: string, words: string, by: string): BkRes { if (!this.desk(by)) return bpNo("not_allowed"); const w = this.wishes.find((x) => x.id === id); if (!w || w.state !== "asked") return bpNo("state"); w.state = "no"; w.word = words.trim(); return { ok: true }; }

  // ---- forms before the visit
  setForm(service: string, form: readonly { q: string; must: boolean }[], by: string): BkRes {
    if (!this.sets(by)) return bpNo("not_allowed");
    if (!this.book.service(service)) return bpNo("no_service");
    if (form.length > BP_PLUS.form_max || form.some((f) => !f.q.trim())) return bpNo("form");
    this.forms.set(service, form.map((f) => ({ q: f.q.trim(), must: f.must }))); return { ok: true };
  }
  /** An answer is kept as a reference to where it is stored, never as words here. */
  answer(booking: string, n: number, ref: string, who: string): BkRes {
    const b = this.book.get(booking), f = b && this.forms.get(b.service);
    if (!b || !f?.[n]) return bpNo("no_booking");
    if (who !== b.customer && !this.desk(who)) return bpNo("not_allowed");
    if (!ref.trim()) return bpNo("answer");
    const m = this.answers.get(booking) ?? new Map<number, string>(); m.set(n, ref); this.answers.set(booking, m); return { ok: true };
  }
  missing(booking: string): number[] {
    const b = this.book.get(booking), f = b ? this.forms.get(b.service) ?? [] : [];
    return f.flatMap((x, i) => (x.must && !this.answers.get(booking)?.has(i) ? [i] : []));
  }

  // ---- reviews
  review(booking: string, stars: number, words: string | null, who: string): BkRes {
    const b = this.book.get(booking);
    if (!b || b.customer !== who) return bpNo("not_allowed");
    if (b.state !== "checked_in") return bpNo("not_there");
    if (this.book.now() < b.from || this.book.now() > b.to + BP_PLUS.review.days * 86400) return bpNo("time");
    if (!bpWhole(stars, 1) || stars > BP_PLUS.review.stars) return bpNo("stars");
    if (this.reviews.some((r) => r.booking === booking)) return bpNo("already");
    this.reviews.push({ booking, stars, words, t: this.book.now(), reply: null }); return { ok: true };
  }
  reply(booking: string, words: string, by: string): BkRes {
    const r = this.reviews.find((x) => x.booking === booking);
    if (!this.desk(by)) return bpNo("not_allowed");
    if (!r || r.reply || !words.trim()) return bpNo("already");
    r.reply = words; return { ok: true };
  }
  /** The average in tenths, with how many it comes from. */
  stars(service: string): { n: number; tenths: number | null } {
    const l = this.reviews.filter((r) => this.book.get(r.booking)!.service === service), sum = l.reduce((n, r) => n + r.stars, 0);
    return { n: l.length, tenths: l.length ? Math.floor((sum * 10 * 2 + l.length) / (2 * l.length)) : null };
  }

  // ---- a company's own rules
  addCompany(x: Omit<BpCompany, "id">): BkRes {
    if (!x.name.trim() || !x.approvers.length || [x.free_to, x.most].some((n) => n !== null && !bpWhole(n)) || (x.most !== null && x.free_to !== null && x.free_to > x.most)) return bpNo("rules");
    const id = this.id("co"); this.companies.push({ ...x, id, people: [...x.people], approvers: [...x.approvers] }); return { ok: true, id };
  }
  /** Asking to book for work: inside the rules at once, above them after someone else's yes, and never beyond the most. */
  forWork(company: string, booking: string, who: string, why: string): BkRes & { state?: BpTrip["state"] } {
    const c = this.companies.find((x) => x.id === company), b = this.book.get(booking);
    if (!c || !b || !c.people.includes(who)) return bpNo("not_allowed");
    if (this.trips.some((t) => t.booking === booking)) return bpNo("already");
    if (b.quote.currency !== c.currency) return bpNo("currency");
    if (c.kinds.length && !c.kinds.includes(this.book.service(b.service)!.kind)) return bpNo("kind");
    if (c.most !== null && b.quote.total > c.most) return bpNo("too_much");
    const free = c.free_to !== null && b.quote.total <= c.free_to, id = this.id("tr");
    if (!free && !why.trim()) return bpNo("reason");
    this.trips.push({ id, company, booking, who, state: free ? "approved" : "asked", by: null, why }); return { ok: true, id, state: free ? "approved" : "asked" };
  }
  decide(trip: string, yes: boolean, by: string): BkRes {
    const t = this.trips.find((x) => x.id === trip), c = t && this.companies.find((x) => x.id === t.company);
    if (!t || !c || t.state !== "asked") return bpNo("state");
    if (!c.approvers.includes(by)) return bpNo("not_allowed");
    if (t.who === by) return bpNo("someone_else");
    t.state = yes ? "approved" : "refused"; t.by = by;
    if (!yes) this.book.cancel(t.booking, "customer", this.book.get(t.booking)!.customer);
    return { ok: true };
  }
  /** What the company is billed for a month: only trips approved and not cancelled for free. */
  companyMonth(company: string, month: string): { booking: string; who: string; amount: number }[] {
    return this.trips.filter((t) => t.company === company && t.state === "approved").flatMap((t) => {
      const b = this.book.get(t.booking)!, zone = this.book.zone(this.book.service(b.service)!);
      const amount = b.state === "confirmed" || b.state === "checked_in" ? b.quote.total : b.state === "cancelled" || b.state === "no_show" ? b.fee : 0;
      return amount && bkDate(b.from, zone).startsWith(month) ? [{ booking: b.id, who: t.who, amount }] : [];
    });
  }

  // ---- calendars kept in step
  /** Reads another site's calendar file: each event blocks the unit once; one that is gone from the file frees it again. */
  readCalendar(unit: string, site: string, text: string, by: string): BkRes & { added?: number; gone?: number; bad?: number; clash?: string[] } {
    const u = this.book.unit(unit);
    if (!this.desk(by)) return bpNo("not_allowed");
    if (!u || !site.trim() || !/BEGIN:VCALENDAR/.test(text) || !/END:VCALENDAR/.test(text)) return bpNo("file");
    const zone = this.book.place(u.place)!.zone, keys = new Set<string>(), clash: string[] = []; let added = 0, bad = 0;
    for (const ev of bpEvents(text, zone)) {
      if (!ev) { bad++; continue; }
      const key = `${site}|${unit}|${ev.uid}|${ev.from}|${ev.to}`; keys.add(key);
      if (this.book.busy.some((b) => b.outside === key)) continue;
      const r = this.book.block({ unit, from: ev.from, to: ev.to, why: site, outside: key, by }); if (r.ok) { added++; clash.push(...(r.clash ?? [])); } else bad++;
    }
    const was = this.book.busy.length; this.book.busy = this.book.busy.filter((b) => !b.outside?.startsWith(`${site}|${unit}|`) || keys.has(b.outside) || b.to <= this.book.now());
    return { ok: true, added, gone: was - this.book.busy.length, bad, clash };
  }
  /** What another site may read: only that the time is taken, never by whom or for what. */
  writeCalendar(unit: string, skip = ""): string {
    const t = (n: number): string => new Date(n * 1000).toISOString().replace(/[-:]|\.\d{3}/g, "");
    const rows = [...this.book.bookings.filter((b) => b.units.includes(unit) && !b.clash && ["confirmed", "checked_in", "asked"].includes(b.state)).map((b) => [b.id, b.from, b.to] as const),
      ...this.book.busy.filter((b) => b.unit === unit && !(skip && b.outside?.startsWith(`${skip}|`))).map((b, i) => [`busy${i}`, b.from, b.to] as const)].filter((x) => x[2] > this.book.now()).sort((a, b) => a[1] - b[1]);
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LynkOmni//LynkBooking//EN", ...rows.flatMap(([id, a, b]) => ["BEGIN:VEVENT", `UID:${id}-${unit}@lynkomni.com`, `DTSTAMP:${t(this.book.now())}`, `DTSTART:${t(a)}`, `DTEND:${t(b)}`, "SUMMARY:Busy", "END:VEVENT"]), "END:VCALENDAR", ""].join("\r\n");
  }
}

/** The events of a calendar file, or null for one that cannot be read. Cancelled and "free" events are left out. */
export function* bpEvents(text: string, zone: string): Generator<{ uid: string; from: number; to: number } | null> {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  let ev: Map<string, { p: string; v: string }> | null = null;
  const when = (x: { p: string; v: string } | undefined): number | null => {
    const m = x && /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(x.v);
    if (!m) return null;
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    if (bkDaySafe(date) !== date) return null;
    if (!m[4]) return bkAt(date, 0, zone);
    if (m[7]) return Date.parse(`${date}T${m[4]}:${m[5]}:${m[6]}Z`) / 1000;
    const tz = /TZID="?([^;:"]+)"?/.exec(x!.p)?.[1] ?? zone;
    try { return bkAt(date, Number(m[4]) * 60 + Number(m[5]), tz) + Number(m[6]); } catch { return null; }
  };
  for (const l of lines) {
    if (l === "BEGIN:VEVENT") { ev = new Map(); continue; }
    if (l === "END:VEVENT" && ev) {
      const a = when(ev.get("DTSTART")), dur = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(ev.get("DURATION")?.v ?? "-");
      const z = ev.has("DTEND") ? when(ev.get("DTEND")) : a !== null && dur ? a + ((Number(dur[1] ?? 0) * 7 + Number(dur[2] ?? 0)) * 24 + Number(dur[3] ?? 0)) * 3600 + Number(dur[4] ?? 0) * 60 + Number(dur[5] ?? 0) : null;
      if (ev.get("STATUS")?.v !== "CANCELLED" && ev.get("TRANSP")?.v !== "TRANSPARENT") yield a !== null && z !== null && z > a && ev.get("UID")?.v ? { uid: ev.get("UID")!.v, from: a, to: z } : null;
      ev = null; continue;
    }
    const m = ev && /^([A-Z-]+)((?:;[^:]*)?):(.*)$/.exec(l);
    if (m) ev!.set(m[1]!, { p: m[2]!, v: m[3]!.trim() });
  }
}
const bkDaySafe = (d: string): string => { const t = Date.parse(`${d}T00:00:00Z`); return Number.isNaN(t) ? "" : new Date(t).toISOString().slice(0, 10); };
