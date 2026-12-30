/** Finding and booking a tour, a table, a visit, a class, a place to hire or a ride ordered ahead (LynkBooking section 8; blueprint 64.12.12; catalog/offers.v1.json) on
 *  LynkBooking's one engine (ts/src/booklive.ts), which alone says what is free; the money of an order is ts/src/shoporder.ts. An option that only costs more shares the
 *  places of its offer; one that takes another length has its own time on the same people, tables or rooms, so nothing is promised twice. */
import { bkAt, bkDate, bkDay, bkMinute } from "./booklive.js";
import type { BkAsk, BkGroup, BkQuote, LiveBooking } from "./booklive.js";
import { OFFERS } from "./offers.generated.js";
import { LiveShopOrders } from "./shoporder.js";
import type { SoExtra, SoHow, SoLine, SoOrder, SoRes } from "./shoporder.js";

export type OfSvc = keyof typeof OFFERS.ways;
export type OfSort = (typeof OFFERS.sorts)[number];
export type OfPart = keyof typeof OFFERS.day_parts;
/** One way to take the offer: its own length, or only something more for each person. */
export interface OfOption { id: string; name: string; note: string; price: number; minutes: number; most?: number; /** A part of the hall: so many rows, from the front. */ rows?: number }
export interface OfExtra { kind: string; name: string; price: number; per: "guest" | "order"; most: number }
export interface OfSaid { t: number; score: number; good: string; bad: string; lang: string; reply: string; at?: string }
/** What a business writes about its offer. `who`: the people, tables or rooms by name; `area`: where a table stands. */
export interface OfNew {
  id: string; svc: OfSvc; name: string; by: string; handle: string; cat: string; pic: string; pics?: readonly string[]; area: string; at: readonly [number, number]; metres: number; about: string; facts: readonly string[]; langs: readonly string[]; options: readonly OfOption[]; extras: readonly OfExtra[]; inside: readonly string[]; outside: readonly string[]; bring: readonly string[]; /** Who is on stage. */ with?: readonly string[]; /** The address of a film or trailer. */ film?: string; meet: string; rules: readonly string[];
  score: { n: number; tenths: number; parts: Readonly<Record<string, number>> } | null; said: readonly OfSaid[]; asks: readonly { q: string; a: string }[]; /** What it asks before the visit; must: it needs an answer. */ form?: readonly { q: string; must: boolean }[]; /** Prices of a child, a student, a senior in hundredths of a percent. */ groups?: Partial<Record<BkGroup, number>>; from_age: number; there: boolean; later: boolean; /** Quiet hours at a lower price. */ quiet?: { from: number; to: number; /** What stays of the price. */ bp: number };
  /** Sessions: the minutes they start at, the weekdays (0 is Sunday) and the places. */ times?: readonly number[]; days?: readonly number[]; room?: number; /** Only on these days: a concert, a match. */ on?: readonly string[]; /** Seats in each row of a hall; the options are its parts, from the front. */ row?: number; /** People, tables or rooms, each with how many fit and its opening hours. */ units?: readonly { name: string; fits: number; area?: string; score?: number }[]; open?: readonly [number, number]; step?: number; free_h: "flexible" | "standard" | "fixed"; zone: string; currency: string;
}
export interface OfItem extends OfNew { /** A real business's offer: its times are the ones the cloud says, and none is made here. */ real?: boolean; place: string; service: Record<string, string>; unitIds: Record<string, string> }
export interface OfAsk { day: string; n: number; groups: Partial<Record<BkGroup, number>>; time: number; option: string; who: string; area: string; minutes: number; weeks: number; /** Where an ordered ride comes to. */ place?: string; /** The seats that were chosen in a hall. */ seats?: readonly string[] }
export interface OfFilter { cat: string; facts: readonly string[]; most: number; score: number; near: number; part: OfPart | ""; lang: string; free: boolean; there: boolean; where: string; text: string }
export interface OfTime { minute: number; left: number | null; price: number }
export interface OfRow { item: OfItem; low: number; times: OfTime[]; /** The first day it can be had, when any day was asked for. */ day: string }
export interface OfBook { item: string; ask: OfAsk; option: string }
const ofNo = (why: string): SoRes => ({ ok: false, why }), OF_DAY = 86_400;

