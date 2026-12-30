/** The full page of places to sleep against the cloud (LynkBooking section 8; blueprint 64.12.12): the page's side of services/booking_houses.py and services/booking_orders.py. The page finds
 *  and prices with the copy it keeps (ts/src/stayshop.ts); holding, paying, other nights, another room, one more, leaving early and cancelling are only ever the cloud's own answer. A wish goes
 *  to the house as a message of the booking and is never shown as promised. What needs a partner that is not signed, or that the cloud does not do yet, is not shown here. */
import { bpNames, bpOr } from "./bookphoto.js";
import { bkDate, bkDay } from "./booklive.js";
import type { Bk, BkAsk } from "./booklive.js";
import type { BdOrder, BookCloud } from "./bookcloud.js";
import type { FcOffer } from "./followcloud.js";
import { mnBack, mnLine, mnOwed, mnPaid } from "./moneycloud.js";
import { OrderCloud } from "./offercloud.js";
import type { OcPay, OcQuestion } from "./offercloud.js";
import type { LiveStayMore, SmDay, SmGroup, SmGroupKind, SmWrong } from "./staymore.js";
import { STAYS } from "./stays.generated.js";
import type { LiveStays, StAs, StAsk, StExtraKind, StGroup, StHouse, StNext, StOrder, StPart, StPick, StRate, StWant } from "./stayshop.js";

const YC_CANCEL = { flexible: "free", standard: "part", fixed: "none" } as const, YC_PER = { order: "stay", night: "item_night", guest: "stay" } as const;
export interface YcRow { id: string; svc: string; service: string; name: string; handle: string; at?: unknown; stars: { n: number; tenths: number | null } }
export class StayCloud extends OrderCloud {
  private asks = new Map<string, OcQuestion[]>(); private keys = new Map<string, string>(); /** What cancelling costs, as the cloud said it: by order and room. */ readonly costs = new Map<string, { fee: number; back: number }>(); /** What leaving on a day costs. */ readonly early = new Map<string, { slept: number; keeps: number; back: number }>();
  constructor(C: BookCloud, private E: LiveStays, private h: { me: string; code: (booking: string) => string | undefined; key: () => string; metres: (at: readonly [number, number] | undefined) => number; pics?: (h: StHouse) => readonly string[] }) { super(C); }

