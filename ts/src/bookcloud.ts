/** LynkBooking's customer page against the cloud (section 8; BOOKING UPDATE, master blueprint 64): the page's side of services/bookings.py, used by ts/src/bookcust.ts on a real page.
 *  The page keeps a copy of what each business has and what is taken, so free times and full prices show at once, also without internet, by the same rules (ts/src/booklive.ts and
 *  core/bookings.py give the same answers). Holding, booking, moving and cancelling are only ever the cloud's own answer: nothing is booked on the device, nothing waits here to be
 *  booked later, and a payment counts only when the cloud says the provider confirmed it. */
import type { MnCard } from "./moneycloud.js";
import type { BdPhoto } from "./bookphoto.js";
import type { BfListing, BfNeed, BfSvc } from "./bookfind.js";
import { LiveBooking } from "./booklive.js";
import type { HtTax } from "./hotellive.js";
import { stLong, stTaxes } from "./staytax.js";
import { LiveBookingPlus } from "./bookplus.js";
import type { BpKind, BpRules } from "./bookplus.js";
import type { Bk, BkAsk, BkBusy, BkPlace, BkService, BkSession, BkUnit } from "./booklive.js";

export type BdAnswer = { ok: boolean; why?: string } & Record<string, unknown>;
/** One call to the cloud; the person comes from the signed-in session, never from the page. It throws when there is no connection. */
export type BdCall = (business: string, op: string, a: Record<string, unknown>) => Promise<BdAnswer>;
export interface BdHost { me: string; /** Something changed: draw again. */ after: () => void; /** Why the cloud did not do it: a short reason, or "offline". */ refused: (why: string) => void; /** The code of a ticket, given once: kept on the person's own device. */ code: (booking: string, code: string) => void; key?: () => string }
interface BdLook { more?: { photos?: Record<string, BdPhoto[]>; rules: Record<string, BpRules>; last: Record<string, { within_s: number; bp: number }>; forms: Record<string, { q: string; must: boolean }[]>; passes?: BpKind[]; deposits?: Record<string, number>; taxes?: Record<string, HtTax[]>; houses?: Record<string, BdHouse>; scores?: Record<string, Record<string, number>>; again?: string[]; long?: Record<string, { week_bp: number; month_bp: number }>; nights?: { week_nights: number; month_nights: number } }; places: BkPlace[]; units: BkUnit[]; services: BkService[]; sessions: (BkSession & { taken: number; gone: string[] })[]; busy: { unit: string; from: number; to: number }[] }
const bdKey = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");