export class LiveOffers {
  items: OfItem[] = []; books = new Map<string, OfBook>(); O: LiveShopOrders; private sess = new Map<string, string>();
  constructor(public B: LiveBooking, private by: string, p = "of") {
    this.O = new LiveShopOrders(() => B.now(), {
      book: (o, paid) => { const codes: { name: string; code: string }[] = []; for (const id of o.refs) { const b = B.get(id)!, s = B.service(b.service)!, was = s.cash; let r; if (paid && b.quote.total) r = B.paid(id, b.quote.total, `order-${o.id}-${id}`); else { s.cash = true; r = B.book(id); s.cash = was; } if (!r.ok) return "full"; codes.push({ name: o.refs.length > 1 ? bkDate(b.from, B.zone(s)) : "", code: r.code ?? "" }); } return codes; },
      let: (o) => { for (const id of o.refs) { const b = B.get(id); if (!b) continue; B.cancel(id, "customer", o.payer); if (b.owed_back) B.refunded(id, b.owed_back, `order-${o.id}-${id}`); } },
      fee: (o) => { let fee = 0, all = 0; for (const id of o.refs) { const b = B.get(id)!; fee += Math.min(B.feeNow(b), b.quote.total); all += b.quote.total; } const base = o.base.reduce((n, l) => n + l.amount, 0); return all ? Math.floor((base * fee) / all) : 0; },
    }, p);
  }
  item(id: string): OfItem | undefined { return this.items.find((x) => x.id === id); }
  way(x: OfItem): (typeof OFFERS.ways)[OfSvc] { return OFFERS.ways[x.svc]; }

  add(x: OfNew): OfItem {
    const B = this.B, by = this.by, w = OFFERS.ways[x.svc], place = B.addPlace(x.by, x.zone, by).id!, open = x.open ?? [0, 1440], hours = Array.from({ length: 7 }, (_, d) => (!x.days || x.days.includes(d) ? [[...open] as [number, number]] : [])), unitIds: Record<string, string> = {}, service: Record<string, string> = {}; for (const u of x.units ?? []) unitIds[u.name] = B.addUnit({ place, name: u.name, kind: x.svc === "table" ? "table" : x.svc === "appointment" ? "person" : x.svc === "ride" ? "vehicle" : "space", fits: u.fits, hours, by }).id!;
    const base = { place, name: x.name, currency: x.currency, rule: x.free_h, late_bp: 5_000, no_show_bp: 10_000, groups: x.groups ?? {}, long_hold_s: 7_200, cash: x.there, by, seasons: x.quiet ? [{ from: "2020-01-01", to: "2099-12-31", days: null, minutes: [x.quiet.from, x.quiet.to] as [number, number], bp: x.quiet.bp }] : [] }, put = (key: string, more: Partial<Parameters<LiveBooking["addService"]>[0]> & Pick<Parameters<LiveBooking["addService"]>[0], "way" | "kind" | "price">): void => { const s = B.addService({ ...base, ...more }); if (!s.ok) throw new Error(`${x.id}: ${s.why}`); service[key] = s.id!; };
    if (w === "session") put("", { way: x.row ? "seats" : x.svc === "class" ? "class" : "tickets", kind: x.svc === "class" || x.svc === "event" || x.svc === "cinema" ? x.svc : "tour", price: this.least(x), minutes: x.options[0]!.minutes });
    else for (const o of x.options) for (const area of ["", ...new Set((x.units ?? []).flatMap((u) => (u.area ? [u.area] : [])))]) put(`${o.id}|${area}`, { way: w === "table" ? "table" : w === "time" ? "time" : "thing", kind: w === "table" ? "table" : w === "time" ? "appointment" : "space", per: w === "table" ? "guest" : w === "hours" ? "hour" : "booking", price: o.price, minutes: o.minutes, step: x.step ?? 30, needs: [(x.units ?? []).filter((u) => (!area || u.area === area) && (w !== "table" || o.most === undefined || u.fits <= o.most)).map((u) => unitIds[u.name]!)] });
    const item: OfItem = { ...x, place, service, unitIds }; this.items.push(item); return item;
  }

  /** An offer of a real business, with the times the cloud knows. The same offer again takes the place of the one before. */
  put(x: OfItem, sessions: readonly { id: string; from: number }[]): void { const i = this.items.findIndex((y) => y.id === x.id); if (i < 0) this.items.push(x); else this.items[i] = x; for (const k of [...this.sess.keys()]) if (k.startsWith(`${x.id}|`)) this.sess.delete(k); for (const s of sessions) this.sess.set(`${x.id}|${bkDate(s.from, x.zone)}|${bkMinute(s.from, x.zone)}`, s.id); }

