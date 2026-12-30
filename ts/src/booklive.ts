/** LynkBooking's engine (section 8; BOOKING UPDATE, master blueprint 64): places, units, services and sessions, what is free, the full
 *  price, holding, booking, paying or paying at the place, cancelling, no-shows, the waiting list, the door, passing a ticket on and
 *  bookings made without a network, on catalog/bookings.v1.json. It brings in no other service. Times are whole seconds (UTC) and a
 *  place keeps its own time zone, so a day with a clock change is worked out right. Money is whole minor units. Customers are only
 *  references, and a ticket's code is kept only as a digest. */
import { BOOKINGS } from "./bookings.generated.js";

const R = BOOKINGS, BK_DAY_S = 86400;
export type BkWay = (typeof R.ways)[number];
export type BkKind = (typeof R.way_kinds)[BkWay][number];
export type BkState = (typeof R.states)[number];
export type BkSource = (typeof R.sources)[number];
export type BkGroup = (typeof R.groups.kinds)[number];
export type BkRule = "flexible" | "standard" | "fixed";
export type BkDoor = (typeof R.door.answers)[number];
export interface BkRes { ok: boolean; why?: string; id?: string }
export interface BkPlace { id: string; name: string; zone: string }
/** hours: for each weekday (0 is Monday) the open stretches in minutes of the place's own day; an empty list is a day off. */
export interface BkUnit { id: string; place: string; name: string; kind: (typeof R.unit_kinds)[number]; fits: number; hours: readonly (readonly (readonly [number, number])[])[] | null; stopped: boolean }
export interface BkSeason { from: string; to: string; days: readonly number[] | null; minutes: readonly [number, number] | null; bp: number }
const bkAddsOk = (l: readonly BkAdd[]): boolean => l.length <= 30 && new Set(l.map((x) => x.kind)).size === l.length && !l.some((x) => Object.keys(x).length !== 5 || !x.kind.trim() || x.kind === "thanks" || !x.name.trim() || !bkWhole(x.price) || !["guest", "order", "night"].includes(x.per) || !bkWhole(x.most) || x.most < 1 || x.most > 99);
export interface BkService {
  adds?: readonly BkAdd[];
  id: string; place: string; name: string; way: BkWay; kind: BkKind; per: (typeof R.per)[number]; price: number; currency: string;
  /** Length in minutes, and the time kept free before and after it. */ minutes: number; before: number; after: number; step: number;
  /** Each need takes one unit of its list, all of them or none (a person, a room and a machine). */ needs: readonly (readonly string[])[];
  /** Units that can be put together, such as two tables. */ joins: readonly (readonly string[])[];
  rule: BkRule; /** Shares of the price, shown before booking. */ late_bp: number; no_show_bp: number; deposit_bp: number;
  cash: boolean; approve: boolean; long_hold_s: number; per_person: number | null; groups: Partial<Record<BkGroup, number>>; seasons: readonly BkSeason[]; codes: Readonly<Record<string, number>>;
  /** For nights: when a room can be entered and must be left, in minutes of the day. */ enter: number; leave: number;
  /** Where customers find it on LynkBooking (catalog/booking-find.v1.json services and needs); without it, it is found nowhere. */ listed?: { svc: string; needs: string[] };
}
export interface BkSession { id: string; service: string; from: number; to: number; room: number; seats: readonly string[] | null; stopped: boolean }
export interface BkAsk { start?: number; date?: string; nights?: number; minutes?: number; session?: string; seats?: readonly string[]; guests: number; groups?: Partial<Record<BkGroup, number>>; prefer?: string; code?: string; /** The ages of the children among the guests, for taxes that leave them out. */ young?: readonly number[]; /** The agent who holds rooms here. */ agent?: string; /** What the customer adds, at the business's own prices. */ adds?: readonly { kind: string; n: number }[] }
/** Something a business sells with a booking: a breakfast, a photo, a child seat. */
export interface BkAdd { kind: string; name: string; price: number; per: "guest" | "order" | "night"; most: number }
export interface BkQuote { lines: { what: "price" | "night" | "guest" | "code" | "offer" | "tax" | "add"; n: number; each: number; amount: number; tag: string }[]; total: number; /** Of the total: what the customer added. */ adds?: number; currency: string; deposit: number; late_fee: number; no_show_fee: number; rule: BkRule; free_until: number | null; start: number }
export interface Bk {
  /** Something extra afterwards, asked for and perhaps paid. */ tip?: { amount: number; paid: boolean };
  id: string; service: string; units: string[]; session: string | null; seats: string[]; from: number; to: number; guests: number; customer: string; source: BkSource; quote: BkQuote; state: BkState;
  until: number | null; made: number; digest: string | null; paid: { amount: number; ref: string; t: number }[]; back: { amount: number; ref: string; t: number }[]; owed_back: number; cash: boolean;
  asked: number | null; coming: boolean; fee: number; first: boolean; log: { t: number; what: string; by: string }[]; dispute: { t: number; settled: null | "kept" | "given_back"; by: string | null } | null; clash: string | null; ask: BkAsk; /** Paid with a use of a pass: no money ever goes back for it, the use does (ts/src/bookplus.ts). */ pass: string | null;
  /** Who sleeps there, for the house and the guest only. */ who?: string; /** A room of a group: the group has its own price. */ group?: string; /** Nothing is paid today: when it is due, as the cloud said it. */ later?: number | true;  /** The business said yes to it before it was booked. */ yes?: boolean;
}
export interface BkWait { id: string; service: string; ask: BkAsk; customer: string; t: number; offer: { booking: string; until: number } | null; ended: "booked" | "left" | null }
export interface BkBusy { unit: string; from: number; to: number; why: string; outside: string | null }
export interface BkDoors { /** A new ticket code, made where codes are made. */ code: () => string; digest: (code: string) => string }

const bkRefuse = (why: string): BkRes => ({ ok: false, why });
const bkWhole = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
/** A share of an amount in basis points, rounded half up once. */
export const bkShare = (amount: number, bp: number): number => Math.floor((amount * bp + 5000) / 10000);

// ---- a place's own clock
const FMT = new Map<string, Intl.DateTimeFormat>();
/** A date formatter is dear to make and used for hundreds of days on one page: each is made once. */
export function bkFormat(locale: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat { const k = `${locale}|${JSON.stringify(o)}`; let f = FMT.get(k); if (!f) FMT.set(k, f = new Intl.DateTimeFormat(locale, o)); return f; }
const OFFSETS = new Map<string, number>();
/** The offset of a zone from UTC in seconds at a moment. Clocks change on a quarter of an hour, so one answer holds for all of it. */
export function bkOffset(t: number, zone: string): number {
  const q = `${zone}|${Math.floor(t / 900)}`, had = OFFSETS.get(q); if (had !== undefined) return had; const v = offsetAt(Math.floor(t / 900) * 900, zone); if (OFFSETS.size > 20_000) OFFSETS.clear(); OFFSETS.set(q, v); return v;
}
function offsetAt(t: number, zone: string): number {
  let f = FMT.get(zone);
  if (!f) FMT.set(zone, f = new Intl.DateTimeFormat("en-US-u-nu-latn", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }));
  const p = Object.fromEntries(f.formatToParts(new Date(t * 1000)).map((x) => [x.type, Number(x.value)])) as Record<string, number>;
  return Date.UTC(p["year"]!, p["month"]! - 1, p["day"]!, p["hour"]!, p["minute"]!, p["second"]!) / 1000 - t;
}
export const bkDate = (t: number, zone: string): string => new Date((t + bkOffset(t, zone)) * 1000).toISOString().slice(0, 10);
export const bkMinute = (t: number, zone: string): number => { const l = t + bkOffset(t, zone); return Math.floor((((l % BK_DAY_S) + BK_DAY_S) % BK_DAY_S) / 60); };
export const bkDay = (date: string, plus: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + plus * BK_DAY_S * 1000).toISOString().slice(0, 10);
/** 0 is Monday. */
export const bkWeekday = (date: string): number => (Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000) + 3) % 7;
/** The moment of a minute of a day in a zone. A minute the clock jumps over is moved on by the jump; one that comes twice is the first. */
export function bkAt(date: string, minute: number, zone: string): number {
  const l = Date.parse(`${date}T00:00:00Z`) / 1000 + minute * 60, a = l - bkOffset(l - BK_DAY_S, zone), b = l - bkOffset(l + BK_DAY_S, zone);
  const good = [a, b].filter((t) => t + bkOffset(t, zone) === l);
  return good.length ? Math.min(...good) : l - bkOffset(l - BK_DAY_S, zone);
}
const goodDate = (d: string): boolean => /^\d{4}-\d\d-\d\d$/.test(d) && bkDay(d, 0) === d;