  /** Somebody says that words are not right: a person at LynkOmni looks. */
  reportWords(at: string): Promise<boolean> { const i = at.lastIndexOf("~"); return this.C.saidBad(at.slice(0, i), at.slice(i + 1)); }
  // ---- the houses on LynkBooking
  fill(rows: readonly YcRow[]): void {
    const B = this.E.B, on = new Set<string>(); for (const r of rows) {
      const at = B.service(r.service), H = at && this.C.houses.get(at.place); if (!at || !H || on.has(at.place)) continue; const place = B.place(at.place)!, m = r.service.slice(0, r.service.indexOf(".") + 1), list = H.rates.flatMap((x, i) => { const s = B.service(m + x.service); return s ? [{ x, s, i }] : []; }); if (list.length !== H.rates.length) continue; on.add(at.place);
      const s0 = list[0]!.s, spot = Array.isArray(r.at) ? (r.at as [number, number]) : undefined, stars = list.map(({ s }) => this.C.said(s.id).map((x) => ({ ...x, at: `${s.id}~${x.key}` }))).flat();
      const h: StHouse = { id: place.id, place: place.id, name: r.name.split(" · ")[0]!, handle: r.handle, kind: H.kind as StHouse["kind"], stars: H.stars, city: H.city, area: H.area, at: spot ?? [0, 0], middle_m: this.h.metres(spot), about: H.about, has: H.has as StHouse["has"], checked: true, ...(H.chain ? { chain: H.chain } : {}), ...(H.green ? { green: H.green } : {}), ...(H.speaks ? { speaks: H.speaks } : {}), ...(H.age ? { age: H.age } : {}), rules: { ...H.rules, enter: s0.enter, leave: s0.leave, deposit: this.C.keepFor(s0.id) }, score: r.stars.n && r.stars.tenths !== null ? { n: r.stars.n, tenths: r.stars.tenths * 2, parts: (this.C.scores.get(at.place) ?? {}) as Partial<Record<StPart, number>> } : null,
        said: stars.map((x) => ({ as: (x.as ?? "") as StAs | "", t: x.t, score: x.stars * 2, good: x.words, bad: "", lang: "", reply: x.reply ?? "", at: x.at })), near: H.near, rooms: H.rooms.map((q) => ({ ...q, units: list.find(({ x }) => x.room === q.id)!.s.needs[0]! })) as unknown as StHouse["rooms"], rates: list.map(({ x, s, i }): StRate => ({ id: `${place.id}-${i + 1}`, room: x.room, service: s.id, board: x.board as StRate["board"], meal: x.meal, cancel: YC_CANCEL[s.rule as keyof typeof YC_CANCEL] ?? "free", there: s.cash, later: !!H.later && s.rule === "flexible" })), again_bp: this.C.again.get(at.place) ?? 0,
        extras: (s0.adds ?? []).map((x) => ({ kind: x.kind as StExtraKind, name: x.name, price: x.price, per: YC_PER[x.per], most: x.most })), asks: (this.asks.get(s0.id) ?? []).filter((q) => q.a).map((q) => ({ q: q.q, a: q.a! })), pics: [] };
      const biz = this.C.business(place.id), key = this.C.own_id(place.id); for (const q of h.rooms) q.pics = bpNames(this.C.photos.get(`${biz}|room:${key}|${q.id}`)); this.E.put({ ...h, pics: [...bpOr(this.C.photos.get(`${biz}|place:${key}`), this.h.pics?.(h) ?? [])] });
      this.days = [...this.days.filter((d) => d.house !== place.id), ...(H.days ?? []).flatMap((d): SmDay[] => { const s = B.service(m + d.service); return s ? [{ house: place.id, room: d.room, service: s.id, from: STAYS.day_use.from, to: STAYS.day_use.from + s.minutes, price: s.price }] : []; })];
    }
    this.mirror();
  }
  /** Rooms for the day only. */ private days: SmDay[] = []; /** What a guest asks for beside a booking: the page shows it from here (ts/src/staymore.ts). */ M: LiveStayMore | null = null;
  /** The business of a house, for a gift of theirs. */ shop(h: StHouse): string { return this.C.business(h.place); }
  house(place: string): StHouse | undefined { return this.E.house(place); }
  mirror(): void {
    const E = this.E, had = new Map(E.orders.map((o) => [o.id, o])), seen = new Set<string>(); E.orders = [...this.C.orders].flatMap(([, l]) => l).flatMap((x): StOrder[] => { const o = this.order(x, had.get(x.id)); if (o) seen.add(o.id); return o ? [o] : []; });
    for (const o of had.values()) if (!seen.has(o.id)) { this.waits.delete(o.id); E.orders.push({ ...o, state: o.state === "cancelled" ? "cancelled" : "ended", next: null }); }
    const M = this.M; if (!M) return; M.days = this.days; M.issues = [...this.C.wrongs.values()].flat().map((w) => ({ order: w.order, kind: w.kind as SmWrong, t: w.t, word: w.word, state: w.state, go: w.go }));
    M.groups = [...this.C.groups].flatMap(([m, l]) => l.map((g): SmGroup => ({ id: g.id, house: `${m}.${g.place}`, date: g.date, nights: g.nights, rooms: g.list.length || g.rooms, people: g.people, kind: g.kind as SmGroupKind, meals: g.meals, hall: g.hall, state: g.state, /** With its taxes, when that is a whole amount. */ each: g.total % ((g.list.length || g.rooms) * g.nights) ? 0 : g.total / ((g.list.length || g.rooms) * g.nights), total: g.total, until: g.until, first: g.ask, due: g.due, paid: g.paid - g.back, owed: g.owed, back: g.back, names: g.list.flatMap((x) => x.who.split(", ").filter(Boolean)), code: this.h.code(g.list[0]?.id ?? "") ?? "", cost: g.cost })));
  }
  private order(x: BdOrder, old: StOrder | undefined): StOrder | null {
    const B = this.E.B, all = x.refs.map((r) => B.get(r)).filter((b): b is Bk => !!b), money = [...all, ...(x.gone ?? []).map((r) => B.get(r)).filter((b): b is Bk => !!b)]; if (!all.length || all.some((b) => !this.E.rateOf(b.service))) return null;
    const is = (l: readonly Bk[], ...s: string[]): boolean => l.every((b) => s.includes(b.state)), here = all.filter((b) => b.state !== "held"), bs = here.length ? here : all, state: StOrder["state"] = is(bs, "held") ? "held" : is(bs, "confirmed", "checked_in", "asked", "no_show") ? "booked" : is(bs, "released") ? "ended" : "cancelled", H = this.E.house(B.service(bs[0]!.service)!.place)!, z = B.place(H.place)!.zone, date = bkDate(bs[0]!.from, z), nights = Math.round((Date.parse(bkDate(bs[0]!.to, z)) - Date.parse(date)) / 86_400_000);
    const extras: StOrder["extras"] = []; for (const b of bs) for (const l of b.quote.lines) if (l.what === "add") { const e = extras.find((y) => y.kind === l.tag); if (e) { e.n += l.n; e.amount += l.amount; } else extras.push({ kind: l.tag as StExtraKind, n: l.n, amount: l.amount }); }
    const rooms = bs.map((b) => { const young = [...(b.ask.young ?? [])], c = this.h.code(b.id); return { booking: b.id, rate: this.E.rateOf(b.service)!.id, group: { guests: b.guests - young.length, young }, who: b.who ?? "", code: c && ["confirmed", "checked_in"].includes(b.state) ? c : "" }; }), sum = (f: (b: Bk) => number): number => money.reduce((n, b) => n + f(b), 0);
    return { id: x.id, house: H.id, ask: { date, nights, rooms: bs.length, adults: rooms.reduce((n, r) => n + r.group.guests, 0), young: rooms.flatMap((r) => r.group.young), pets: false }, rooms, extras, cover: mnLine(x), off: null, how: bs.some((b) => b.later) ? "later" : bs.some((b) => b.cash) ? "there" : "now", due: bs.reduce<number | null>((n, b) => (typeof b.later === "number" ? Math.min(n ?? b.later, b.later) : n), null), payer: this.h.me, state, arrive: "", wants: old?.wants ?? [], note: "", work: null, until: Math.min(...bs.map((b) => b.until ?? Number.MAX_SAFE_INTEGER)), made: bs[0]!.made, paid: money.flatMap((b) => b.paid.map((p) => ({ amount: p.amount, ref: p.ref, how: p.ref.startsWith("gift:") ? "gift" as const : "card" as const, t: p.t }))).concat(mnPaid(x) ? [{ amount: mnPaid(x), ref: "cover", how: "card", t: bs[0]!.made }] : []), owed: sum((b) => b.owed_back) + mnOwed(x), back: money.flatMap((b) => b.back.map((p) => ({ ...p }))).concat(mnBack(x) ? [{ amount: mnBack(x), ref: "cover", t: bs[0]!.made }] : []), parts: x.parts.map((p) => ({ who: p.who, amount: p.amount, ref: p.paid ? "paid" : "" })), lender: "", next: state === "booked" ? old?.next ?? null : null, asked: "", log: [{ t: bs[0]!.made, what: "made" }] };
  }