  // ---- what is free, and what it costs
  svcOf(x: OfItem, a: OfAsk): string { return this.way(x) === "session" ? x.service[""]! : x.service[`${this.option(x, a).id}|${a.area}`] ?? x.service[`${this.option(x, a).id}|`]!; }
  option(x: OfItem, a: Pick<OfAsk, "option">): OfOption { return x.options.find((o) => o.id === a.option) ?? x.options[0]!; }
  /** A session is opened when somebody looks at its day; it is the same one for everybody. */
  private session(x: OfItem, day: string, minute: number): string | null { const key = `${x.id}|${day}|${minute}`, had = this.sess.get(key); if (had || x.real) return had ?? null; if ((x.on && !x.on.includes(day)) || (x.days && !x.days.includes(new Date(`${day}T00:00:00Z`).getUTCDay()))) return null; const s = this.B.addSession({ service: x.service[""]!, from: bkAt(day, minute, x.zone), minutes: Math.max(...x.options.map((o) => o.minutes)), ...(x.row ? { seats: this.hall(x).map((q) => q.seat) } : { room: x.room ?? 10 }), by: this.by }); if (!s.ok) return null; this.sess.set(key, s.id!); return s.id!; }
  /** Seen by somebody who changes this booking: their own seats count as free. */
  own<T>(ref: string, f: () => T): T { this.but = ref; try { return f(); } finally { this.but = ""; } }
  /** What the engine charges for a place; a dearer part of a hall or a dearer option comes on top. */
  private least(x: OfNew): number { return x.row ? Math.min(...x.options.map((o) => o.price)) : x.options[0]!.price; }
  /** Every seat of a hall by its name, with the part it is in; the names are those of the picture (ts/src/placeplan.ts ppHall). */
  hall(x: OfItem): { seat: string; option: OfOption }[] { let r = 0; return x.row ? x.options.flatMap((o) => Array.from({ length: o.rows ?? 1 }, () => String.fromCharCode(65 + r++)).flatMap((l) => Array.from({ length: x.row! }, (_, i) => ({ seat: `${l}${i + 1}`, option: o })))) : []; }
  /** The booking that is being changed: its own seats count as free. */ private but = "";
  /** The chosen seats that are still free, filled up with places beside each other in the cheapest part, so that nothing dearer is chosen for anybody. */
  seats(x: OfItem, a: OfAsk): string[] {
    const s = x.row ? this.session(x, a.day, a.time) : null, n = this.people(a); if (!s) return []; const cost = new Map(this.hall(x).map((q) => [q.seat, q.option.price])), free = [...this.B.left(s, this.but).seats].sort((p, q) => cost.get(p)! - cost.get(q)!), set = new Set(free), own = (a.seats ?? []).filter((q) => set.has(q)).slice(0, n); if (own.length === n) return own;
    if (!own.length) for (const q of free) { const l = q[0]!, i = Number(q.slice(1)), run = Array.from({ length: n }, (_, k) => `${l}${i + k}`); if (run.every((y) => set.has(y))) return run; } return [...own, ...free.filter((q) => !own.includes(q))].slice(0, n);
  }
  private groups(x: OfItem, a: OfAsk): Partial<Record<BkGroup, number>> { return Object.fromEntries(Object.entries(a.groups).filter(([g, n]) => n && x.groups?.[g as BkGroup] !== undefined)) as Partial<Record<BkGroup, number>>; }
  people(a: Pick<OfAsk, "n" | "groups">): number { return a.n + Object.values(a.groups).reduce((n: number, k) => n + (k ?? 0), 0); }
  /** What the engine is asked, or null when there is no such time. */
  to(x: OfItem, a: OfAsk): BkAsk | null {
    const w = this.way(x), guests = this.people(a); if (a.time < 0) return null; if (w === "session") { const s = this.session(x, a.day, a.time); return s ? { session: s, guests, groups: this.groups(x, a), ...(x.row ? { seats: this.seats(x, a) } : x.real && this.B.session(s)?.seats ? { seats: this.B.left(s, this.but).seats.slice(0, guests) } : {}) } : null; }
    const prefer = a.who ? x.unitIds[a.who] : undefined; return { start: bkAt(a.day, a.time, x.zone), guests, ...(prefer ? { prefer } : {}), ...(w === "hours" ? { minutes: a.minutes } : {}) };
  }
  private more(x: OfItem, a: OfAsk): number { return this.way(x) === "session" ? this.option(x, a).price - x.options[0]!.price : 0; }
  private base(x: OfItem, a: OfAsk, q: BkQuote): SoLine[] {
    if (x.row) { const at = new Map(this.hall(x).map((y) => [y.seat, y.option])), by = new Map<string, number>(); for (const y of this.seats(x, a)) { const o = at.get(y)!; by.set(o.id, (by.get(o.id) ?? 0) + 1); } return [...q.lines.map((l): SoLine => ({ what: "base", tag: l.what === "guest" ? `g:${l.tag}` : l.tag, n: l.n, amount: l.amount })), ...[...by].flatMap(([id, n]): SoLine[] => { const more = x.options.find((o) => o.id === id)!.price - this.least(x); return more ? [{ what: "base", tag: `opt:${id}`, n, amount: more * n }] : []; })]; }
    const more = this.more(x, a), n = this.people(a); return [...q.lines.map((l): SoLine => ({ what: "base", tag: l.what === "guest" ? `g:${l.tag}` : l.tag, n: l.n, amount: l.amount })), ...(more ? [{ what: "base" as const, tag: `opt:${this.option(x, a).id}`, n, amount: more * n }] : [])];
  }
  /** The price of one time with this option, or why it cannot be had. */
  quote(x: OfItem, a: OfAsk): { base: SoLine[]; total: number; free_until: number | null } | string {
    if (!Number.isSafeInteger(a.n) || a.n < 1 || this.people(a) > (x.svc === "space" ? OFFERS.wishes.people_most : OFFERS.people_most)) return "people"; const o = this.option(x, a); if (o.most && this.way(x) !== "table" && this.people(a) > o.most) return "too_many"; const k = this.to(x, a), s = this.svcOf(x, a); if (!k) return "no_time"; if (x.row && k.seats!.length < k.guests) return "full"; const bad = this.B.can(s, k); if (bad) return bad; const q = this.B.quote(s, k); if (typeof q === "string") return q; const base = this.base(x, a, q); return { base, total: base.reduce((n, l) => n + l.amount, 0), free_until: q.free_until };
  }
  /** Every time of a day with its price and, for a session, the true number of places left. */
  times(x: OfItem, a: OfAsk): OfTime[] {
    const w = this.way(x), n = this.people(a), t = this.B.now(); if (w === "session") return (x.times ?? []).flatMap((m) => { const s = a.day && bkAt(a.day, m, x.zone) > t ? this.session(x, a.day, m) : null, q = s ? this.quote(x, { ...a, time: m }) : ""; return s ? [{ minute: m, left: this.B.left(s).room, price: typeof q === "string" ? 0 : q.total }] : []; });
    const s = this.svcOf(x, a), prefer = a.who ? x.unitIds[a.who] : undefined; return this.B.free(s, a.day, n, { ...(w === "hours" ? { minutes: a.minutes } : {}), ...(prefer ? { prefer } : {}) }).map((from) => { const m = bkMinute(from, x.zone), q = this.quote(x, { ...a, time: m }); return { minute: m, left: null, price: typeof q === "string" ? 0 : q.total }; });
  }
  /** While a page counts what each filter leaves, the times of an offer are worked out once. */
  kept: Map<string, OfTime[]> | null = null;
  private timed(x: OfItem, a: OfAsk): OfTime[] { if (!this.kept) return this.times(x, a); const k = `${x.id}|${JSON.stringify(a)}`, had = this.kept.get(k); if (had) return had; const l = this.times(x, a); this.kept.set(k, l); return l; }
  /** What can be had on this day. A person, an area and an option are chosen on the offer itself. */
  find(svc: OfSvc, a: OfAsk, f: Partial<OfFilter> = {}, sort: OfSort = "best"): OfRow[] {
    const words = (f.text ?? "").trim().toLowerCase(), rows = this.items.filter((x) => x.svc === svc && (!f.cat || x.cat === f.cat) && (f.facts ?? []).every((k) => x.facts.includes(k)) && (!f.score || (x.score?.tenths ?? 0) >= f.score) && (!f.near || x.metres <= f.near) && (!f.lang || x.langs.includes(f.lang)) && (!f.there || x.there) && (!f.free || x.free_h === "flexible") && (!f.where || x.area === f.where) && (!words || `${x.name} ${x.by} ${x.about} ${x.area}`.toLowerCase().includes(words))).flatMap((item): OfRow[] => {
      const day = item.on ? (a.day ? a.day : item.on.find((d) => d >= bkDate(this.B.now(), item.zone)) ?? "") : a.day || bkDate(this.B.now(), item.zone); if (!day) return []; const span = f.part ? OFFERS.day_parts[f.part] : [0, 1440], b = { ...a, day, seats: [], option: "", who: "", area: "", minutes: this.way(item) === "hours" ? a.minutes || item.options[0]!.minutes : 0 }, n = this.people(a), times = this.timed(item, b).filter((t) => t.minute >= span[0]! && t.minute < span[1]! && (t.left === null || t.left >= n)); if (!times.length) return []; const low = Math.min(...times.map((t) => t.price)); return f.most && low > f.most * n ? [] : [{ item, low, times, day }];
    });
    const min = Math.max(1, Math.min(...rows.map((r) => r.low), Number.MAX_SAFE_INTEGER)), by: Record<OfSort, (r: OfRow) => number> = { best: (r) => Math.min(4, r.low / min) / 2 - (r.item.score?.tenths ?? 60) / 30 + r.item.metres / 20_000, price: (r) => r.low, score: (r) => -(r.item.score?.tenths ?? 0), near: (r) => r.item.metres, short: (r) => r.item.options[0]!.minutes }; return rows.sort((x, y) => by[sort](x) - by[sort](y) || x.low - y.low || (x.item.id < y.item.id ? -1 : 1));
  }
  extra(x: OfItem, kind: string, n: number, people: number): number | null { const e = x.extras.find((y) => y.kind === kind); return !e || !Number.isSafeInteger(n) || n < 1 || n > (e.per === "guest" ? people : e.most) ? null : e.price * n; }
  list(x: OfItem, l: readonly { kind: string; n: number }[], people: number): SoExtra[] | null { const out = l.map((e) => ({ kind: e.kind, n: Math.min(e.n, x.extras.find((y) => y.kind === e.kind)?.per === "guest" ? people : e.n), amount: 0 })).map((e) => ({ ...e, amount: this.extra(x, e.kind, e.n, people) ?? -1 })); return out.some((e) => e.amount < 0) ? null : out; }
  /** The whole price of an order before anybody is asked to pay: every week of it, what is added, a cover and a code. */
  price(x: OfItem, a: OfAsk, m: { extras: readonly { kind: string; n: number }[]; cover?: SoOrder["cover"]; off?: SoOrder["off"] }): { base: SoLine[]; extras: SoExtra[]; lines: SoLine[]; total: number; free_until: number | null } | string {
    const all: SoLine[] = []; let first: number | null = null; for (let i = 0; i < Math.max(1, a.weeks); i++) { const q = this.quote(x, { ...a, day: bkDay(a.day, i * 7) }); if (typeof q === "string") return i ? "week" : q; if (!i) first = q.free_until; for (const l of q.base) { const had = all.find((y) => y.tag === l.tag); if (had) { had.n += l.n; had.amount += l.amount; } else all.push({ ...l }); } } const extras = this.list(x, m.extras, this.people(a)); if (!extras) return "extras"; const o = { base: all, extras, cover: m.cover ?? null, off: m.off ?? null }; return { base: all, extras, lines: this.O.lines(o), total: this.O.total(o), free_until: first };
  }
  due(x: OfItem, free_until: number | null): number | null { const t = free_until === null ? 0 : free_until - OF_DAY; return x.later && t > this.B.now() ? t : null; }