/** What changes about a booking. */ export type BkOther = Partial<BkAsk> & { service?: string };
export class LiveBooking {
  places: BkPlace[] = []; units: BkUnit[] = []; services: BkService[] = []; sessions: BkSession[] = []; busy: BkBusy[] = []; bookings: Bk[] = []; waits: BkWait[] = [];
  /** Tickets passed on or replaced: their codes stop at once. */
  private old = new Set<string>(); private n = 0;
  /** More rules a service may have, such as the shortest stay (ts/src/bookplus.ts): the reason it cannot be booked, or null. */
  guards: ((s: BkService, a: BkAsk, from: number, to: number, but: string) => string | null)[] = [];
  /** Offers shown before booking, as a share taken off the price, each with its own line. */
  offersOn: ((s: BkService, a: BkAsk, start: number) => { tag: string; bp: number } | null)[] = [];
  /** Taxes and set fees that belong in the first price shown, each with its own line (ts/src/hotellive.ts). `net` is the price of each night. */
  taxesOn: ((s: BkService, a: BkAsk, start: number, net: readonly { date: string; amount: number }[]) => { tag: string; n: number; each: number; amount: number }[])[] = [];
  constructor(public people: readonly { id: string; role: string }[], public now: () => number, private doors: BkDoors) {}