  // ---- an order
  private to(a: Pick<StAsk, "date" | "nights">, g: StGroup): BkAsk { return { date: a.date, nights: a.nights, guests: g.guests + g.young.length, ...(g.young.length ? { young: g.young } : {}) }; }
  private one(rate: string, a: Pick<StAsk, "date" | "nights">, g: StGroup, more: Partial<BkAsk> = {}): { service: string; ask: Partial<BkAsk> } { const s = this.E.rate(rate)!.r.service; return { service: this.C.own_id(s), ask: this.C.asked(s, { ...this.to(a, g), ...more }) }; }
  /** Every room held, or none. */
  async start(house: string, a: StAsk, picks: readonly StPick[], extras: readonly { kind: string; n: number }[] = [], code = "", prefer: readonly string[] = []): Promise<string | null> {
    const h = this.E.house(house), w = h && this.E.chosen(h, a, picks); if (!h || !w || typeof w === "string") return null; const m = this.C.business(h.place), left = [...prefer], list = w.rooms.map((r, i) => { const u = left.findIndex((x) => this.E.rate(r.rate)!.room.units.includes(x)), own = u < 0 ? undefined : left.splice(u, 1)[0]; return this.one(r.rate, a, r.group, { ...(own ? { prefer: own } : {}), ...(code ? { code } : {}), ...(extras.length && !i ? { adds: extras.map((e) => ({ kind: e.kind, n: e.n })) } : {}) }); });
    const t = JSON.stringify([m, list]), key = this.keys.get(t) ?? this.h.key(); this.keys.set(t, key); const r = await this.C.go(m, "order", { list, key, source: "lynkbooking" }); this.mirror(); if (!r) return null; this.keys.delete(t); return r["order"] as string;
  }
  /** What a code takes off all of the rooms, as the house's own cloud says; 0: it is not one. */
  async code(house: string, a: StAsk, picks: readonly StPick[], code: string): Promise<number> { const h = this.E.house(house), w = h && this.E.chosen(h, a, picks); if (!h || !w || typeof w === "string") return 0; let n = 0; for (const r of w.rooms) { const x = await this.C.tell(this.C.business(h.place), "price", this.one(r.rate, a, r.group, { code })), q = x?.["quote"] as Bk["quote"] | undefined; n -= q?.lines.filter((l) => l.what === "code").reduce((k, l) => k + l.amount, 0) ?? 0; } return n; }
  /** Other nights, another room, one more or something with it: the cloud says what it costs, and nothing changes yet. */
  async look(id: string, w: { kind: "nights"; date: string; nights: number } | { kind: "room"; index: number; rate: string } | { kind: "more"; rate: string; group: StGroup } | { kind: "extras"; adds: readonly { kind: StExtraKind; n: number }[] }): Promise<boolean> {
    const o = this.at(id), was = this.E.get(id); if (!o || !was) return false; const own = (r: string): string => this.C.own_id(this.E.rate(r)!.r.service), all = this.E.total(was); let op = "seen_change", a: Record<string, unknown>, rest = 0, next: Partial<StNext> = {};
    if (w.kind === "nights") { a = { order: id, asks: was.rooms.map(() => ({ date: w.date, nights: w.nights })) }; next = { date: w.date, nights: w.nights }; }
    else if (w.kind === "room") { const b = was.rooms[w.index]!; a = { booking: b.booking, asks: [{ service: own(w.rate) }] }; next = { index: w.index, rate: w.rate }; rest = all; }
    else if (w.kind === "more") { op = "order_more"; a = { order: id, one: this.one(w.rate, was.ask, w.group), key: this.h.key() }; next = { rate: w.rate, group: w.group }; }
    else { op = "add"; a = { order: id, adds: w.adds.map((e) => ({ kind: e.kind, n: e.n })) }; next = { extras: w.adds.map((e) => ({ ...e, amount: 0 })) }; }
    const r = await this.C.tell(o.m, op, a); if (!r) return false; rest = rest ? rest - (r["was"] as number) : 0; const seen = r["now"] as number, now = this.E.get(id); if (!now) return false; this.looks.set(id, { op, a, seen });
    now.next = { kind: w.kind, date: now.ask.date, nights: now.ask.nights, index: -1, rate: "", group: null, extras: [], ...next, was: (r["was"] as number) + rest, now: seen + rest, ask: now.how === "there" && !now.paid.length ? 0 : (r["ask"] as number), free: true, paying: false }; return true;
  }
  /** Yes to exactly the price that was seen: done at once, or when it is paid. */
  async yes(id: string, keep: (booking: string, code: string) => void): Promise<OcPay | "done" | null> {
    const o = this.at(id), l = this.looks.get(id), w = this.E.get(id), there = w?.how !== "now" && !w?.paid.length; if (!o || !l || !w?.next) return null; const r = await this.C.go(o.m, l.op, { ...l.a, now: l.seen }), end = (): void => { this.looks.delete(id); const n = this.E.get(id); if (n) n.next = null; this.mirror(); }; if (!r) { end(); return null; }
    const p = r["pay"] ? this.link(id, r) : r["held"] ? (there ? null : await this.pay(id)) : null; if (p) { const n = this.E.get(id)?.next; if (n) n.paying = true; return p; } if (r["held"] && !(there && (await this.book(id, keep, w.how === "later")))) { end(); return null; } end(); return "done";
  }
  drop(id: string): void { const o = this.E.get(id); if (o) o.next = null; this.looks.delete(id); this.waits.delete(id); }
  /** What cancelling costs, of all of it or of one room. */
  async price(id: string, index: number): Promise<void> { const o = this.at(id), b = this.E.get(id)?.rooms[index]?.booking, r = o ? await this.C.tell(o.m, "cost", b ? { booking: b } : { order: id }) : null; if (r) this.costs.set(`${id}|${index}`, { fee: r["fee"] as number, back: r["back"] as number }); }
  async cancelOne(id: string, index: number, back: number): Promise<boolean> { const o = this.at(id), b = this.E.get(id)?.rooms[index]?.booking; if (!o) return false; if (!b) return this.cancel(id, back); const r = await this.C.go(o.m, "order_cancel", { booking: b, back }); this.costs.clear(); this.mirror(); return !!r; }
  async leaving(id: string, date: string): Promise<void> { const o = this.at(id), r = o ? await this.C.tell(o.m, "leave_early", { order: id, date }) : null; if (r) this.early.set(`${id}|${date}`, { slept: r["slept"] as number, keeps: r["keeps"] as number, back: r["back"] as number }); }
  async leave(id: string, date: string, back: number): Promise<boolean> { const o = this.at(id), r = o ? await this.C.go(o.m, "leave_early", { order: id, date, back }) : null; this.mirror(); return !!r; }
  /** The nights after this stay, as an order of its own. */
  async longer(id: string, nights: number): Promise<string | null> { const o = this.E.get(id), w = this.E.longerPrice(id, nights); if (!o || typeof w === "string") return null; const n = new Map<string, number>(); for (const r of o.rooms) n.set(r.rate, (n.get(r.rate) ?? 0) + 1); return this.start(o.house, { ...o.ask, date: bkDay(o.ask.date, o.ask.nights), nights }, [...n].map(([rate, k]) => ({ rate, n: k })), [], "", w.same ? o.rooms.map((r) => this.E.B.get(r.booking)!.units[0]!) : []); }
  /** Wishes go to the house as a message of the booking; its answer comes there. */
  async wish(id: string, wants: readonly StWant[], words: string, lang: string): Promise<boolean> { const b = this.E.get(id)?.rooms[0]?.booking; if (!b || !wants.length) return false; const ok = await this.say(b, words, `wish-${id}-${wants.join("-")}`, lang), o = this.E.get(id); if (ok && o) o.wants = [...o.wants, ...wants.filter((k) => !o.wants.some((w) => w.kind === k)).map((kind) => ({ kind, answer: "asked" as const }))]; return ok; }
  /** After the partner's page: the cloud says what is booked, and each room gets its code for this phone. */
  async paid(id: string): Promise<StOrder | undefined> {
    const o = this.at(id); if (!o) return undefined; await this.C.open(o.m); if (this.E.get(id)?.next?.paying) this.drop(id); this.mirror(); const w = this.E.get(id); if (w?.state === "booked") { this.waits.delete(id); for (const r of w.rooms) if (!this.h.code(r.booking) && this.E.B.get(r.booking)?.state === "confirmed") await this.C.go(o.m, "ticket", { booking: r.booking }); this.mirror(); } return this.E.get(id);
  }

