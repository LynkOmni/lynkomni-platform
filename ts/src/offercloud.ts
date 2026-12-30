/** The full pages of tours, tables, visits, classes, halls and rides against the cloud (LynkBooking section 8; blueprint 64.12.12): the page's side of services/booking_orders.py. The page
 *  finds and prices with the copy it keeps (ts/src/offershop.ts); holding, paying, changing and cancelling are only ever the cloud's own answer, a price is always seen before
 *  the yes, and nothing is booked or kept for later on the device. What needs a partner that is not signed (a cover, a loan) is not offered by the cloud. */
import { bpNames } from "./bookphoto.js";
import { FanCloud } from "./fancloud.js";
import { FollowCloud } from "./followcloud.js";
import { bkAt, bkDate, bkDay, bkMinute } from "./booklive.js";
import type { Bk, BkAsk } from "./booklive.js";
import type { BdAnswer, BdOrder, BdWish, BookCloud } from "./bookcloud.js";
import { OFFERS } from "./offers.generated.js";
import type { LiveOffers, OfAsk, OfItem, OfSvc } from "./offershop.js";
import { MoneyCloud, mnBack, mnLine, mnOwed, mnPaid } from "./moneycloud.js";
import type { SoLine, SoOrder } from "./shoporder.js";

export interface OcPay { order: string; amount: number; /** The code of LynkCart's page. */ code: string; until: number }
export interface OcQuestion { id: string; q: string; a: string | null; mine?: boolean }
const OC_PIC: Record<OfSvc, string> = { tour: "walk", class: "yoga", table: "table", appointment: "hair", space: "meeting", ride: "car", event: "stage", cinema: "screen" };
/** What every full page asks of the cloud about an order (services/booking_orders.py): paying it alone or in parts, booking it, what cancelling costs, cancelling, and a message. */
export abstract class OrderCloud {
  /** What waits for its payment, by order. */ readonly waits = new Map<string, OcPay>(); protected looks = new Map<string, { op: string; a: Record<string, unknown>; seen?: number }>(); saved = new Set<string>();
  constructor(protected C: BookCloud) {}
  abstract mirror(): void;
  /** The cover, a lender and gifts beside the price. */
  readonly money: MoneyCloud = new MoneyCloud({ tell: (id, op, a) => this.asks0(id, op, a, false), go: (id, op, a) => this.asks0(id, op, a, true), card: (id) => this.at(id)?.x, stale: (id) => this.waits.delete(id) });
  private async asks0(id: string, op: string, a: Record<string, unknown>, go: boolean): Promise<BdAnswer | null> { const m = this.at(id)?.m ?? id, r = go ? await this.C.go(m, op, a) : await this.C.tell(m, op, a); this.mirror(); return r; }
  protected at(id: string): { m: string; x: BdOrder } | null { for (const [m, l] of this.C.orders) { const x = l.find((y) => y.id === id); if (x) return { m, x }; } return null; }
  protected link(id: string, r: BdAnswer | null): OcPay | null { if (!r?.["pay"]) return null; const w = { order: id, amount: r["amount"] as number, code: r["pay"] as string, until: r["until"] as number }; this.waits.set(id, w); this.mirror(); return w; }
  /** What is open, alone or in parts, on LynkCart's own page. */
  async pay(id: string, people = 1): Promise<OcPay | null> { const o = this.at(id); return o ? this.link(id, await this.C.go(o.m, "order_pay", { order: id, n: people })) : null; }
  /** Paid there, or later: booked at once. */
  async book(id: string, keep: (booking: string, code: string) => void, later = false): Promise<boolean> { const o = this.at(id), r = o ? await this.C.go(o.m, "order_book", { order: id, ...(later ? { later } : {}) }) : null; for (const b of (r?.["bookings"] as { id: string; code: string | null }[] | undefined) ?? []) if (b.code) keep(b.id, b.code); this.mirror(); return !!r; }
  /** What comes back was seen first; another amount changes nothing and is said. */
  async cancel(id: string, back: number): Promise<boolean> { const o = this.at(id); return !!o && !!(await this.C.go(o.m, "order_cancel", { order: id, back }).then((r) => { this.mirror(); return r; })); }
  async cost(id: string): Promise<{ fee: number; back: number; helps?: number } | null> { const o = this.at(id), r = o ? await this.C.tell(o.m, "cost", { order: id }) : null; return r ? { fee: r["fee"] as number, back: r["back"] as number, ...(r["helps"] ? { helps: r["helps"] as number } : {}) } : null; }
  say(booking: string, words: string, key: string, lang: string): Promise<boolean> { return this.C.say(booking, words, key, lang); }
  /** Prices the person follows. */
  follows(kind: string): FollowCloud { return new FollowCloud((op, a) => this.C.tell("", op, a), kind); }
  /** Those on stage whom the person follows. */
  private fan: FanCloud | null = null; fans(): FanCloud { return (this.fan ??= new FanCloud((op, a) => this.C.tell("", op, a), () => this.C.draw())); }
  reportWords(at: string): Promise<boolean> { const i = at.lastIndexOf("~"); return this.C.saidBad(at.slice(0, i), at.slice(i + 1)); }
  async reportPhoto(id: string, reason: string): Promise<boolean> { const r = await this.C.tell("", "photo_report", { id, reason }); this.C.draw(); return !!r; }
  async kept(): Promise<void> { const r = await this.C.tell("", "saved", {}); if (r) this.saved = new Set((r["saved"] as { id: string }[]).map((x) => x.id)); }
  protected async keep(kind: string, id: string, on: boolean): Promise<void> { const r = await this.C.tell("", "save", { kind, id, on }); if (r) { if (on) this.saved.add(id); else this.saved.delete(id); } }
}
export class OfferCloud extends OrderCloud {
  private asks = new Map<string, OcQuestion[]>(); private keys = new Map<string, string>();
  /** `pic`: the drawn picture of an offer until the business has its own photo. */
  constructor(C: BookCloud, private L: LiveOffers, private h: { me: string; code: (booking: string) => string | undefined; key: () => string; metres: (at: readonly [number, number] | undefined) => number; pic?: (svc: OfSvc, cat: string) => string }) { super(C); }

