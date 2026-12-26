// LynkBooking on its devices (build section 8; BOOKING UPDATE 64): what the front desk, the check-in kiosk, the ticket checker and the
// arrivals board share. The rules are the engine's (ts/src/booklive.ts LiveBooking); this part adds what only a device needs: one house
// with sample bookings, a wait after wrong codes so nobody can guess a ticket, the arrivals list (times and places left, never a person),
// and what waits on the device while there is no internet. No event ever carries a name, a contact or a ticket code. The page hands in
// the clock, the digest and new codes. Names of what is offered are word names, so every screen shows them in the reader's language.
import { LiveBooking, bkAt, bkDate, bkDay } from "./booklive.js";
import type { Bk, BkAsk, BkDoor, BkRes } from "./booklive.js";

/** Wrong codes in a row before the device waits, and for how long. */
export const BH_TRIES = 5, BH_WAIT_S = 30;
/** How long before the start a showing says "Come in now". */
export const BH_OPEN_S = 1800;
export interface BhLook { answer: BkDoor | "wait"; booking?: string; guests?: number; to_pay?: number; wait_s?: number }
export type BhShows = "later" | "open" | "started" | "full" | "stopped";
export interface BhRow { id: string; word: string; from: number; left: number; shows: BhShows }
export interface BhEvent { type: string; payload: Record<string, unknown>; origin?: "server" }
/** One thing the desk can book now: a showing with places left, a free time, or a room for tonight. */
export interface BhOffer { key: string; service: string; word: string; ask: Omit<BkAsk, "guests">; from: number; left: number | null; each: number }

export class BookHouse {
  readonly B: LiveBooking; private home = ""; private other = ""; private wrong = 0; private until = 0; private told: BhEvent[] = [];
  /** The labelled sample tickets an emulator offers in place of a real one: each goes through the real check. */
  samples: { code: string; word: string; guests: number }[] = [];
  private codes = new Map<string, string>(); private at: number | null = null;
  constructor(private clock: () => number, private started: string, public currency: string, doors: { code: () => string; digest: (x: string) => string }, people: readonly { id: string; role: string }[], private emit: (e: BhEvent) => void, sample = true, /** On a real device: the desk's engine on the live bookings (ts/src/deskcloud.ts), and which of the business's places this device stands in. */ private real?: { B: LiveBooking; place: string }) {
    this.B = real?.B ?? new LiveBooking(people, () => this.now(), doors); if (real) return;
    this.home = this.B.addPlace("House", started, "o1").id!; this.other = this.B.addPlace("Second house", started, "o1").id!;
    if (sample) this.fill();
  }
  get place(): string { return this.real?.place ?? this.home; }
  now(): number { return this.at ?? this.clock(); }
  private zone(): string { return this.B.place(this.place)?.zone ?? this.started; }
  today(): string { return bkDate(this.now(), this.zone()); }
  private kept(id: string, code: string | undefined, sample = true): void { const b = this.B.get(id)!; if (code) { this.codes.set(id, code); if (sample) this.samples.push({ code, word: this.B.service(b.service)!.name, guests: b.guests }); } }
  /** One day at 14:00: a full morning behind, a show about to start, and guests for rooms and appointments. */
  private fill(): void {
    const B = this.B, by = "o1", start = this.clock(), day = bkDate(start, this.zone()), m = (h: number, min = 0): number => bkAt(day, h * 60 + min, this.zone()), cur = this.currency;
    this.at = m(7);
    const unit = (name: string, kind: "person" | "room", fits = 1): string => B.addUnit({ place: this.place, name, kind, fits, by, ...(kind === "person" ? { hours: Array.from({ length: 7 }, () => [[480, 1080]] as [number, number][]) } : {}) }).id!;
    const p1 = unit("Nia", "person"), p2 = unit("Omar", "person"), rooms = [1, 2, 3].map((n) => unit(String(n), "room", 2));
    const sv = (name: string, x: Record<string, unknown>): string => B.addService({ place: this.place, name, currency: cur, price: 0, by, ...x } as Parameters<LiveBooking["addService"]>[0]).id!;
    const show = sv("bo_k_event", { way: "tickets", kind: "event", price: 1200, minutes: 90, no_show_bp: 0 }), tour = sv("bo_k_tour", { way: "tickets", kind: "tour", price: 800, minutes: 60 }), cls = sv("bo_k_class", { way: "class", kind: "class", price: 500, minutes: 45 });
    const visit = sv("bo_k_appointment", { way: "time", kind: "appointment", price: 2000, minutes: 30, step: 30, needs: [[p1, p2]], no_show_bp: 5000 }), stay = sv("bo_k_stay", { way: "nights", kind: "stay", price: 4500, needs: [rooms], no_show_bp: 10000 });
    const far = B.addService({ place: this.other, name: "bo_k_event", way: "tickets", kind: "event", price: 900, currency: cur, minutes: 60, by }).id!;
    const ss = (service: string, from: number, room: number, minutes?: number): string => B.addSession({ service, from, room, minutes, by }).id!;
    const s1 = ss(show, m(14, 20), 40), t0 = ss(tour, m(9), 12), t1 = ss(tour, m(13, 30), 12), t2 = ss(tour, m(16), 6), c1 = ss(cls, m(15), 10), c2 = ss(cls, m(17), 10), s2 = ss(show, m(19), 40), f1 = ss(far, m(14, 30), 20);
    B.session(c2)!.stopped = true;
    const take = (service: string, a: BkAsk, customer: string, paid: boolean, sample = true): string => {
      const h = B.hold(service, a, { customer, source: "own_link" }), id = h.id!, q = B.get(id)!.quote;
      const r = paid && q.total ? B.paid(id, q.total, `prov-${id}`) : B.book(id); this.kept(id, r.code, sample); return id;
    };
    take(show, { session: s1, guests: 2 }, "Aline", true); take(show, { session: s1, guests: 1 }, "Jean", false);
    const used = take(show, { session: s1, guests: 4 }, "Paul", true);
    take(show, { session: s2, guests: 2 }, "Grace", true); take(tour, { session: t0, guests: 3 }, "Eric", true); take(far, { session: f1, guests: 1 }, "Lea", true);
    const st = take(stay, { date: day, nights: 2, guests: 2 }, "Marie", true, false); this.samples.splice(2, 0, { code: this.codes.get(st)!, word: "bo_k_stay", guests: 2 });
    take(visit, { start: m(13, 30), guests: 1 }, "David", false, false); take(visit, { start: m(14, 30), guests: 1 }, "Sara", false, false);
    take(tour, { session: t2, guests: 6 }, "Ali", true, false); take(tour, { session: t1, guests: 2 }, "Rosa", true, false); take(cls, { session: c1, guests: 1 }, "Tom", false, false);
    this.at = m(13, 50); B.door(this.codes.get(used)!, this.place, by);
    this.at = null; this.wrong = 0;
  }