  coded(on: boolean): void { this.C.coded = on; }
  codeOf(booking: string): string { return this.h.code(booking) ?? ""; }

  // ---- wrong in the room, ten rooms or more, a room for the day, and who sleeps where
  /** The house of a page's place, as its business and the name it has there. */
  private there(house: string): [string, string] { return [this.C.business(house), this.C.own_id(house)]; }
  async wrong(id: string, kind: SmWrong): Promise<boolean> { const o = this.at(id), r = o ? await this.C.go(o.m, "wrong", { order: id, kind }) : null; this.mirror(); return !!r; }
  async fixed(id: string, yes: boolean): Promise<boolean> { const o = this.at(id), r = o ? await this.C.go(o.m, "wrong_fixed", { order: id, yes }) : null; this.mirror(); return !!r; }
  async names(id: string, names: readonly string[]): Promise<boolean> { const o = this.at(id), m = o?.m ?? this.groupAt(id), r = m ? await this.C.go(m, "room_names", { [o ? "order" : "group"]: id, names }) : null; this.mirror(); return !!r; }
  private groupAt(id: string): string { return [...this.C.groups].find(([, l]) => l.some((g) => g.id === id))?.[0] ?? ""; }
  async askGroup(house: string, g: Pick<SmGroup, "date" | "nights" | "rooms" | "people" | "kind" | "meals" | "hall">): Promise<boolean> { const [m, place] = this.there(house), t = JSON.stringify([house, g]), key = this.keys.get(t) ?? this.h.key(); this.keys.set(t, key); const r = await this.C.go(m, "group_ask", { place, ...g, key }); if (r) this.keys.delete(t); this.mirror(); return !!r; }
  async groupPay(id: string): Promise<OcPay | null> { return this.link(id, await this.C.go(this.groupAt(id), "group_pay", { group: id })); }
  async groupCancel(id: string, back: number): Promise<boolean> { const r = await this.C.go(this.groupAt(id), "group_cancel", { group: id, back }); this.mirror(); return !!r; }
  /** After the partner's page: how the group stands now. Its first room's code opens the way for all of them. */
  async groupPaid(id: string): Promise<SmGroup | undefined> { const m = this.groupAt(id), is = (): SmGroup | undefined => this.M?.group(id); if (!m) return undefined; await this.C.open(m); this.mirror(); this.waits.delete(id); const one = this.C.groups.get(m)?.find((g) => g.id === id)?.list[0]?.id; if (one && is()?.paid && !this.h.code(one)) { await this.C.go(m, "ticket", { booking: one }); this.mirror(); } return is(); }
  /** A room for the day: held until it is paid. */
  async day(x: SmDay, start: number, guests: number): Promise<{ order: string; booking: string; pay: OcPay } | null> {
    const [m] = this.there(x.house), t = JSON.stringify([x.service, start, guests]), key = this.keys.get(t) ?? this.h.key(); this.keys.set(t, key); const r = await this.C.go(m, "order", { list: [{ service: this.C.own_id(x.service), ask: { start, guests } }], key, source: "lynkbooking" }), order = r?.["order"] as string | undefined, booking = this.C.orders.get(m)?.find((o) => o.id === order)?.refs[0]; if (!order || !booking) return null; this.keys.delete(t); const pay = await this.pay(order); return pay ? { order, booking, pay } : null;
  }
  async dayPaid(id: string, booking: string): Promise<Bk | undefined> { const o = this.at(id); if (!o) return undefined; await this.C.open(o.m); const b = this.E.B.get(booking); if (b?.state === "confirmed") { this.waits.delete(id); if (!this.h.code(booking)) await this.C.go(o.m, "ticket", { booking }); } this.mirror(); return this.E.B.get(booking); }