  /** A service of the page as its business and the name it has there. */
  name(service: string): [string, string] { return [this.C.business(service), this.C.own_id(service)]; }

  // ---- what businesses offer
  /** Reads what the cloud's copy holds: every offer with its page, and the person's own orders. */
  fill(rows: readonly { id: string; svc: string; service: string; name: string; handle: string; at?: readonly [number, number] | { lat: number; lon: number }; stars: { n: number; tenths: number | null } }[]): void {
    const B = this.L.B; for (const r of rows) {
      const g = this.C.pages.get(r.service), s = B.service(r.service), svc = r.svc as OfSvc; if (!s || !(svc in OFFERS.ways)) continue; const p = B.place(s.place)!, w = OFFERS.ways[svc], page = g?.page ?? { svc }, cat = page.cat ?? (OFFERS.cats[svc] as readonly string[])[0]!, at = Array.isArray(r.at) ? (r.at as [number, number]) : undefined;
      const units = B.units.filter((u) => s.needs.some((n) => n.includes(u.id))), sess = B.sessions.filter((x) => x.service === s.id && !x.stopped && x.from > B.now()), open = units.flatMap((u) => (u.hours ?? []).flat());
      const own = bpNames(this.C.photos.get(`${this.C.business(r.service)}|service:${this.C.own_id(r.service)}`)); const item: OfItem = { real: true, id: r.id, svc, name: s.name, by: g?.by ?? r.name, handle: r.handle, cat, pic: own[0] ?? this.h.pic?.(svc, cat) ?? OC_PIC[svc], ...(own.length ? { pics: own } : {}), area: page.area ?? p.name, at: at ?? [0, 0], metres: this.h.metres(at), about: page.about ?? "", facts: page.facts ?? [], langs: page.langs ?? [], options: [{ id: "o", name: s.name, note: "", price: s.price, minutes: s.minutes }], extras: (s.adds ?? []).map((x) => ({ kind: x.kind, name: x.name, price: x.price, per: x.per === "guest" ? "guest" as const : "order" as const, most: x.most })), inside: page.inside ?? [], outside: page.outside ?? [], bring: page.bring ?? [], ...(page.with ? { with: page.with } : {}), ...(page.film ? { film: page.film } : {}), meet: page.meet ?? "", rules: page.rules ?? [],
        score: r.stars.n && r.stars.tenths !== null ? { n: r.stars.n, tenths: r.stars.tenths * 2, parts: {} } : null, said: this.C.said(s.id).map((x) => ({ t: x.t, score: x.stars * 2, good: x.words, bad: "", lang: "", at: `${s.id}~${x.key}`, reply: x.reply ?? "" })), asks: (this.asks.get(s.id) ?? []).filter((x) => x.a).map((x) => ({ q: x.q, a: x.a! })), groups: s.groups, from_age: page.from_age ?? 0, there: s.cash, later: page.later === true && s.rule === "flexible", ...(w === "session" ? { on: [...new Set(sess.map((x) => bkDate(x.from, p.zone)))].sort(), times: [...new Set(sess.map((x) => bkMinute(x.from, p.zone)))].sort((a, b) => a - b) } : { units: units.map((u) => ({ name: u.name, fits: u.fits })), ...(open.length ? { open: [Math.min(...open.map((x) => x[0])), Math.max(...open.map((x) => x[1]))] as [number, number] } : {}), step: s.step }), free_h: s.rule === "fixed" || s.rule === "standard" ? s.rule : "flexible", zone: p.zone, currency: s.currency, place: s.place, service: w === "session" ? { "": s.id } : { "o|": s.id }, unitIds: Object.fromEntries(units.map((u) => [u.name, u.id])) };
      this.L.put(item, sess);
    }
    this.mirror();
  }
  /** Every order as the cloud has it now. What a change would cost stays until it is done or put aside. */
  mirror(): void {
    const O = this.L.O, had = new Map(O.orders.map((o) => [o.id, o])), B = this.L.B; O.orders = [...this.C.orders].flatMap(([m, l]) => l.map((x) => ({ m, x }))).flatMap(({ m, x }): SoOrder[] => {
      const bs = x.refs.map((r) => B.get(r)).filter((b): b is Bk => !!b), old = had.get(x.id); if (bs.length !== x.refs.length) { this.waits.delete(x.id); return old ? [{ ...old, state: "ended", next: null }] : []; } const item = this.L.items.find((i) => Object.values(i.service).includes(bs[0]!.service)); return item ? [this.order(m, x, bs, item, old)] : [];
    });
  }
  private order(m: string, x: BdOrder, bs: Bk[], item: OfItem, old: SoOrder | undefined): SoOrder {
    const b = bs[0]!, base: SoLine[] = [], extras: SoOrder["extras"] = []; let off: SoOrder["off"] = null; for (const k of bs) for (const l of k.quote.lines) if (l.what === "add") { const e = extras.find((y) => y.kind === l.tag); if (e) { e.n += l.n; e.amount += l.amount; } else extras.push({ kind: l.tag, n: l.n, amount: l.amount }); } else if (l.what === "code") off = { ref: l.tag, amount: ((off as SoOrder["off"])?.amount ?? 0) - l.amount }; else { const tag = l.what === "guest" ? `g:${l.tag}` : l.tag, e = base.find((y) => y.tag === tag); if (e) { e.n += l.n; e.amount += l.amount; } else base.push({ what: l.what === "tax" ? "tax" : "base", tag, n: l.n, amount: l.amount }); }
    const is = (...l: string[]): boolean => bs.every((k) => l.includes(k.state)), state: SoOrder["state"] = is("held") ? "held" : is("confirmed", "checked_in", "asked", "no_show") ? "booked" : is("released") ? "ended" : "cancelled", start = Math.min(...bs.map((k) => k.from)), sum = (f: (k: Bk) => number): number => bs.reduce((n, k) => n + f(k), 0), a = b.ask, day = bkDate(start, item.zone);
    const guests = Object.values(a.groups ?? {}).reduce((n, k) => n + (k ?? 0), 0); this.L.books.set(x.id, { item: item.id, option: "o", ask: { day, n: b.guests - guests, groups: { ...(a.groups ?? {}) }, time: bkMinute(start, item.zone), option: "o", who: item.units?.find((u) => item.unitIds[u.name] === a.prefer)?.name ?? "", area: "", minutes: a.minutes ?? Math.round((b.to - b.from) / 60), weeks: bs.length } });
    return { id: x.id, svc: item.svc, shop: item.handle, refs: x.refs, payer: this.h.me, at: start, made: b.made, until: Math.min(...bs.map((k) => k.until ?? Number.MAX_SAFE_INTEGER)), base, extras, cover: mnLine(x), off, how: bs.some((k) => k.later) ? "later" : bs.some((k) => k.cash) ? "there" : "now", due: bs.reduce<number | null>((n, k) => (typeof k.later === "number" ? Math.min(n ?? k.later, k.later) : n), null), state, codes: bs.flatMap((k) => { const c = this.h.code(k.id); return c && (k.state === "confirmed" || k.state === "checked_in") ? [{ name: bs.length > 1 ? bkDate(k.from, item.zone) : "", code: c }] : []; }), paid: bs.flatMap((k) => k.paid.map((p) => ({ amount: p.amount, ref: p.ref, how: p.ref.startsWith("gift:") ? "gift" as const : "card" as const, t: p.t }))).concat(mnPaid(x) ? [{ amount: mnPaid(x), ref: "cover", how: "card", t: b.made }] : []), fee: sum((k) => k.fee), owed: sum((k) => k.owed_back) + mnOwed(x), back: bs.flatMap((k) => k.back.map((p) => ({ ...p }))).concat(mnBack(x) ? [{ amount: mnBack(x), ref: "cover", t: b.made }] : []), parts: x.parts.map((p) => ({ who: p.who, amount: p.amount, ref: p.paid ? "paid" : "" })), lender: x.loan?.state === "asked" ? x.loan.name : "", next: state === "booked" ? old?.next ?? null : null, asked: old?.asked ?? "", log: [{ t: b.made, what: "made" }] };
  }