  // ---- the door
  /** One look at a ticket. Wrong codes in a row make the device wait, so a code cannot be guessed. */
  check(code: string, by: string, online: boolean, came_in: "hardware" | "by_hand"): BhLook {
    if (this.now() < this.until) return { answer: "wait", wait_s: this.until - this.now() };
    const r = this.B.door(code.replace(/[\s-]/g, ""), this.place, by);
    if (r.answer === "not_valid") { this.wrong++; if (this.wrong >= BH_TRIES) { this.wrong = 0; this.until = this.now() + BH_WAIT_S; } } else this.wrong = 0;
    if (r.answer === "ok") this.say({ type: "BookingCheckedIn", payload: { booking_id: r.booking, came_in } }, online);
    return r;
  }
  waits(): number { return Math.max(0, this.until - this.now()); }
  /** The desk knows the guest: the same check, without the code. */
  arrive(id: string, by: string, online: boolean): BhLook { const c = this.codes.get(id); if (c) return this.check(c, by, online, "by_hand"); return this.real ? this.B.arrive(id, this.place, by) : { answer: "not_valid" }; }
  /** Guests inside and guests booked, for what is about to start: a late guest still counts for ten minutes. */
  inside(): { session: string; word: string; from: number; in: number; of: number } | null {
    const x = this.B.sessions.filter((s) => this.B.service(s.service)!.place === this.place && !s.stopped && s.to > this.now()).sort((a, b) => a.from - b.from).find((s) => s.from > this.now() - 600) ?? null;
    if (!x) return null;
    const on = this.B.bookings.filter((b) => b.session === x.id && ["confirmed", "checked_in"].includes(b.state)), n = (l: Bk[]): number => l.reduce((k, b) => k + b.guests, 0);
    return { session: x.id, word: this.B.service(x.service)!.name, from: x.from, in: n(on.filter((b) => b.state === "checked_in")), of: n(on) };
  }