  // ---- questions before booking, and what was saved
  private first(h: StHouse): string { return h.rates[0]!.service; }
  questions(h: StHouse): OcQuestion[] { return this.asks.get(this.first(h)) ?? []; }
  async read(h: StHouse): Promise<void> { const s = this.first(h), r = await this.C.tell(this.C.business(s), "answers_first", { service: this.C.own_id(s) }); if (r) { this.asks.set(s, r["asks"] as OcQuestion[]); h.asks = this.questions(h).filter((q) => q.a && !q.mine).map((q) => ({ q: q.q, a: q.a! })); } }
  async ask(h: StHouse, words: string, lang: string): Promise<boolean> { const s = this.first(h), r = await this.C.tell(this.C.business(s), "ask_first", { service: this.C.own_id(s), words, key: this.h.key(), lang }); if (r) await this.read(h); return !!r; }
  /** What the cloud should look at for this search: the cheapest rooms of each house. */
  wantNow(where: string, a: StAsk, kinds: readonly StHouse["kind"][]): FcOffer[] { return this.E.find(where, a, { kinds }, "price").map((r) => ({ in: "bookings" as const, business: this.C.business(r.house.place), ask: { list: r.best.rooms.map((x) => this.one(x.rate, a, x.group)) } })); }
  save(h: StHouse, on: boolean): Promise<void> { return this.keep("hotel", h.id, on); }
}