/** What a business wrote about its offer (services/booking_orders.py). */
export interface BdPage { svc: string; cat?: string; about?: string; meet?: string; area?: string; facts?: string[]; langs?: string[]; inside?: string[]; outside?: string[]; bring?: string[]; rules?: string[]; /** Who is on stage. */ with?: string[]; /** The address of a film or trailer. */ film?: string; /** Customers may pay on a later day. */ later?: boolean; from_age?: number }
export interface BdOrder extends MnCard { id: string; refs: string[]; /** Rooms given up, whose money still belongs to it. */ gone?: string[]; parts: BdPart[] }
/** What a place to sleep is (services/booking_houses.py); its prices, units and taxes are its services' own. */
export interface BdHouse { kind: string; stars: number; city: string; area: string; about: string; has: string[]; rules: { children: boolean; pets: boolean; smoking: boolean; parties: boolean; quiet: [number, number] | null; cards: boolean }; near: { name: string; m: number }[]; rooms: { id: string; name: string; beds: { kind: string; n: number }[]; m2: number; fits: number; young: number; view: string; has: string[]; bedrooms?: number; baths?: number }[]; rates: { room: string; service: string; board: string; meal: number }[]; /** Its hotel group and its certificate for looking after the earth, as it says itself; the languages its people speak and the youngest age to check in. */ chain?: string; green?: string; speaks?: string[]; age?: number; /** It may be paid later. */ later?: boolean; /** What a guest who slept there before pays less, in hundredths of a percent. */ regular_bp?: number; /** Rooms for the day only. */ days?: { room: string; service: string }[] }
/** Ten rooms or more of one house, as the cloud has it (services/booking_stay.py). */
export interface BdGroup { id: string; place: string; date: string; nights: number; rooms: number; people: number; kind: string; meals: boolean; hall: boolean; each: number; until: number; due: string; t: number; state: "asked" | "offered" | "first" | "paid" | "no" | "ended" | "cancelled"; total: number; paid: number; back: number; owed: number; ask: number; currency: string; cost: { fee: number; back: number } | null; list: { id: string; service: string; guests: number; state: string; who: string; room: string }[]; customer?: string; free?: { service: string; n: number }[] }
export interface BdWrong { order: string; kind: string; t: number; state: "sent" | "coming" | "fixed" | "still"; word: string; go: boolean; rooms?: string[] }
/** A price of its own, or a look at the place first (services/booking_wishes.py). `customer` and `free` are only for a desk. */
export interface BdWish { id: string; service: string; kind: "price" | "visit"; start: number; minutes: number; guests: number; t: number; total: number; until: number; state: "asked" | "offered" | "booked" | "no" | "ended" | "cancelled"; words: string; word: string; order: string; customer?: string; free?: boolean }
interface BdOffer { page?: BdPage; listing: string; business: string; service: string; svc: BfSvc; needs: BfNeed[]; name: string; handle: string; what: string; stars: BfListing["stars"]; at?: [number, number]; rough?: boolean }
/** Words a guest gave to everybody, never by whom. */
export interface BdSaid { key: string; stars: number; words: string; reply: string | null; t: number; /** With whom the guest stayed, when the guest said it. */ as?: string }
/** A deposit on the guest's own card: what is asked, and what the partner last said. */
export interface BdKeep { amount: number; ready: boolean; now: { amount: number; state: "asked" | "held" | "refused" | "freeing" | "freed" | "taking" | "taken" | "over"; taken: number } | null }
export interface BdPart { who: string; amount: number; paid: boolean }
/** Something the business wrote down about a stay, that its guest answers: a damage, or an outage at the place. */
export interface BdAsk { kind: "damage" | "outage"; id: string; booking: string; amount: number; state: string; taken?: number; here?: boolean; before?: number; after?: number }
/** What was said about a booking, as its guest reads it: `from` never says which person of the business it was. */
export interface BdTalk { list: { key: string; from: "guest" | "desk"; t: number; words: string }[]; new: number; open: boolean }
/** A room of a stay after checking in. `key`: what the phone can do at its door; "" when the house has no lock for phones. */
export interface BdRoom { name: string; way: string; id?: string; key?: "" | "soon" | "stopped" | "ready" | "asked" | "open" | "no" }
export class BookCloud {
  /** The houses and rooms to sleep in, by place. */ readonly houses = new Map<string, BdHouse>(); /** The houses where this person slept before, and what they take off. */ readonly again = new Map<string, number>(); /** What guests give each part of a house, out of a hundred, from five of them on. */ readonly scores = new Map<string, Record<string, number>>(); /** A code was typed: it stands beside no other lower price. */ coded = false; readonly groups = new Map<string, BdGroup[]>(); readonly wrongs = new Map<string, BdWrong[]>(); readonly wishes = new Map<string, BdWish[]>(); /** Own photos of a business, by `<business>|<what>:<id>`. */ readonly photos = new Map<string, BdPhoto[]>(); /** What each business wrote about an offer, by the offer's service. */ readonly pages = new Map<string, { page: BdPage; by: string }>(); /** The person's orders of several bookings, by business. */ readonly orders = new Map<string, BdOrder[]>();
  /** A step of the full pages (ts/src/offercloud.ts): `own` takes the business off an id of this page. */
  knows(booking: string): boolean { return this.at.has(booking); }
  own_id(id: string): string { return id.slice(id.indexOf(".") + 1); }
  business(id: string): string { return this.of(id); }
  asked(service: string, a: BkAsk): Partial<BkAsk> { return this.bare(this.of(service), a); }
  go(m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { return this.step(m, op, a); }
  /** Only a question: nothing changes by it. */ tell(m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { return this.ask(m, op, a); }
  private keeps = new Map<string, BdKeep>(); private rooms = new Map<string, BdRoom[]>();
  /** The rooms of a stay and the way to each, once the guest has checked in. */ roomsOf(booking: string): BdRoom[] { return this.rooms.get(booking) ?? []; }
  private talks = new Map<string, BdTalk>();
  talkOf(booking: string): BdTalk { return this.talks.get(booking) ?? { list: [], new: 0, open: true }; }
  /** One message; the same key sent again after a bad connection is one message. True once the cloud has it. */
  async say(booking: string, words: string, key: string, lang: string): Promise<boolean> { const m = this.at.get(booking); if (!m) return false; const r = await this.ask(m, "talk", { booking, words, key, lang }, true); if (r) await this.open(m); this.h.after(); return !!r; }
  async heard(booking: string): Promise<void> { const m = this.at.get(booking), x = this.talks.get(booking); if (!m || !x?.new) return; x.new = 0; await this.ask(m, "talk_read", { booking }, true); }
  /** The door of the own room: the cloud asks the house's lock, and only the lock's answer says that it is open. The page asks again a few times until it has one. */
  async openRoom(booking: string, unit: string): Promise<boolean> { const m = this.at.get(booking), r = m ? await this.step(m, "open_room", { booking, unit }) : null; if (r) this.door(booking, [2000, 3000, 5000, 10000, 42000]); return !!r; }
  private door(booking: string, waits: readonly number[]): void { if (!waits.length || !this.roomsOf(booking).some((x) => x.key === "asked")) return; const id = setTimeout(() => void this.paid(booking).then(() => { this.h.after(); this.door(booking, waits.slice(1)); }), waits[0]) as unknown as { unref?: () => void }; id.unref?.(); }
  private asked_keep = new Map<string, number>();
  keepOf(booking: string): BdKeep | undefined { return this.keeps.get(booking); }
  /** What a stay in this service asks the guest to set aside; 0 for nothing. */ keepFor(service: string): number { return this.asked_keep.get(service) ?? 0; }
  async deposit(booking: string): Promise<{ code: string; amount: number } | null> { const r = await this.step(this.at.get(booking) ?? "", "deposit_ask", { booking }); return r ? { code: r["hold"] as string, amount: r["amount"] as number } : null; }
  private questions = new Map<string, BdAsk[]>();
  asksOf(booking: string): BdAsk[] { return (this.questions.get(this.at.get(booking) ?? "") ?? []).filter((x) => x.booking === booking); }
  async answer(q: BdAsk, how: "yes" | "no" | "stay" | "leave"): Promise<boolean> { return !!(await this.step(this.at.get(q.booking) ?? "", "answer_ask", { booking: q.booking, kind: q.kind, id: q.id, how })); }
  /** Asked, and not yet answered: the page shows that it waits, and a second press does nothing. */ busy = false; /** The person's own passes with visits left, by business. */ private passes = new Map<string, { id: string; name: string; services: string[]; left: number; until: number }[]>(); private rated = new Set<string>(); private kinds = new Map<string, BpKind[]>(); /** Who paid their part of a booking that several people pay. */ parts = new Map<string, BdPart[]>(); private at = new Map<string, string>(); private keys = new Map<string, string>();
  /** The business's own rules and last-minute offers, so the page and the cloud give the same price and the same free times. */ readonly plus: LiveBookingPlus;
  /** The taxes of each place and the lower price of a long stay, so that the first price on the page is the whole price. */ readonly taxes = new Map<string, HtTax[]>(); readonly long = new Map<string, { week_bp: number; month_bp: number }>(); private nights = { week_nights: 7, month_nights: 28 };
  constructor(private call: BdCall, private h: BdHost, readonly book: LiveBooking) {
    this.plus = new LiveBookingPlus(book, () => ""); book.taxesOn.push((s, a, _start, net) => (s.way === "nights" ? stTaxes(this.taxes.get(s.place) ?? [], a, net) : [])); book.offersOn.push((s, a) => stLong(this.long.get(s.id), a.nights ?? 0, this.nights)); book.offersOn.push((s, a) => { const bp = s.way === "nights" && !a.code && !this.coded ? this.again.get(s.place) : 0; return bp ? { tag: "again", bp } : null; });
  }
  draw(): void { this.h.after(); }
  private of(id: string): string { return id.slice(0, id.indexOf(".")); }
  private own(m: string, id: string): string { return id.startsWith(`${m}.`) ? id.slice(m.length + 1) : id; }
  /** An ask as the cloud knows it: its own ids, without the business in front. */
  private bare(m: string, a: Partial<BkAsk>): Partial<BkAsk> { return { ...a, ...(a.session ? { session: this.own(m, a.session) } : {}), ...(a.prefer ? { prefer: this.own(m, a.prefer) } : {}) }; }
  private async ask(m: string, op: string, a: Record<string, unknown> = {}, quiet = false): Promise<BdAnswer | null> {
    try { const r = await this.call(m, op, a); if (r.ok) return r; if (!quiet) this.h.refused(r.why ?? ""); return null; } catch { if (!quiet) this.h.refused("offline"); return null; }
  }
  /** Which questions before a visit have an answer; the words themselves are only with the business. */ readonly answered = new Map<string, ReadonlySet<number>>();
  /** What a business has and what is taken now, with the person's own bookings there. False when it could not be asked: what was shown before stays. */
  async open(m: string): Promise<boolean> {
    const [x, mine] = await Promise.all([this.ask(m, "look", {}, true), this.ask(m, "mine", {}, true)]); if (!x || !mine) return false; const L = x as unknown as BdLook, p = (id: string): string => `${m}.${id}`, own = mine["bookings"] as (Bk & { shared?: BdPart[]; reviewed?: boolean; deposit?: BdKeep; rooms?: BdRoom[]; talk?: BdTalk })[]; for (const b of own) this.rooms.set(b.id, b.rooms ?? []); for (const b of own) if (b.talk) this.talks.set(b.id, b.talk); for (const b of own) this.answered.set(b.id, new Set((b as { answered?: number[] }).answered ?? [])); for (const b of own) if (b.deposit) this.keeps.set(b.id, b.deposit); else this.keeps.delete(b.id); for (const s of L.services) this.asked_keep.set(p(s.id), L.more?.deposits?.[s.id] ?? 0); this.passes.set(m, (mine["passes"] ?? []) as never); this.questions.set(m, (mine["asks"] ?? []) as BdAsk[]);
    const others = L.sessions.filter((s) => s.taken).map((s): Bk => ({ id: p(`t-${s.id}`), service: p(s.service), units: [], session: p(s.id), seats: s.gone, from: s.from, to: s.to, guests: s.taken, customer: "", source: "own_link", quote: { lines: [], total: 0, currency: "", deposit: 0, late_fee: 0, no_show_fee: 0, rule: "flexible", free_until: null, start: s.from }, state: "confirmed", until: null, made: 0, digest: null, paid: [], back: [], owed_back: 0, cash: false, asked: null, coming: false, fee: 0, first: false, log: [], dispute: null, clash: null, ask: { guests: s.taken }, pass: null }));
    this.book.mirror(`${m}.`, {
      places: L.places.map((x) => ({ ...x, id: p(x.id) })), units: L.units.map((u) => ({ ...u, id: p(u.id), place: p(u.place) })), sessions: L.sessions.map((s) => ({ id: p(s.id), service: p(s.service), from: s.from, to: s.to, room: s.room, seats: s.seats, stopped: s.stopped })),
      services: L.services.map((s) => ({ ...s, id: p(s.id), place: p(s.place), needs: s.needs.map((n) => n.map(p)), joins: s.joins.map((n) => n.map(p)) })), busy: L.busy.map((b): BkBusy => ({ ...b, unit: p(b.unit), why: "", outside: null })),
      bookings: [...others, ...own.map(({ shared, reviewed, ...b }) => { this.at.set(b.id, m); if (reviewed) this.rated.add(b.id); if (shared?.length) this.parts.set(b.id, shared); else this.parts.delete(b.id); return { ...b, customer: this.h.me, digest: null, service: p(b.service), units: b.units.map(p), session: b.session ? p(b.session) : null, ask: { ...b.ask, ...(b.ask.session ? { session: p(b.ask.session) } : {}), ...(b.ask.prefer ? { prefer: p(b.ask.prefer) } : {}) } }; })],
    });
    for (const x of L.places) { const h = L.more?.houses?.[x.id]; if (h) this.houses.set(p(x.id), h); else this.houses.delete(p(x.id)); if (h?.regular_bp && L.more?.again?.includes(x.id)) this.again.set(p(x.id), h.regular_bp); else this.again.delete(p(x.id)); const sc = L.more?.scores?.[x.id]; if (sc) this.scores.set(p(x.id), sc); else this.scores.delete(p(x.id)); }
    for (const k of [...this.photos.keys()]) if (k.startsWith(`${m}|`)) this.photos.delete(k); for (const [k, l] of Object.entries(L.more?.photos ?? {})) this.photos.set(`${m}|${k}`, l);
    this.groups.set(m, (mine["groups"] as BdGroup[] | undefined) ?? []); this.wrongs.set(m, (mine["wrongs"] as BdWrong[] | undefined) ?? []); this.wishes.set(m, (mine["wishes"] as BdWish[] | undefined) ?? []);
    for (const x of L.places) this.taxes.set(p(x.id), L.more?.taxes?.[x.id] ?? []); for (const s of L.services) { const l = L.more?.long?.[s.id]; if (l) this.long.set(p(s.id), l); else this.long.delete(p(s.id)); } if (L.more?.nights) this.nights = L.more.nights;
    this.kinds.set(m, L.more?.passes ?? []); this.orders.set(m, (mine["orders"] as BdOrder[] | undefined) ?? []);
    for (const s of L.services) { const id = p(s.id), r = L.more?.rules[s.id], o = L.more?.last[s.id], f = L.more?.forms[s.id]; if (r) this.plus.rules.set(id, r); else this.plus.rules.delete(id); if (o) this.plus.last.set(id, o); else this.plus.last.delete(id); if (f) this.plus.forms.set(id, f); else this.plus.forms.delete(id); }
    return true;
  }
  /** Everything on LynkBooking of one kind (or of every kind), as listings for ts/src/bookfind.ts, with what each business has and what is taken. Only businesses whose identity check is done
   *  are in the answer. Null when it could not be asked: what was found before stays. A business that does not answer is left out and never shown as free. */
  async shelf(svc = ""): Promise<{ listings: BfListing[]; more: boolean } | null> {
    const r = await this.ask("", "shelf", svc ? { svc } : {}, true); if (!r) return null; const rows = r["rows"] as BdOffer[], all = [...new Set(rows.map((x) => x.business))], there = new Set<string>();
    for (let i = 0; i < all.length; i += 6) await Promise.all(all.slice(i, i + 6).map(async (m) => { if (await this.open(m)) there.add(m); }));
    for (const x of rows) if (x.page) this.pages.set(`${x.business}.${x.service}`, { page: x.page, by: x.name });
    const twin = (x: BdOffer): boolean => rows.some((y) => y !== x && y.business === x.business && y.svc === x.svc);
    return { more: !!r["more"], listings: rows.filter((x) => there.has(x.business)).map((x): BfListing => ({ id: x.listing.replace("/", "."), svc: x.svc, service: `${x.business}.${x.service}`, name: twin(x) ? `${x.name} · ${x.what}` : x.name, handle: x.handle, metres: null, stars: x.stars, source: "direct", checked: true, needs: x.needs, ...(x.at ? { at: x.at } : {}), ...(x.rough ? { rough: true } : {}) })) };
  }
  /** What a page found, by kind ("" is every kind): there, being asked, or not reached. */ sought = new Map<string, "asking" | "here" | "lost">(); more = false; private asks = 0;
  /** Looks on LynkBooking and puts what it finds into the page's list. What was found before shows meanwhile; only the newest look changes the page. */
  async seek(svc: string, into: BfListing[]): Promise<void> {
    if (this.sought.get(svc) === "asking") return; const had = this.sought.get(svc) === "here", n = ++this.asks; this.sought.set(svc, "asking"); this.h.after(); const r = await this.shelf(svc);
    if (r) { const rest = svc ? into.filter((l) => l.svc !== svc) : []; into.splice(0, into.length, ...rest, ...r.listings); if (n === this.asks) this.more = r.more; }
    this.sought.set(svc, r || had ? "here" : "lost"); if (!r && had) this.h.refused("offline"); this.h.after();
  }
  /** One step the cloud decides. The copy is asked anew after it, whether it said yes or no: somebody else may have been faster. */
  private async step(m: string, op: string, a: Record<string, unknown>): Promise<BdAnswer | null> {
    if (this.busy) return null; this.busy = true; this.h.after(); const r = await this.ask(m, op, a); if (r?.["code"] && r["id"]) this.h.code(r["id"] as string, r["code"] as string); await this.open(m); this.busy = false; this.h.after(); return r;
  }
  /** Held while the person pays. The same try sent again after a bad connection is one place, never two. */
  async hold(service: string, a: BkAsk, source: "own_link" | "lynkbooking" = "lynkbooking"): Promise<string | null> {
    const m = this.of(service), k = JSON.stringify([service, a]), key = this.keys.get(k) ?? (this.h.key ?? bdKey)(); this.keys.set(k, key); const r = await this.step(m, "hold", { service: this.own(m, service), ask: this.bare(m, a), source, key }); if (r) this.keys.delete(k); return r ? (r["id"] as string) : null;
  }
  /** A step on the person's own booking: book, cancel, change, coming, self_in, dispute, pass_on. */
  async own_step(op: "book" | "cancel" | "change" | "coming" | "self_in" | "dispute" | "pass_on", booking: string, a: Record<string, unknown> = {}): Promise<BdAnswer | null> { const m = this.at.get(booking); return m ? this.step(m, op, { ...a, ...(a["ask"] ? { ask: this.bare(m, a["ask"] as Partial<BkAsk>) } : {}), booking }) : null; }
  /** How it is paid: the whole or the deposit by this person, or shared by n (1 is somebody else). The code of LynkCart's page, or null after it was said why not. */
  async pay(booking: string, how: { deposit?: boolean; share?: number } = {}): Promise<{ code: string; until: number; parts: BdPart[] } | null> { const m = this.at.get(booking), r = m ? await this.step(m, how.share ? "share" : "pay", { booking, ...(how.share ? { n: how.share } : { deposit: !!how.deposit }) }) : null; return r ? { code: r["pay"] as string, until: r["until"] as number, parts: r["parts"] as BdPart[] } : null; }
  /** What the business of a service sells on its own page. */
  kindsFor(service: string): BpKind[] { return this.kinds.get(this.of(service)) ?? []; }
  /** A pass or a gift, bought: LynkCart's page for paying it, and a gift's code. Nothing is worth anything before the provider confirmed. */
  async buy(service: string, what: { kind: string } | { gift: number }): Promise<{ pay: string; amount: number; code: string | null } | null> {
    const m = this.of(service), k = "kind" in what ? this.kindsFor(service).find((x) => x.id === what.kind) : undefined, r = await this.step(m, "kind" in what ? "pass_buy" : "gift_buy", "kind" in what ? { kind: what.kind } : { amount: what.gift });
    return r ? { pay: r["pay"] as string, amount: "gift" in what ? what.gift : k?.price ?? 0, code: (r["gift_code"] as string | undefined) ?? null } : null;
  }
  /** Booking for work, asked of the cloud: which companies, and what they said. Read once and again after each question. */
  async work(call: (op: string, a: Record<string, unknown>) => Promise<BdAnswer>): Promise<{ companies: () => { id: string; name: string }[]; state: (b: string) => "asked" | "approved" | "refused" | undefined; ask: (c: string, b: string, why: string) => Promise<BdAnswer> }> {
    let co: { id: string; name: string }[] = [], trips: Record<string, "asked" | "approved" | "refused"> = {}; const read = async (): Promise<void> => { const r = await call("mine", {}); if (r.ok) { co = r["companies"] as typeof co; trips = r["trips"] as typeof trips; } };
    await read(); return { companies: () => co, state: (b) => trips[b], ask: async (company, booking, why) => { const r = await call("ask", { company, booking, why }); if (r.ok) await read(); return r; } };
  }
  passesFor(b: Bk): { id: string; name: string; left: number }[] { const m = this.at.get(b.id); return m ? (this.passes.get(m) ?? []).filter((x) => x.services.includes(this.own(m, b.service)) && b.from < x.until) : []; }
  reviewed(booking: string): boolean { return this.rated.has(booking); }
  /** A pass, a gift's code, or stars for a visit: use_pass, use_gift, review. What a gift has over comes back as a new code, given once. */
  async extra(op: "use_pass" | "use_gift" | "review" | "answers", booking: string, a: Record<string, unknown>): Promise<BdAnswer | null> { const m = this.at.get(booking); return m ? this.step(m, op, { ...a, booking }) : null; }
  private words = new Map<string, BdSaid[]>();
  /** What guests say about a service: asked once when its page opens, and shown when it is there. */
  said(service: string): BdSaid[] { const had = this.words.get(service); if (had) return had; this.words.set(service, []); const m = this.of(service); void this.ask(m, "said", { service: this.own(m, service) }, true).then((r) => { if (!r) { this.words.delete(service); return; } const l = r["said"] as BdSaid[]; this.words.set(service, l); if (l.length) this.h.after(); }); return []; }
  async saidBad(service: string, key: string): Promise<boolean> { return !!(await this.ask(this.of(service), "said_bad", { key })); }
  async wait(service: string, a: BkAsk): Promise<boolean> { const m = this.of(service); return !!(await this.step(m, "wait", { service: this.own(m, service), ask: this.bare(m, a) })); }
  /** After the payment partner's page: the cloud says whether it is booked. */
  async paid(booking: string): Promise<Bk | undefined> { const m = this.at.get(booking); if (m) await this.open(m); this.h.after(); return this.book.get(booking); }
}