  // ---- the board
  /** What starts today and has not ended, the next first: a time, what it is and whether to come in. Never a person. */
  board(): BhRow[] {
    const t = this.now(), end = bkAt(bkDay(this.today(), 1), 0, this.zone());
    return this.B.sessions.filter((s) => this.B.service(s.service)!.place === this.place && s.to > t && s.from < end).sort((a, b) => a.from - b.from).map((s) => {
      const left = this.B.left(s.id).room;
      return { id: s.id, word: this.B.service(s.service)!.name, from: s.from, left, shows: s.stopped ? "stopped" : s.from <= t ? "started" : s.from - t <= BH_OPEN_S ? "open" : left < 1 ? "full" : "later" };
    });
  }

  // ---- the desk
  /** What can be booked at the desk right now, so nothing that is not free is ever offered. */
  offers(guests: number, day = this.today(), nights = 1): BhOffer[] {
    const out: BhOffer[] = [], end = bkAt(bkDay(day, 1), 0, this.zone()), begin = bkAt(day, 0, this.zone());
    for (const s of this.B.services) {
      if (s.place !== this.place) continue;
      if (["tickets", "seats", "class"].includes(s.way)) for (const x of this.B.sessions) { if (x.service === s.id && x.from >= begin && x.from < end && this.B.can(s.id, { session: x.id, guests }) === null) out.push({ key: x.id, service: s.id, word: s.name, ask: { session: x.id }, from: x.from, left: this.B.left(x.id).room, each: s.price }); }
      if (s.way === "time" || s.way === "table") for (const t of this.B.free(s.id, day, guests)) out.push({ key: `${s.id}@${t}`, service: s.id, word: s.name, ask: { start: t }, from: t, left: null, each: s.price });
      if (s.way === "nights" && this.B.can(s.id, { date: day, nights, guests }) === null) out.push({ key: `${s.id}@${day}`, service: s.id, word: s.name, ask: { date: day, nights }, from: bkAt(day, s.enter, this.zone()), left: null, each: s.price });
    }
    return out.sort((a, b) => a.from - b.from);
  }
  /** A guest at the desk. The place is taken on this device at once; the cloud alone confirms it. */
  walkIn(key: string, guests: number, customer: string, online: boolean): BkRes & { code?: string } {
    const o = this.offers(guests).find((x) => x.key === key);
    if (!o) return { ok: false, why: "full" };
    const h = this.B.hold(o.service, { ...o.ask, guests }, { customer: customer.trim(), source: "front_desk" });
    if (!h.ok) return h;
    const r = this.B.book(h.id!); if (!r.ok) return r;
    this.kept(h.id!, r.code, false); const b = this.B.get(h.id!)!, s = this.B.service(b.service)!;
    this.say({ type: "BookingConfirmed", origin: "server", payload: { booking_id: b.id, kind: s.kind, place_id: this.place, starts_at: new Date(b.from * 1000).toISOString(), minutes: Math.round((b.to - b.from) / 60), guests, source: "front_desk", total: b.quote.total, currency: b.quote.currency } }, online);
    return { ok: true, id: b.id, code: r.code };
  }
  due(id: string): number { const b = this.B.get(id); return b ? Math.max(0, b.quote.total - this.B.paidIn(b)) : 0; }
  cash(id: string, online: boolean): BkRes {
    const n = this.due(id), b = this.B.get(id); if (!b || !n) return { ok: false, why: "nothing" };
    const r = this.B.paid(id, n, `cash:${id}:${this.now()}`); if (r.ok) this.say({ type: "PaymentRecorded", payload: { payment_id: `cash-${id}`, sale_id: id, method: "cash", amount: n, status: "cash_received", currency: b.quote.currency } }, online); return r;
  }
  absent(id: string, by: string, online: boolean): BkRes {
    const r = this.B.noShow(id, by), b = this.B.get(id); if (r.ok && b) this.say({ type: "BookingNoShow", origin: "server", payload: { booking_id: id, fee: b.fee, currency: b.quote.currency } }, online); return r;
  }
  cancel(id: string, by: string, online: boolean): BkRes {
    const r = this.B.cancel(id, "business", by), b = this.B.get(id); if (r.ok && b) this.say({ type: "BookingCancelled", payload: { booking_id: id, by: "business", fee: b.fee, currency: b.quote.currency } }, online); return r;
  }

  // ---- without internet
  /** What the device writes goes to its own log at once; what only the cloud writes waits here until it is back. */
  private say(e: BhEvent, online: boolean): void { if (this.real && e.type.startsWith("Booking")) return;     /* the cloud writes these itself, once it has the act */ if (e.origin === "server" && !online) this.told.push(e); else this.emit(e); }
  waiting(id: string): boolean { return this.told.some((e) => e.payload["booking_id"] === id); }
  back(): void { for (const e of this.told.splice(0)) this.emit(e); }
}