  private may(who: string, what: keyof typeof R.roles): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && (R.roles[what] as readonly string[]).includes(r); }
  private id(p: string): string { return `${p}${++this.n}`; }
  /** Several practice clouds on one page never give the same id. */
  startAt(n: number): void { this.n = Math.max(this.n, n); }
  place(id: string): BkPlace | undefined { return this.places.find((x) => x.id === id); }
  unit(id: string): BkUnit | undefined { return this.unitAt.get(id); }
  service(id: string): BkService | undefined { return this.services.find((x) => x.id === id); }
  session(id: string): BkSession | undefined { return this.sessions.find((x) => x.id === id); }
  get(id: string): Bk | undefined { return this.bookAt.get(id); }
  zone(s: BkService): string { return this.place(s.place)!.zone; }

  // ---- a page's copy of what the cloud said (ts/src/bookcloud.ts): for showing free times and prices with the same rules; the cloud alone decides
  /** Puts one business's part in the place of what was here from it. `mark` stands before each of its ids, so that several businesses stay apart. */
  mirror(mark: string, x: { places: readonly BkPlace[]; units: readonly BkUnit[]; services: readonly BkService[]; sessions: readonly BkSession[]; busy: readonly BkBusy[]; bookings: readonly Bk[] }): void {
    const other = (id: string): boolean => !id.startsWith(mark), theirs = new Set(this.services.filter((s) => !other(s.id)).map((s) => s.id));
    this.places = [...this.places.filter((p) => other(p.id)), ...x.places]; this.units = [...this.units.filter((u) => other(u.id)), ...x.units]; this.services = [...this.services.filter((s) => other(s.id)), ...x.services]; this.sessions = [...this.sessions.filter((s) => other(s.id)), ...x.sessions];
    this.busy = [...this.busy.filter((b) => other(b.unit)), ...x.busy]; this.bookings = [...this.bookings.filter((b) => !theirs.has(b.service) && other(b.service)), ...x.bookings]; this.unitAt.clear(); this.bookAt.clear(); this.byUnit.clear(); for (const u of this.units) this.unitAt.set(u.id, u); for (const b of this.bookings) this.index(b);
  }

  /** A desk's whole copy of its own business (ts/src/deskcloud.ts): it goes on by itself without internet. What this desk is selling at this moment stays. */
  whole(x: { n: number; places: BkPlace[]; units: BkUnit[]; services: BkService[]; sessions: BkSession[]; busy: BkBusy[]; bookings: Bk[]; waits: BkWait[]; old: string[] }, stay: readonly string[] = []): void {
    const mine = this.bookings.filter((b) => stay.includes(b.id)); this.mirror("", { ...x, bookings: [...x.bookings, ...mine] }); this.waits = x.waits; this.old = new Set(x.old); this.n = Math.max(this.n, x.n); this.news = [];
  }

  // ---- setting up
  addPlace(name: string, zone: string, by: string): BkRes {
    if (!this.may(by, "set_up")) return bkRefuse("not_allowed");
    if (!name.trim()) return bkRefuse("name");
    try { bkOffset(0, zone); } catch { return bkRefuse("zone"); }
    const id = this.id("pl"); this.places.push({ id, name: name.trim(), zone }); return { ok: true, id };
  }
  addUnit(x: { place: string; name: string; kind: BkUnit["kind"]; fits?: number; hours?: BkUnit["hours"]; by: string }): BkRes {
    if (!this.may(x.by, "set_up")) return bkRefuse("not_allowed");
    if (!this.place(x.place)) return bkRefuse("no_place");
    const fits = x.fits ?? 1, hours = x.hours ?? null;
    if (!x.name.trim()) return bkRefuse("name");
    if (!bkWhole(fits) || fits < 1) return bkRefuse("fits");
    if (hours && (hours.length !== 7 || hours.some((d) => d.some(([a, b], i) => !bkWhole(a) || !bkWhole(b) || a >= b || b > 2880 || (i > 0 && a < d[i - 1]![1]))))) return bkRefuse("hours");
    const id = this.id("un"), u: BkUnit = { id, place: x.place, name: x.name.trim(), kind: x.kind, fits, hours, stopped: false }; this.units.push(u); this.unitAt.set(id, u); return { ok: true, id };
  }
  addService(x: Partial<Omit<BkService, "id">> & Pick<BkService, "place" | "name" | "way" | "kind" | "price" | "currency"> & { by: string }): BkRes {
    if (!this.may(x.by, "set_up")) return bkRefuse("not_allowed");
    if (!this.place(x.place)) return bkRefuse("no_place");
    if (!(R.way_kinds[x.way] as readonly string[]).includes(x.kind)) return bkRefuse("kind");
    if (!x.name.trim()) return bkRefuse("name");
    const s: BkService = { id: "", place: x.place, name: x.name.trim(), way: x.way, kind: x.kind, per: x.per ?? (x.way === "nights" ? "night" : x.way === "seats" || x.way === "tickets" || x.way === "class" ? "guest" : "booking"), price: x.price, currency: x.currency,
      minutes: x.minutes ?? 60, before: x.before ?? 0, after: x.after ?? 0, step: x.step ?? 15, needs: x.needs ?? [], joins: x.joins ?? [], rule: x.rule ?? "flexible", late_bp: x.late_bp ?? 0, no_show_bp: x.no_show_bp ?? 0, deposit_bp: x.deposit_bp ?? 0,
      cash: x.cash ?? true, approve: x.approve ?? false, long_hold_s: x.long_hold_s ?? 0, per_person: x.per_person ?? null, groups: x.groups ?? {}, seasons: x.seasons ?? [], codes: x.codes ?? {}, enter: x.enter ?? 900, leave: x.leave ?? 660, adds: x.adds ?? [] };
    if (![s.price, s.minutes, s.before, s.after, s.step].every(bkWhole) || s.step < 5 || s.minutes < 5) return bkRefuse("not_whole");
    const bps = [s.late_bp, s.no_show_bp, s.deposit_bp, ...Object.values(s.codes)];
    if (bps.some((b) => !bkWhole(b) || b > 10000) || [...Object.values(s.groups), ...s.seasons.map((y) => y.bp)].some((b) => !bkWhole(b!) || b! > 100000)) return bkRefuse("share");
    if (!bkAddsOk(s.adds!)) return bkRefuse("adds");
    if (s.seasons.some((y) => !goodDate(y.from) || !goodDate(y.to) || y.to < y.from)) return bkRefuse("season");
    if (s.long_hold_s > R.hold.ask_max_s || (s.per_person !== null && (s.per_person < 1 || s.per_person > R.fair.per_person_max))) return bkRefuse("limit");
    if (s.needs.some((n) => !n.length || n.some((u) => this.unit(u)?.place !== s.place)) || s.joins.some((j) => j.length < 2 || j.some((u) => !s.needs.some((n) => n.includes(u))))) return bkRefuse("units");
    if (["time", "nights", "table", "thing"].includes(s.way) && !s.needs.length) return bkRefuse("units");
    s.id = this.id("sv"); this.services.push(s); return { ok: true, id: s.id };
  }
  /** Puts a service where customers look for it, or takes it off again; bookings already made stay. */
  offer(service: string, svc: string | null, needs: readonly string[], by: string): BkRes {
    const s = this.service(service); if (!this.may(by, "set_up")) return bkRefuse("not_allowed"); if (!s) return bkRefuse("no_service");
    if (svc === null) delete s.listed; else s.listed = { svc, needs: [...needs] }; return { ok: true };
  }
  /** One departure, showing or class: a set number of places, or named seats. */
  /** What the business sells with this service. What was booked before keeps what it has and its price. */
  setAdds(service: string, adds: readonly BkAdd[], by: string): BkRes { if (!this.may(by, "set_up")) return bkRefuse("not_allowed"); const s = this.service(service); if (!s) return bkRefuse("no_service"); if (!bkAddsOk(adds)) return bkRefuse("adds"); s.adds = adds; return { ok: true }; }
  addSession(x: { service: string; from: number; minutes?: number; room?: number; seats?: readonly string[]; by: string }): BkRes {
    const s = this.service(x.service);
    if (!this.may(x.by, "set_up")) return bkRefuse("not_allowed");
    if (!s || !["seats", "tickets", "class"].includes(s.way)) return bkRefuse("no_service");
    const seats = x.seats ? [...x.seats] : null, room = seats ? seats.length : x.room ?? 0;
    if (s.way === "seats" && !seats || seats && new Set(seats).size !== seats.length || !bkWhole(room) || room < 1) return bkRefuse("seats");
    if (!bkWhole(x.from) || x.from <= this.now()) return bkRefuse("time");
    const id = this.id("ss"); this.sessions.push({ id, service: s.id, from: x.from, to: x.from + (x.minutes ?? s.minutes) * 60, room, seats, stopped: false }); return { ok: true, id };
  }
  /** Time a unit is not free: a break, a day off, or a time taken in another calendar (`outside` names it, once). */
  block(x: { unit: string; from: number; to: number; why: string; outside?: string; by: string }): BkRes & { clash?: string[] } {
    if (!this.may(x.by, "desk")) return bkRefuse("not_allowed");
    if (!this.unit(x.unit)) return bkRefuse("no_unit");
    if (!bkWhole(x.from) || !bkWhole(x.to) || x.to <= x.from) return bkRefuse("time");
    if (x.outside && this.busy.some((b) => b.outside === x.outside)) return { ok: true };
    this.busy.push({ unit: x.unit, from: x.from, to: x.to, why: x.why, outside: x.outside ?? null });
    return { ok: true, clash: this.bookings.filter((b) => this.live(b) && b.units.includes(x.unit) && b.from < x.to && b.to > x.from).map((b) => b.id) };   // a booking already made is never dropped: a person moves it
  }

  // ---- what is free
  /** Which bookings ever took a unit, so a house with hundreds of rooms stays fast. A booking that moved on is skipped by its own units. */
  private byUnit = new Map<string, Bk[]>(); private unitAt = new Map<string, BkUnit>(); private bookAt = new Map<string, Bk>();
  private index(b: Bk): void { this.bookAt.set(b.id, b); for (const u of b.units) { const l = this.byUnit.get(u); if (!l) this.byUnit.set(u, [b]); else if (!l.includes(b)) l.push(b); } }
  private live(b: Bk): boolean { return b.state === "confirmed" || b.state === "checked_in" || b.state === "asked" || (b.state === "held" && b.until! > this.now()); }
  private kept(b: Bk): [number, number] { const s = this.service(b.service)!; return [b.from - s.before * 60, b.to + s.after * 60]; }
  /** Whether the unit is open for the whole stretch and nothing else has it. */
  unitFree(u: BkUnit, from: number, to: number, but = ""): boolean {
    if (u.stopped) return false;
    if (this.busy.some((b) => b.unit === u.id && b.from < to && b.to > from)) return false;
    return !(this.byUnit.get(u.id) ?? []).some((b) => { if (b.id === but || b.clash || !b.units.includes(u.id) || !this.live(b)) return false; const [a, z] = this.kept(b); return a < to && z > from; });
  }
  private openFor(u: BkUnit, from: number, to: number): boolean {
    if (!u.hours) return true;
    const zone = this.place(u.place)!.zone, day = bkDate(from, zone);
    return [bkDay(day, -1), day].some((d) => u.hours![bkWeekday(d)]!.some(([a, b]) => bkAt(d, a, zone) <= from && bkAt(d, b, zone) >= to));
  }
  /** One unit for every need, or units put together for one, all of them or none. The smallest that fits is taken first. */
  private give(s: BkService, from: number, to: number, guests: number, prefer = "", but = ""): string[] | null {
    const a = from - s.before * 60, z = to + s.after * 60;
    const ok = (id: string): boolean => { const u = this.unit(id)!; return (s.way === "nights" || this.openFor(u, from, to)) && this.unitFree(u, a, z, but); };
    const wants = s.way === "table" || s.way === "nights" || s.way === "thing";
    const choices = s.needs.map((need, i) => {
      const big = i === 0 && wants, singles = need.filter((id) => (!big || this.unit(id)!.fits >= guests) && ok(id)).map((id) => [id]);
      const pairs = big && !singles.length ? s.joins.filter((j) => j.every((id) => need.includes(id)) && j.reduce((n, id) => n + this.unit(id)!.fits, 0) >= guests && j.every(ok)).map((j) => [...j]) : [];
      const size = (g: string[]): number => g.reduce((n, id) => n + this.unit(id)!.fits, 0);
      return [...singles, ...pairs].sort((p, q) => Number(q.includes(prefer)) - Number(p.includes(prefer)) || (big ? size(p) - size(q) : 0) || p.length - q.length);
    });
    if (prefer && s.needs.some((n) => n.includes(prefer)) && !choices.some((c) => c[0]?.includes(prefer))) return null;      // "my person" means that person
    const pick = (i: number, taken: string[]): string[] | null => {
      if (i === choices.length) return taken;
      for (const c of choices[i]!) if (!c.some((id) => taken.includes(id))) { const r = pick(i + 1, [...taken, ...c]); if (r) return r; }
      return null;
    };
    return pick(0, []);
  }
  /** The start times of a day that are free now, for a time, a table or a thing. Past times are never offered. */
  free(service: string, date: string, guests: number, x: { minutes?: number; prefer?: string } = {}): number[] {
    const s = this.service(service);
    if (!s || !["time", "table", "thing"].includes(s.way) || !goodDate(date) || !bkWhole(guests) || guests < 1) return [];
    const zone = this.zone(s), len = (x.minutes ?? s.minutes) * 60, out: number[] = [];
    let last = -1;
    for (let m = 0; m < 1440; m += s.step) { const t = bkAt(date, m, zone); if (t > last && t > this.now() && this.give(s, t, t + len, guests, x.prefer)) out.push(t); last = Math.max(last, t); }
    return out;
  }
  /** Seats or places left in a session. */
  left(session: string, but = ""): { room: number; seats: string[] } {
    const x = this.session(session);
    if (!x) return { room: 0, seats: [] };
    const on = this.bookings.filter((b) => b.session === session && b.id !== but && !b.clash && this.live(b)), taken = new Set(on.flatMap((b) => b.seats));
    return { room: x.stopped ? 0 : x.room - on.reduce((n, b) => n + b.guests, 0), seats: x.stopped ? [] : (x.seats ?? []).filter((y) => !taken.has(y)) };
  }

  // ---- the full price, before anything is held
  private rate(s: BkService, date: string, minute: number): number {
    const y = s.seasons.find((q) => q.from <= date && date <= q.to && (!q.days || q.days.includes(bkWeekday(date))) && (!q.minutes || (q.minutes[0] <= minute && minute < q.minutes[1])));
    return y ? bkShare(s.price, y.bp) : s.price;
  }
  private when(s: BkService, a: BkAsk): [number, number] | string {
    if (s.way === "nights") {
      if (!a.date || !goodDate(a.date) || !a.nights || !bkWhole(a.nights) || a.nights < 1 || a.nights > 365) return "nights";
      return [bkAt(a.date, s.enter, this.zone(s)), bkAt(bkDay(a.date, a.nights), s.leave, this.zone(s))];
    }
    if (["seats", "tickets", "class"].includes(s.way)) { const x = this.session(a.session ?? ""); return x && x.service === s.id ? [x.from, x.to] : "no_session"; }
    const len = a.minutes ?? s.minutes;
    if (!a.start || !bkWhole(a.start) || !bkWhole(len) || len < 5 || (a.minutes !== undefined && s.per !== "hour" && a.minutes !== s.minutes)) return "time";
    return [a.start, a.start + len * 60];
  }
  quote(service: string, a: BkAsk): BkQuote | string {
    const s = this.service(service);
    if (!s) return "no_service";
    if (!bkWhole(a.guests) || a.guests < 1) return "guests";
    const w = this.when(s, a);
    if (typeof w === "string") return w;
    const zone = this.zone(s), date = bkDate(w[0], zone), minute = bkMinute(w[0], zone), lines: BkQuote["lines"] = [];
    const grouped = Object.entries(a.groups ?? {}) as [BkGroup, number][];
    if (grouped.some(([g, n]) => !bkWhole(n) || s.groups[g] === undefined) || grouped.reduce((n, [, k]) => n + k, 0) > a.guests) return "groups";
    const add = (what: BkQuote["lines"][number]["what"], n: number, each: number, tag: string): void => { if (n) lines.push({ what, n, each, amount: n * each, tag }); };
    if (s.per === "night") for (let i = 0; i < (a.nights ?? 0); i++) { const d = bkDay(a.date!, i); add("night", 1, this.rate(s, d, s.enter), d); }
    else {
      const r = this.rate(s, date, minute);
      if (s.per === "guest") { add("guest", a.guests - grouped.reduce((n, [, k]) => n + k, 0), r, ""); for (const [g, n] of grouped) add("guest", n, bkShare(r, s.groups[g]!), g); }
      else if (s.per === "hour") { const m = a.minutes ?? s.minutes; lines.push({ what: "price", n: m, each: r, amount: Math.floor((r * m + 30) / 60), tag: "" }); }
      else add("price", 1, r, "");
    }
    let total = lines.reduce((n, l) => n + l.amount, 0);
    for (const f of this.offersOn) { const o = f(s, a, w[0]), off = o ? bkShare(total, o.bp) : 0; if (o && off) { lines.push({ what: "offer", n: 1, each: -off, amount: -off, tag: o.tag }); total -= off; } }
    if (a.code) { const bp = s.codes[a.code]; if (bp === undefined) return "code"; const off = bkShare(total, bp); lines.push({ what: "code", n: 1, each: -off, amount: -off, tag: a.code }); total -= off; }
    if (this.taxesOn.length) {
      const nights = lines.filter((l) => l.what === "night"), cut = total, all = nights.reduce((n, l) => n + l.amount, 0); let left = cut;      // what is taken off is shared over the nights, the last takes what is over
      const net = nights.map((l, i) => { const amount = i === nights.length - 1 ? left : Math.floor((l.amount * cut) / Math.max(1, all)); left -= amount; return { date: l.tag, amount }; });
      for (const f of this.taxesOn) for (const x of f(s, a, w[0], net)) { lines.push({ what: "tax", ...x }); total += x.amount; }
    }
    const more = this.addsOf(s, a); if (typeof more === "string") return more; if (!Number.isSafeInteger(more.reduce((n, x) => n + x.amount, total))) return "not_whole";
    const until = R.cancel[s.rule].free_until_s;
    return this.withAdds({ lines, total, currency: s.currency, deposit: bkShare(total, s.deposit_bp), late_fee: s.rule === "fixed" ? total : bkShare(total, s.late_bp), no_show_fee: s.rule === "fixed" ? total : bkShare(total, s.no_show_bp), rule: s.rule, free_until: until === null ? null : w[0] - until, start: w[0] }, more);
  }
  /** What the customer adds: never more than its most, for each guest at most once, and nothing twice. */
  private addsOf(s: BkService, a: BkAsk): BkQuote["lines"] | string {
    const out: BkQuote["lines"] = [], l = a.adds ?? [];
    for (const x of l) { const k = s.adds?.find((y) => y.kind === x.kind); if (!k || !bkWhole(x.n) || x.n < 1 || x.n > (k.per === "guest" ? Math.min(k.most * a.guests, 99) : k.most) || l.filter((y) => y.kind === x.kind).length > 1) return "adds"; const each = k.price * (k.per === "night" ? Math.max(1, a.nights || 1) : 1); out.push({ what: "add", n: x.n, each, amount: x.n * each, tag: k.kind }); }
    return out;
  }
  /** The price of the booking itself with what was added: it comes back in full until a day before, and is kept with a no-show. */
  private withAdds(q: BkQuote, more: BkQuote["lines"]): BkQuote {
    const n = more.reduce((m, x) => m + x.amount, 0), { adds: had = 0, ...rest } = q; return { ...rest, lines: [...q.lines.filter((x) => x.what !== "add"), ...more], total: q.total - had + n, no_show_fee: q.no_show_fee - had + n, ...(more.length ? { adds: n } : {}) };
  }

  // ---- booking
  private fit(s: BkService, a: BkAsk, customer: string, but = "", joined = false): { from: number; to: number; units: string[]; seats: string[] } | string {
    const w = this.when(s, a);
    if (typeof w === "string") return w;
    const [from, to] = w;
    if ((s.way === "nights" ? bkAt(bkDay(a.date!, 1), R.nights.until_min, this.zone(s)) : from) <= this.now() && !joined) return "past";                             // one made without a network may have begun before it is sent
    for (const g of this.guards) { const no = g(s, a, from, to, but); if (no) return no; }
    if (s.per_person !== null) { const had = this.bookings.filter((b) => b.service === s.id && b.session === (a.session ?? null) && b.customer === customer && b.id !== but && this.live(b)).reduce((n, b) => n + b.guests, 0); if (had + a.guests > s.per_person) return "per_person"; }
    if (a.session) {
      const l = this.left(a.session, but), seats = [...(a.seats ?? [])];
      if (l.room < a.guests) return "full";
      if (this.session(a.session)!.seats && (seats.length !== a.guests || new Set(seats).size !== seats.length)) return "choose_seats";
      if (seats.some((x) => !l.seats.includes(x))) return "seat_taken";
      return { from, to, units: [], seats };
    }
    const units = this.give(s, from, to, a.guests, a.prefer, but);
    return units ? { from, to, units, seats: [] } : "full";
  }
  /** Why this cannot be booked right now, or null when it can. Nothing is held. */
  can(service: string, a: BkAsk, customer = ""): string | null { const s = this.service(service), f = s ? this.fit(s, a, customer) : "no_service"; return typeof f === "string" ? f : null; }
  /** Holds the place while the customer pays: ten minutes, or longer where the business allows it. */
  hold(service: string, a: BkAsk, x: { customer: string; source: BkSource; first?: boolean; for_s?: number }): BkRes & { quote?: BkQuote } { this.sweep(); return this.take(service, a, x); }
  private take(service: string, a: BkAsk, x: { customer: string; source: BkSource; first?: boolean; for_s?: number }): BkRes & { quote?: BkQuote } {
    const s = this.service(service);
    if (!s) return bkRefuse("no_service");
    if (!x.customer.trim()) return bkRefuse("customer");
    const secs = x.for_s ?? R.hold.pay_s;
    if (!bkWhole(secs) || secs < 1 || secs > Math.max(R.hold.pay_s, s.long_hold_s)) return bkRefuse("hold_too_long");
    const q = this.quote(service, a);
    if (typeof q === "string") return bkRefuse(q);
    const f = this.fit(s, a, x.customer);
    if (typeof f === "string") return bkRefuse(f);
    const id = this.id("bk"), t = this.now();
    this.bookings.push({ id, service, units: f.units, session: a.session ?? null, seats: f.seats, from: f.from, to: f.to, guests: a.guests, customer: x.customer, source: x.source, quote: q, state: "held", until: t + secs, made: t, digest: null, paid: [], back: [], owed_back: 0, cash: false, asked: null, coming: false, fee: 0, first: x.first ?? false, log: [{ t, what: "held", by: x.customer }], dispute: null, clash: null, ask: { ...a }, pass: null }); this.index(this.bookings.at(-1)!);
    return { ok: true, id, quote: q };
  }
  /** A held place kept longer, counted from when it was first held: only where the business allows it, never past the start, and only by
   *  the person who holds it. Used while several people pay their own part. */
  keep(id: string, who: string): BkRes & { until?: number } {
    const b = this.get(id), s = b && this.service(b.service);
    if (!b || !s || b.customer !== who) return bkRefuse("not_allowed");
    if (!this.isHeld(b)) return bkRefuse("hold_over");
    b.until = Math.max(b.until!, Math.min(b.from, b.made + Math.max(R.hold.pay_s, s.long_hold_s))); b.log.push({ t: this.now(), what: "kept", by: who });
    return { ok: true, id, until: b.until };
  }
  private set(b: Bk, state: BkState, by: string): boolean { if (state === "released") this.owe(b, this.paidIn(b) - this.givenBack(b));
    if (!(R.moves[b.state] as readonly string[]).includes(state)) return false;
    b.state = state; if (state !== "held") b.until = null;
    b.log.push({ t: this.now(), what: state, by }); return true;
  }
  /** The ticket's code is given once, to the customer; only its digest stays here. */
  /** A new code for the phone in the customer's hand; the one before stops opening doors. */
  freshTicket(id: string): string | null { const b = this.get(id); return b?.state === "confirmed" ? this.ticket(b) : null; }
  private ticket(b: Bk): string { if (b.digest) this.old.add(b.digest); const c = this.doors.code(); b.digest = this.doors.digest(c); return c; }
  private isHeld(b: Bk): boolean { return b.state === "held" && b.until! > this.now(); }
  /** Paying at the place, or nothing to pay. A deposit or a business that says yes itself comes first. */
  book(id: string): BkRes & { code?: string; waits?: "deposit" | "business" } {
    const b = this.get(id);
    if (!b) return bkRefuse("no_booking");
    if (!this.isHeld(b)) return bkRefuse("hold_over");
    const s = this.service(b.service)!, need = b.quote.rule === "fixed" ? b.quote.total : b.quote.deposit;
    if (b.quote.total && !s.cash && !b.later) return bkRefuse("pay_first");
    if (need > this.paidIn(b) && !b.later) return { ok: false, why: "pay_first", waits: "deposit" };
    b.cash = b.quote.total > this.paidIn(b);
    if (s.approve && !b.yes) { this.set(b, "asked", b.customer); return { ok: true, id, waits: "business" }; }
    this.set(b, "confirmed", b.customer);
    return { ok: true, id, code: this.ticket(b) };
  }
  private owe(b: Bk, amount: number): void { b.owed_back = b.pass ? 0 : Math.max(0, amount); }
  paidIn(b: Bk): number { return b.paid.reduce((n, p) => n + p.amount, 0); }
  /** Only the provider's own answer, written by the cloud, counts as paid; the same answer twice changes nothing. A payment that comes
   *  after the hold ended keeps the place if it is still free, otherwise all of it is owed back. */
  paid(id: string, amount: number, ref: string): BkRes & { code?: string; owed_back?: number } {
    const b = this.get(id);
    if (!b) return bkRefuse("no_booking");
    if (b.paid.some((p) => p.ref === ref)) return { ok: true, id };
    if (!bkWhole(amount) || amount < 1 || !ref.trim()) return bkRefuse("not_whole");
    const s = this.service(b.service)!;
    b.paid.push({ amount, ref, t: this.now() });
    let over = this.paidIn(b) - b.quote.total;
    if (b.state === "held" || b.state === "released") {
      if (!this.isHeld(b)) {
        const f = b.back.length ? "place_gone" : this.fit(s, b.ask, b.customer, b.id);      // once money went back, the booking is over
        if (typeof f === "string") { if (b.state === "held") this.set(b, "released", "clock"); this.owe(b, this.paidIn(b) - this.givenBack(b)); return { ok: false, why: "place_gone", owed_back: b.owed_back }; }
        b.units = f.units; this.index(b); b.state = "held"; b.until = this.now() + R.hold.pay_s; b.owed_back = 0;
      }
      if (this.paidIn(b) < (b.quote.deposit && (s.cash || b.group) ? b.quote.deposit : b.quote.total)) return { ok: true, id };
      if (s.approve && !b.yes) { this.set(b, "asked", b.customer); return { ok: true, id }; }
      this.set(b, "confirmed", "provider"); if (over > 0) this.owe(b, over);
      return { ok: true, id, code: this.ticket(b) };
    }
    if (["cancelled", "no_show"].includes(b.state)) { this.owe(b, this.paidIn(b) - this.givenBack(b) - b.fee); return { ok: true, id, owed_back: b.owed_back }; }
    if (b.tip && !b.tip.paid && over === b.tip.amount) { b.tip.paid = true; over = 0; b.quote = { ...b.quote, lines: [...b.quote.lines, { what: "add", n: 1, each: amount, amount, tag: "thanks" }], total: b.quote.total + amount }; }
    if (over > 0) this.owe(b, over - this.givenBack(b));
    if (this.paidIn(b) >= b.quote.total) b.cash = false;
    return { ok: true, id };
  }
  /** Something extra for the people who did it: after the visit, once, only from the customer, and it counts only when it is paid. */
  tip(id: string, amount: number, who: string): BkRes & { ask?: number } {
    const b = this.get(id); if (!b || b.customer !== who) return bkRefuse("not_allowed"); if (b.state !== "checked_in" || this.now() < b.from || this.now() > b.to + 14 * 86400 || b.tip?.paid || this.paidIn(b) < b.quote.total) return bkRefuse("state"); if (!bkWhole(amount) || amount < 1) return bkRefuse("not_whole"); b.tip = { amount, paid: false }; return { ok: true, id, ask: amount };
  }
  private givenBack(b: Bk): number { return b.back.reduce((n, p) => n + p.amount, 0); }
  /** The provider confirmed that money went back. */
  refunded(id: string, amount: number, ref: string): BkRes {
    const b = this.get(id);
    if (!b) return bkRefuse("no_booking");
    if (b.back.some((p) => p.ref === ref)) return { ok: true };
    if (!bkWhole(amount) || amount < 1 || amount > b.owed_back) return bkRefuse("too_much");
    b.back.push({ amount, ref, t: this.now() }); b.owed_back -= amount; return { ok: true };
  }
  /** The business answers a request. */
  answer(id: string, yes: boolean, by: string): BkRes & { code?: string } {
    const b = this.get(id);
    if (!this.may(by, "desk")) return bkRefuse("not_allowed");
    if (!b || b.state !== "asked") return bkRefuse("no_booking");
    if (yes) { this.set(b, "confirmed", by); return { ok: true, id, code: this.ticket(b) }; }
    this.set(b, "cancelled", by); this.owe(b, this.paidIn(b)); this.freed(); return { ok: true, id };
  }

  // ---- changing and cancelling
  /** What a customer pays to cancel now: exactly what was shown at booking, and never after the business changed the rule. */
  /** What cancelling costs now: the booking by its own rule, and what was added only in the last day. */
  feeNow(b: Bk): number { return (b.quote.free_until !== null && this.now() <= b.quote.free_until ? 0 : b.quote.late_fee) + (this.now() > b.from - 86400 ? b.quote.adds ?? 0 : 0); }
  cancel(id: string, by: "customer" | "business", who: string): BkRes & { fee?: number; owed_back?: number } {
    const b = this.get(id);
    if (!b) return bkRefuse("no_booking");
    if (by === "business" ? !this.may(who, "desk") : who !== b.customer) return bkRefuse("not_allowed");
    if (b.state === "held") { this.set(b, "released", who); this.freed(); return { ok: true, fee: 0, owed_back: b.owed_back }; }
    if (b.state !== "confirmed" && b.state !== "asked") return bkRefuse("state");
    if (by === "customer" && b.from <= this.now()) return bkRefuse("past");
    const fee = by === "business" || b.state === "asked" ? 0 : this.feeNow(b);
    this.set(b, "cancelled", who); b.fee = Math.min(fee, b.quote.total);
    this.owe(b, this.paidIn(b) - this.givenBack(b) - b.fee);
    this.freed();
    return { ok: true, fee: b.fee, owed_back: b.owed_back };
  }
  /** A departure, a showing or a class that does not take place: nobody can take a place in it any more, and whoever had one has everything back. */
  callOff(session: string, by: string): BkRes & { told?: number; owed_back?: number } {
    const x = this.session(session); if (!this.may(by, "set_up")) return bkRefuse("not_allowed"); if (!x || x.stopped || x.to <= this.now()) return bkRefuse("state");
    x.stopped = true; const l = this.bookings.filter((b) => b.session === session && ["held", "asked", "confirmed"].includes(b.state)), told = l.filter((b) => b.state !== "held").length; let owed_back = 0; for (const b of l) owed_back += this.cancel(b.id, "business", by).owed_back ?? 0; return { ok: true, told, owed_back };
  }
  /** The ask with this change, and what it is for: another kind of room, or the same one sold another way, only at the same place; the wish for one very room ends with it. */
  private other(b: Bk, a: BkOther): [BkAsk, BkService | undefined] {
    const { service, ...x } = a, old = this.service(b.service)!, v = this.service(service || old.id), ask: BkAsk = { ...b.ask, ...x }; if (!v || v === old) return [ask, v];
    if (v.way !== "nights" || v.way !== old.way || v.place !== old.place || v.currency !== old.currency) return [ask, undefined]; if (!("prefer" in x)) delete ask.prefer; return [ask, v];
  }
  /** Another time for the same booking, while cancelling is still free or by the desk. The old place is given up only once the new one is there. */
  change(id: string, a: BkOther, who: string): BkRes & { more?: number; code?: string } {
    const b = this.get(id);
    if (!b || b.state !== "confirmed" || b.group) return bkRefuse(b ? "state" : "no_booking");   // a group has its own price and its own ways to change
    const desk = this.may(who, "desk");
    if (!desk && who !== b.customer) return bkRefuse("not_allowed");
    const [ask, s] = this.other(b, a); if (!s) return bkRefuse("service");
    if (a.adds && Object.keys(a).length === 1) {                     // only more of what is added: the price of the booking itself stays as it was
      const more = this.addsOf(s, ask); if (typeof more === "string") return bkRefuse(more); if (b.from <= this.now() || (b.ask.adds ?? []).some((x) => (a.adds!.find((y) => y.kind === x.kind)?.n ?? 0) < x.n)) return bkRefuse("too_late");
      const was = b.quote.total; b.ask = ask; b.quote = this.withAdds(b.quote, more); b.log.push({ t: this.now(), what: "changed", by: who }); this.owe(b, this.paidIn(b) - this.givenBack(b) - b.quote.total); return { ok: true, id, more: b.quote.total - was };
    }
    if (!desk && this.feeNow(b) > 0) return bkRefuse("too_late");
    const q = this.quote(s.id, ask);
    if (typeof q === "string") return bkRefuse(q);
    const f = this.fit(s, ask, b.customer, b.id);
    if (typeof f === "string") return bkRefuse(f);
    const was = b.quote.total; Object.assign(b, { service: s.id, cash: b.cash && s.cash, ask, from: f.from, to: f.to, units: f.units, seats: f.seats, session: ask.session ?? null, guests: ask.guests, quote: q, asked: null, coming: false }); this.index(b);
    b.log.push({ t: this.now(), what: "changed", by: who });
    this.owe(b, this.paidIn(b) - this.givenBack(b) - q.total);
    this.freed();
    return { ok: true, id, more: q.total - was, code: this.ticket(b) };
  }
  /** What the same booking would cost at another time, its own place counted as free; or why it does not work. Nothing changes. */
  canMove(id: string, a: BkOther): BkQuote | string { const b = this.get(id); if (!b) return "no_booking"; if (b.group) return "state"; const [ask, s] = this.other(b, a); if (!s) return "service"; const q = this.quote(s.id, ask); if (typeof q === "string") return q; const f = this.fit(s, ask, b.customer, b.id); return typeof f === "string" ? f : q; }
  noShow(id: string, by: string): BkRes & { fee?: number } {
    const b = this.get(id);
    if (!this.may(by, "desk")) return bkRefuse("not_allowed");
    if (!b || b.state !== "confirmed") return bkRefuse("state");
    if (this.now() < b.from + R.no_show.grace_s) return bkRefuse("too_early");
    this.set(b, "no_show", by); b.fee = b.quote.no_show_fee; this.owe(b, this.paidIn(b) - this.givenBack(b) - b.fee);
    return { ok: true, fee: b.fee };
  }
  dispute(id: string, who: string): BkRes {
    const b = this.get(id);
    if (!b || b.state !== "no_show" || b.dispute) return bkRefuse("state");
    if (who !== b.customer) return bkRefuse("not_allowed");
    if (this.now() > b.log.at(-1)!.t + R.no_show.dispute_s) return bkRefuse("too_late");
    b.dispute = { t: this.now(), settled: null, by: null }; b.log.push({ t: this.now(), what: "disputed", by: who }); return { ok: true };
  }
  /** Settled by an owner or a manager who did not mark the no-show. */
  settle(id: string, keep: boolean, by: string): BkRes {
    const b = this.get(id);
    if (!b?.dispute || b.dispute.settled) return bkRefuse("state");
    if (!this.may(by, "set_up")) return bkRefuse("not_allowed");
    if (b.log.find((l) => l.what === "no_show")?.by === by) return bkRefuse("someone_else");
    b.dispute.settled = keep ? "kept" : "given_back"; b.dispute.by = by; b.log.push({ t: this.now(), what: b.dispute.settled, by });
    if (!keep) { b.fee = 0; this.owe(b, this.paidIn(b) - this.givenBack(b)); }
    return { ok: true };
  }

  // ---- the clock
  /** Ends holds, asks those who pay at the place to confirm, frees places nobody answered for, and moves the waiting list on. */
  tick(): { ask: string[]; released: string[]; offers: { wait: string; booking: string; customer: string; until: number }[] } {
    const t = this.now(), ask: string[] = [], released = this.sweep();
    for (const b of this.bookings) if (b.state === "confirmed" && b.cash && !this.paidIn(b) && !b.coming && !b.clash) {
      if (b.asked === null) { if (t >= b.from - R.cash.ask_before_s && b.made <= b.from - R.cash.ask_before_s && t < b.from) { b.asked = t; b.log.push({ t, what: "asked_coming", by: "clock" }); ask.push(b.id); } }
      else if (t >= b.asked + R.cash.answer_s && t < b.from) { this.set(b, "released", "clock"); if (b.digest) this.old.add(b.digest); released.push(b.id); }
    }
    this.freed();
    return { ask, released, offers: this.offers() };
  }
  /** Holds and offers whose time is over end here, so someone waiting always comes before someone new. */
  private sweep(): string[] {
    const t = this.now(), out: string[] = [];
    for (const b of this.bookings) if (b.state === "held" && b.until! <= t) { this.set(b, "released", "clock"); this.owe(b, this.paidIn(b) - this.givenBack(b)); out.push(b.id); }
    for (const w of this.waits) if (w.offer && !w.ended && this.get(w.offer.booking)!.state === "released") { w.offer = null; w.t = t; }
    this.freed(); return out;
  }
  /** "Yes, I am coming." */
  coming(id: string, who: string): BkRes {
    const b = this.get(id);
    if (!b || b.state !== "confirmed" || who !== b.customer) return bkRefuse(b ? "not_allowed" : "no_booking");
    b.coming = true; b.log.push({ t: this.now(), what: "coming", by: who }); return { ok: true };
  }

  // ---- the waiting list
  wait(service: string, a: BkAsk, customer: string): BkRes {
    const s = this.service(service);
    if (!s) return bkRefuse("no_service");
    const q = this.quote(service, a);
    if (typeof q === "string") return bkRefuse(q);
    if (typeof this.fit(s, a, customer) !== "string") return bkRefuse("free_now");
    if (this.waits.some((w) => !w.ended && w.customer === customer && w.service === service && w.ask.session === a.session && w.ask.start === a.start && w.ask.date === a.date)) return bkRefuse("waiting_already");
    const id = this.id("wt"); this.waits.push({ id, service, ask: { ...a }, customer, t: this.now(), offer: null, ended: null }); return { ok: true, id };
  }
  leaveWait(id: string, who: string): BkRes {
    const w = this.waits.find((x) => x.id === id);
    if (!w || w.ended || w.customer !== who) return bkRefuse("not_allowed");
    w.ended = "left"; if (w.offer) { const b = this.get(w.offer.booking)!; if (b.state === "held") this.set(b, "released", who); }
    this.freed(); return { ok: true };
  }
  private news: { wait: string; booking: string; customer: string; until: number }[] = [];
  /** Offers what came free to the first person it suits, one offer each, and tells who was offered since the last time it was asked. */
  private freed(): void {
    for (const w of [...this.waits].sort((a, b) => a.t - b.t || Number(a.id.slice(2)) - Number(b.id.slice(2)))) {
      if (w.ended) continue;
      if (w.offer) { const b = this.get(w.offer.booking); if (b && ["confirmed", "asked", "checked_in"].includes(b.state)) w.ended = "booked"; continue; }
      const r = this.take(w.service, w.ask, { customer: w.customer, source: "own_link" });
      if (!r.ok) { if (r.why === "past") w.ended = "left"; continue; }
      const b = this.get(r.id!)!; b.until = Math.min(this.now() + R.waiting.offer_s, b.from); w.offer = { booking: b.id, until: b.until };
      this.news.push({ wait: w.id, booking: b.id, customer: w.customer, until: b.until });
    }
  }
  /** The offers made since the last time, for the messages to send. */
  offers(): { wait: string; booking: string; customer: string; until: number }[] { const o = this.news; this.news = []; return o; }

  // ---- the door
  /** One look at a ticket. Only "ok" lets someone in, once. */
  door(code: string, place: string, by: string): { answer: BkDoor; booking?: string; guests?: number; to_pay?: number } {
    if (!this.may(by, "desk")) return { answer: "not_valid" };
    const d = this.doors.digest(code), b = this.old.has(d) ? undefined : this.bookings.find((x) => x.digest === d);
    return this.look(b, place, by);
  }
  /** The desk knows the guest: the same look, without the code. */
  arrive(id: string, place: string, by: string): { answer: BkDoor; booking?: string; guests?: number; to_pay?: number } { return this.may(by, "desk") ? this.look(this.get(id), place, by) : { answer: "not_valid" }; }
  private look(b: Bk | undefined, place: string, by: string): { answer: BkDoor; booking?: string; guests?: number; to_pay?: number } {
    if (!b) return { answer: "not_valid" };
    if (this.service(b.service)!.place !== place) return { answer: "elsewhere" };
    if (b.state === "checked_in") return { answer: "used", booking: b.id };
    if (b.state !== "confirmed" || b.clash) return { answer: "not_valid" };
    if (this.now() < b.from - R.door.early_s) return { answer: "early", booking: b.id };
    if (this.now() >= b.to) return { answer: "over", booking: b.id };
    this.set(b, "checked_in", by);
    return { answer: "ok", booking: b.id, guests: b.guests, to_pay: Math.max(0, b.quote.total - this.paidIn(b)) };
  }
  /** The person's name goes on a held place just before it is booked; how many one person may book is checked again for that name. */
  nameHold(id: string, who: string): BkRes {
    const b = this.get(id); if (!b) return bkRefuse("no_booking"); if (!who.trim()) return bkRefuse("customer"); if (!this.isHeld(b)) return bkRefuse("hold_over");
    const f = this.fit(this.service(b.service)!, b.ask, who.trim(), b.id); if (typeof f === "string") return bkRefuse(f);
    b.customer = who.trim(); return { ok: true, id };
  }
  /** The guest checks in on their own phone, where nobody checks tickets at a door. */
  selfIn(id: string, who: string): BkRes {
    const b = this.get(id);
    if (!b || b.customer !== who) return bkRefuse("no_booking");
    if (!(R.door.self_ways as readonly string[]).includes(this.service(b.service)!.way)) return bkRefuse("at_the_door");
    if (b.state === "checked_in") return { ok: true, id };
    if (b.state !== "confirmed" || b.clash) return bkRefuse("state");
    if (this.now() < b.from - R.door.early_s) return bkRefuse("too_early");
    if (this.now() >= b.to) return bkRefuse("over");
    this.set(b, "checked_in", who); return { ok: true, id };
  }
  /** Passing a ticket on to someone else, never above the price paid. The old code stops at once. */
  passOn(id: string, from: string, to: string, price: number): BkRes & { code?: string } {
    const b = this.get(id);
    if (!b || b.state !== "confirmed") return bkRefuse(b ? "state" : "no_booking");
    if (b.customer !== from) return bkRefuse("not_allowed");
    const s = this.service(b.service)!;
    if (!(R.passing_on.ways as readonly string[]).includes(s.way)) return bkRefuse("not_passed_on");
    if (!to.trim() || to === from) return bkRefuse("customer");
    if (!bkWhole(price) || price > this.paidIn(b)) return bkRefuse("too_much");
    if (s.per_person !== null && this.bookings.filter((x) => x.id !== b.id && x.service === s.id && x.session === b.session && x.customer === to && this.live(x)).reduce((n, x) => n + x.guests, 0) + b.guests > s.per_person) return bkRefuse("per_person");
    b.customer = to; b.log.push({ t: this.now(), what: "passed_on", by: from }); return { ok: true, id, code: this.ticket(b) };
  }

  // ---- rooms and tables moved by the business
  /** Other units for the same booking, free for the whole of it from now on. The price and the ticket stay. */
  toUnits(id: string, units: readonly string[], by: string): BkRes {
    const b = this.get(id); if (!this.may(by, "desk")) return bkRefuse("not_allowed"); if (!b || !["confirmed", "checked_in", "asked"].includes(b.state)) return bkRefuse("state");
    if (units.length !== b.units.length || new Set(units).size !== units.length) return bkRefuse("units");
    if (!units.every((u) => { const x = this.unit(u); return x && (b.units.includes(u) || this.unitFree(x, Math.max(b.from, this.now()), b.to, b.id)); })) return bkRefuse("full");
    b.units = [...units]; this.index(b); b.log.push({ t: this.now(), what: "moved_room", by }); return { ok: true, id };
  }
  /** A stay that ends sooner: the rest of the room is free at once, and the price becomes what the rules shown at booking say. */
  endsAt(id: string, to: number, quote: BkQuote, by: string): BkRes & { owed_back?: number } {
    const b = this.get(id); if (!this.may(by, "desk")) return bkRefuse("not_allowed"); if (!b || b.state !== "checked_in" || to >= b.to || to <= b.from) return bkRefuse("state");
    b.to = to; b.quote = quote; b.log.push({ t: this.now(), what: "leaves_early", by }); this.owe(b, this.paidIn(b) - this.givenBack(b) - quote.total); this.freed(); return { ok: true, id, owed_back: b.owed_back };
  }
  /** Part of the price given back while the booking goes on, such as for hours without water. It shows as its own line. */
  less(id: string, amount: number, tag: string, by: string): BkRes & { owed_back?: number } {
    const b = this.get(id); if (!this.may(by, "desk")) return bkRefuse("not_allowed"); if (!b || !["confirmed", "checked_in"].includes(b.state)) return bkRefuse("state"); if (!bkWhole(amount) || amount < 1 || amount > b.quote.total) return bkRefuse("not_whole");
    b.quote = { ...b.quote, lines: [...b.quote.lines, { what: "offer", n: 1, each: -amount, amount: -amount, tag }], total: b.quote.total - amount }; this.owe(b, this.paidIn(b) - this.givenBack(b) - b.quote.total); return { ok: true, id, owed_back: b.owed_back };
  }
  /** Bookings from another system keep the price they were made at (ts/src/hotellive.ts checks the list first). */
  priceKept(id: string, quote: BkQuote, by: string): BkRes { const b = this.get(id); if (!this.may(by, "set_up")) return bkRefuse("not_allowed"); if (!b) return bkRefuse("no_booking"); b.quote = quote; return { ok: true, id }; }

  // ---- without a network
  /** Bookings another device made while it was offline, in the order they were made. A clash is kept and waits for a manager. */
  join(list: readonly { key: string; service: string; ask: BkAsk; customer: string; source: BkSource; t: number; digest: string }[]): { added: string[]; clashes: string[]; again: number; refused: string[] } {
    const out = { added: [] as string[], clashes: [] as string[], again: 0, refused: [] as string[] };
    for (const x of [...list].sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1))) {
      if (this.bookings.some((b) => b.log[0]!.what === `offline:${x.key}`)) { out.again++; continue; }
      const s = this.service(x.service), q = s ? this.quote(x.service, x.ask) : "no_service", w = s ? this.when(s, x.ask) : "no_service";
      if (!s || typeof q === "string" || typeof w === "string") { out.refused.push(x.key); continue; }
      const f = this.fit(s, x.ask, x.customer, "", true), ok = typeof f !== "string", id = this.id("bk");
      this.bookings.push({ id, service: s.id, units: ok ? f.units : [], session: x.ask.session ?? null, seats: ok ? f.seats : [...(x.ask.seats ?? [])], from: w[0], to: w[1], guests: x.ask.guests, customer: x.customer, source: x.source, quote: q, state: "confirmed", until: null, made: x.t, digest: x.digest, paid: [], back: [], owed_back: 0, cash: q.total > 0, asked: null, coming: false, fee: 0, first: false,
        log: [{ t: x.t, what: `offline:${x.key}`, by: x.customer }], dispute: null, clash: ok ? null : f, ask: { ...x.ask }, pass: null }); this.index(this.bookings.at(-1)!);
      (ok ? out.added : out.clashes).push(id);
    }
    return out;
  }
  /** A manager settles a clash: another time for that booking, or it is cancelled by the business with everything back. */
  settleClash(id: string, how: { move: Partial<BkAsk> } | "cancel", by: string): BkRes & { code?: string } {
    const b = this.get(id);
    if (!this.may(by, "set_up")) return bkRefuse("not_allowed");
    if (!b?.clash) return bkRefuse("state");
    if (how === "cancel") { b.clash = null; return this.cancel(id, "business", by); }
    const r = this.change(id, how.move, by); if (r.ok) b.clash = null; return r;
  }

  // ---- what the business sees
  day(place: string, date: string, who: string): { booking: string; service: string; units: string[]; from: number; to: number; guests: number; state: BkState; to_pay: number; clash: boolean }[] | null {
    const p = this.place(place);
    if (!p || !this.may(who, "see")) return null;
    const a = bkAt(date, 0, p.zone), z = bkAt(bkDay(date, 1), 0, p.zone);
    return this.bookings.filter((b) => this.service(b.service)!.place === place && b.from < z && b.to > a && b.state !== "released" && (b.state !== "held" || b.until! > this.now()))
      .sort((x, y) => x.from - y.from || Number(x.id.slice(2)) - Number(y.id.slice(2)))
      .map((b) => ({ booking: b.id, service: b.service, units: b.units, from: b.from, to: b.to, guests: b.guests, state: b.state, to_pay: Math.max(0, b.quote.total - this.paidIn(b)), clash: !!b.clash }));
  }
  /** What other services may know of a booking: never who it is for. */
  statusFor(id: string): Readonly<{ booking: string; kind: BkKind; from: number; to: number; guests: number; state: BkState; total: number; paid: number; fee: number; currency: string }> | null {
    const b = this.get(id); if (!b) return null;
    return Object.freeze({ booking: b.id, kind: this.service(b.service)!.kind, from: b.from, to: b.to, guests: b.guests, state: b.state, total: b.quote.total, paid: this.paidIn(b) - this.givenBack(b), fee: b.fee, currency: b.quote.currency });
  }
}