  // ---- an order
  private done(r: BdAnswer | null): BdAnswer | null { this.mirror(); return r; }
  /** Held together or not at all. The same try sent again after a bad connection is one order. */
  async start(x: OfItem, a: OfAsk, extras: readonly { kind: string; n: number }[], code = ""): Promise<string | null> {
    const s = this.L.svcOf(x, a), m = this.C.business(s), list: { service: string; ask: Partial<BkAsk> }[] = []; for (let i = 0; i < Math.max(1, a.weeks); i++) { const k = this.L.to(x, { ...a, day: bkDay(a.day, i * 7) }); if (!k) return null; list.push({ service: this.C.own_id(s), ask: { ...this.C.asked(s, k), ...(code ? { code } : {}), ...(extras.length && !i ? { adds: extras.map((e) => ({ kind: e.kind, n: e.n })) } : {}) } }); }
    const t = JSON.stringify([m, list]), key = this.keys.get(t) ?? this.h.key(); this.keys.set(t, key); const r = this.done(await this.C.go(m, "order", { list, key, source: "lynkbooking" })); if (!r) return null; this.keys.delete(t); return r["order"] as string;
  }
  /** What a code takes off, as the business's own cloud says; null: it is not one. */
  async code(x: OfItem, a: OfAsk, code: string): Promise<number | null> { const s = this.L.svcOf(x, a), k = this.L.to(x, a); if (!k) return null; const r = await this.C.tell(this.C.business(s), "price", { service: this.C.own_id(s), ask: { ...this.C.asked(s, k), code } }); const q = r?.["quote"] as Bk["quote"] | undefined; return q ? -q.lines.filter((l) => l.what === "code").reduce((n, l) => n + l.amount, 0) : null; }
  /** Another time or number, or something more: the cloud says what it costs, and nothing changes yet. */
  async look(id: string, w: { time: OfAsk } | { adds: readonly { kind: string; n: number }[] }): Promise<boolean> {
    const o = this.at(id), b = this.L.books.get(id), x = b && this.L.item(b.item), was = this.L.O.get(id); if (!o || !b || !x || !was) return false; let op = "add", a: Record<string, unknown> = { order: id }, say: string = "extras", at = was.at;
    if ("adds" in w) a["adds"] = w.adds.map((e) => ({ kind: e.kind, n: e.n })); else { const s = this.L.svcOf(x, w.time), l = o.x.refs.map((r, i) => this.L.own(r, () => this.L.to(x, { ...w.time, day: bkDay(w.time.day, i * 7) }))); if (l.some((k) => !k)) return false; op = "seen_change"; say = "time"; a = { order: id, asks: l.map((k) => this.C.asked(s, k!)) }; at = l[0]!.start ?? this.L.B.session(l[0]!.session!)!.from; }
    const r = await this.C.tell(o.m, op, a); if (!r) return false; const extras = "adds" in w ? w.adds.map((e) => ({ kind: e.kind, n: e.n, amount: 0 })) : was.extras; this.looks.set(id, { op, a }); was.asked = ""; was.next = { tag: say, base: was.base, extras, at, was: r["was"] as number, now: r["now"] as number, ask: r["ask"] as number, free: true, paying: false, apply: () => null }; return true;
  }
  /** Yes to exactly the price that was seen: done at once, or when it is paid. */
  async yes(id: string, now: number): Promise<OcPay | "done" | null> { const o = this.at(id), l = this.looks.get(id), w = this.L.O.get(id); if (!o || !l || !w?.next) return null; const r = await this.C.go(o.m, l.op, { ...l.a, now }); if (!r) { w.next = null; this.mirror(); return null; } const p = this.link(id, r); if (p) { const n = this.L.O.get(id)!.next; if (n) n.paying = true; return p; } this.looks.delete(id); w.next = null; this.mirror(); return "done"; }
  async wait(service: string, a: BkAsk): Promise<boolean> { return this.C.wait(service, a); }
  drop(id: string): void { const o = this.L.O.get(id); if (o) o.next = null; this.looks.delete(id); this.waits.delete(id); }
  async thanks(id: string, amount: number): Promise<OcPay | null> { const o = this.at(id); return o ? this.link(id, await this.C.go(o.m, "tip", { booking: o.x.refs[0]!, amount })) : null; }
  /** After the partner's page: the cloud says what is booked, and each ticket gets its code for this phone. */
  async paid(id: string): Promise<SoOrder | undefined> {
    const o = this.at(id); if (!o) return undefined; await this.C.open(o.m); const n = this.L.O.get(id)?.next; if (n?.paying) this.drop(id); this.mirror(); const w = this.L.O.get(id); if (w?.state === "booked") { this.waits.delete(id); for (const r of o.x.refs) if (!this.h.code(r) && this.L.B.get(r)?.state === "confirmed") await this.C.go(o.m, "ticket", { booking: r }); this.mirror(); } return this.L.O.get(id);
  }