  // ---- an order
  start(x: OfItem, a: OfAsk, payer: string, m: { how: SoHow; extras?: readonly { kind: string; n: number }[]; cover?: SoOrder["cover"]; off?: SoOrder["off"] }): SoRes {
    const p = this.price(x, a, { extras: m.extras ?? [], cover: m.cover ?? null, off: m.off ?? null }); if (typeof p === "string") return ofNo(p); if (m.how === "there" && !x.there) return ofNo("pay_first"); const due = m.how === "later" ? this.due(x, p.free_until) : null; if (m.how === "later" && !due) return ofNo("too_near"); const refs: string[] = [], s = this.svcOf(x, a);
    for (let i = 0; i < Math.max(1, a.weeks); i++) { const b = this.B.hold(s, this.to(x, { ...a, day: bkDay(a.day, i * 7) })!, { customer: payer, source: "lynkbooking" }); if (!b.ok) { for (const r of refs) this.B.cancel(r, "customer", payer); return ofNo(b.why === "own_time" ? "own_time" : "full"); } refs.push(b.id!); }
    const l = refs.map((r) => this.B.get(r)!), o = this.O.start({ svc: x.svc, shop: x.handle, refs, payer, at: l[0]!.from, until: Math.min(...l.map((b) => b.until!)), base: p.base, extras: p.extras, cover: m.cover ?? null, off: m.off ?? null, how: m.how, due }); if (!o.ok) { for (const r of refs) this.B.cancel(r, "customer", payer); return o; } this.books.set(o.id!, { item: x.id, ask: { ...a, groups: { ...a.groups }, ...(x.row ? { seats: l[0]!.seats } : {}) }, option: this.option(x, a).id }); return o;
  }
  private free(o: SoOrder): boolean { return o.refs.every((r) => this.B.feeNow(this.B.get(r)!) === 0); }
  /** Another day, time, option or number of people, with the new price first. Several weeks are moved by the same step. */
  other(id: string, c: Partial<OfAsk>, /** The same again, at today's price. */ again = false): SoRes {
    const o = this.O.get(id), b = this.books.get(id), x = b && this.item(b.item); if (!o || !b || !x || o.state !== "booked") return ofNo("not_now"); const a: OfAsk = { ...b.ask, option: b.option, ...c }; if (x.row && !c.seats && (a.day !== b.ask.day || a.time !== b.ask.time)) a.seats = []; const same = JSON.stringify([b.ask.seats, b.ask.day, b.ask.time, this.people(b.ask), b.ask.groups, b.option, b.ask.who, b.ask.area, b.ask.minutes]) === JSON.stringify([a.seats, a.day, a.time, this.people(a), a.groups, a.option, a.who, a.area, a.minutes]); if (same && !again) return ofNo("same"); if (this.way(x) !== "session" && (a.option !== b.option || a.area !== b.ask.area)) return ofNo("other_length");
    const base: SoLine[] = [], asks: BkAsk[] = []; for (const [i, r] of o.refs.entries()) { const day = bkDay(a.day, i * 7); this.but = r; const k = this.to(x, { ...a, day }), lines = (q: BkQuote): SoLine[] => { this.but = r; const l = this.base(x, { ...a, day }, q); this.but = ""; return l; }; this.but = ""; if (!k) return ofNo("no_time"); if (x.row && k.seats!.length < k.guests) return ofNo("full"); if (x.row) a.seats = k.seats!; const q = this.B.canMove(r, k); if (typeof q === "string") return ofNo(q === "not_free" || q === "no_room" ? "full" : q); asks.push(k); for (const l of lines(q)) { const had = base.find((y) => y.tag === l.tag); if (had) { had.n += l.n; had.amount += l.amount; } else base.push({ ...l }); } }
    const n = this.people(a), extras = this.list(x, o.extras.map((e) => ({ kind: e.kind, n: x.extras.find((y) => y.kind === e.kind)?.per === "guest" ? Math.min(n, e.n) : e.n })), n); if (!extras) return ofNo("extras");
    return this.O.look(id, { tag: "time", base, extras, at: bkAt(a.day, a.time, x.zone), free: this.free(o), apply: () => { for (const [i, r] of o.refs.entries()) { const m = this.B.change(r, asks[i]!, this.by); if (!m.ok) return m.why!; if (o.codes[i] && m.code) o.codes[i]!.code = m.code; if (o.refs.length > 1 && o.codes[i]) o.codes[i]!.name = bkDay(a.day, i * 7); } b.ask = a; b.option = a.option; return null; } });
  }
  add2(id: string, l: readonly { kind: string; n: number }[]): SoRes { const o = this.O.get(id), b = this.books.get(id), x = b && this.item(b.item); if (!o || !b || !x || o.state !== "booked") return ofNo("not_now"); const all = [...o.extras.filter((h) => !l.some((e) => e.kind === h.kind && e.n > h.n)).map((e) => ({ kind: e.kind, n: e.n })), ...l.filter((e) => e.n > (o.extras.find((h) => h.kind === e.kind)?.n ?? 0))], extras = this.list(x, all, this.people(b.ask)); if (!extras) return ofNo("extras"); if (JSON.stringify(extras) === JSON.stringify(o.extras)) return ofNo("same"); return this.O.look(id, { tag: "extras", extras, free: true, apply: () => null }); }
  /** Told when somebody gives a place back. */
  wait(x: OfItem, a: OfAsk, who: string): SoRes { const k = this.to(x, a); if (!k) return ofNo("no_time"); const r = this.B.wait(this.svcOf(x, a), k, who); return r.ok ? { ok: true, id: r.id! } : ofNo(r.why!); }
}