  // ---- questions before booking, and what was saved
  offers(): readonly OfItem[] { return this.L.items; }
  questions(service: string): OcQuestion[] { return this.asks.get(service) ?? []; }
  async read(x: OfItem): Promise<void> { const s = Object.values(x.service)[0]!, r = await this.C.tell(this.C.business(s), "answers_first", { service: this.C.own_id(s) }); if (r) { this.asks.set(s, r["asks"] as OcQuestion[]); x.asks = this.questions(s).filter((q) => q.a).map((q) => ({ q: q.q, a: q.a! })); } }
  async ask(x: OfItem, words: string, lang: string): Promise<boolean> { const s = Object.values(x.service)[0]!, r = await this.C.tell(this.C.business(s), "ask_first", { service: this.C.own_id(s), words, key: this.h.key(), lang }); if (r) await this.read(x); return !!r; }
  /** What the business asks before the visit, and which of it has an answer. */
  form(booking: string): { list: readonly { q: string; must: boolean }[]; got: ReadonlySet<number> } { const b = this.L.B.get(booking); return { list: (b && this.C.plus.forms.get(b.service)) ?? [], got: this.C.answered.get(booking) ?? new Set() }; }
  async answer(booking: string, list: readonly (readonly [number, string])[]): Promise<boolean> { const r = await this.C.extra("answers", booking, { list }); this.mirror(); return !!r; }
  // ---- a price of its own, and a look at the place first (services/booking_wishes.py)
  /** Asked of each place by itself: none hears of the others. The names of those that cannot do it at that time come back. */
  async wish(l: readonly OfItem[], w: { kind: BdWish["kind"]; day: string; time: number; minutes: number; guests: number; words: string }, lang: string): Promise<{ sent: number; not: string[] }> {
    const not: string[] = []; for (const x of l) { const s = Object.values(x.service)[0]!, a = { service: this.C.own_id(s), kind: w.kind, start: bkAt(w.day, w.time, x.zone), minutes: w.minutes, guests: w.guests, words: w.words, lang }, t = JSON.stringify([s, a]), key = this.keys.get(t) ?? this.h.key(); this.keys.set(t, key); const r = await this.C.go(this.C.business(s), "wish", { ...a, key }); if (r) this.keys.delete(t); else not.push(x.name); } this.mirror(); return { sent: l.length - not.length, not };
  }
  wishes(): { x: OfItem; w: BdWish; m: string }[] { const rank = (w: BdWish): number => ["offered", "asked", "booked", "no", "ended", "cancelled"].indexOf(w.state); return [...this.C.wishes].flatMap(([m, l]) => l.flatMap((w) => { const x = this.L.items.find((i) => Object.values(i.service).includes(`${m}.${w.service}`)); return x ? [{ x, w, m }] : []; })).sort((a, b) => rank(a.w) - rank(b.w) || a.w.total - b.w.total || b.w.t - a.w.t); }
  async wishOff(id: string): Promise<boolean> { const g = this.wishes().find((y) => y.w.id === id), r = g ? await this.C.go(g.m, "wish_off", { wish: id }) : null; this.mirror(); return !!r; }
  save(x: OfItem, on: boolean): Promise<void> { return this.keep(x.svc, x.id, on); }
}
