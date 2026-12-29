/** The full page of places to sleep on live bookings, to try without a server (LynkBooking section 8): a practice cloud inside the page that answers the calls of services/booking_houses.py and
 *  services/booking_orders.py with the same engine (ts/src/booklive.ts), on the sample town's houses. Nothing here is real and nothing leaves the device. */
import type { BdAnswer, BdHouse, BdKeep, BdRoom, BookCloud } from "./bookcloud.js";
import { LiveFind } from "./bookfind.js";
import type { Bk, BkAsk, BkQuote } from "./booklive.js";
import type { MpHost } from "./bookmore.js";
import { OrderPractice } from "./offerpractice.js";
import type { OpHost } from "./offerpractice.js";
import { StayCloud } from "./staycloud.js";
import { stSamples } from "./staysample.js";
import { LiveStays } from "./stayshop.js";
import { SleepPart } from "./stayshopview.js";

const YP_LONG = { week_nights: 7, month_nights: 28 };
export class StayPractice extends OrderPractice {
  readonly C: BookCloud; readonly O: StayCloud; /** What My bookings and a ticket need of these houses. */ readonly F: LiveFind; private H: LiveStays; private doors = new Map<string, NonNullable<BdRoom["key"]>>(); private keeps = new Map<string, NonNullable<BdKeep["now"]>>(); private holds = new Map<string, string>();
  constructor(h: OpHost, L: LiveStays, private x: { unit: number; zone: string; currency: string; /** The way to a room, in words. */ way?: () => string }) {
    super(h); const H = (this.H = new LiveStays(this.E, "owner")); stSamples(H, { ...x, now: h.now() });
    for (const w of H.houses) for (const r of w.rates) { const adds = w.extras.map((e) => ({ kind: e.kind, name: e.kind, price: e.price, per: e.per === "stay" ? "order" as const : "night" as const, most: e.most })), a = this.E.setAdds(r.service, adds, "owner"), s = this.E.service(r.service)!; if (!a.ok) throw new Error(`${w.id}: ${a.why}`); s.codes = { WELCOME: 1_000 }; this.rows.push({ m: w.id, service: r.service, name: w.name, handle: w.id, svc: w.kind === "flat" || w.kind === "house" ? "accommodation" : "hotel", at: w.at, stars: { n: w.score?.n ?? 0, tenths: w.score ? Math.round(w.score.tenths / 2) : null }, asks: w.asks, said: r === w.rates[0] ? w.said : [] }); }
    this.F = new LiveFind(L.B); this.C = this.cloud(L.B); this.O = new StayCloud(this.C, L, { me: h.me, code: h.codeOf, key: () => `k${h.from ?? 0}-${++this.n}`, metres: (at) => H.houses.find((y) => at && y.at[0] === at[0] && y.at[1] === at[1])?.middle_m ?? 1000, pics: (y) => H.house(y.id.slice(0, y.id.indexOf(".")))?.pics ?? [] });
  }
  async seek(): Promise<boolean> { const r = await this.C.shelf(); if (r) { this.F.others = r.listings; this.O.fill(r.listings); } return !!r; }
  /** What a house keeps free on the card is only ever the partner's own answer. */
  async kept(code: string): Promise<void> { const b = this.holds.get(code), k = b && this.keeps.get(b); if (b && k) { this.keeps.set(b, { ...k, state: this.h.fails() ? "refused" : "held" }); await this.C.paid(b); this.h.after(); } }
  private due(b: Bk): number { return this.H.house(this.rows.find((r) => r.service === b.service)!.m)!.rules.deposit; }
  protected override about(b: Bk): object { const n = this.due(b); return { ...(n ? { deposit: { amount: n, ready: true, now: this.keeps.get(b.id) ?? null } } : {}), rooms: b.state === "checked_in" ? b.units.map((id): BdRoom => ({ id, name: this.E.unit(id)!.name, way: this.x.way?.() ?? "", key: this.doors.get(`${b.id}|${id}`) ?? "ready" })) : [] }; }
  protected fresh(order: string): Promise<unknown> { return this.O.paid(order); }
  protected async reread(): Promise<void> { for (const h of this.H.houses) { const w = [...this.C.houses.keys()].find((k) => k.startsWith(`${h.id}.`)), x = w ? this.O.house(w) : undefined; if (x && this.O.questions(x).length) await this.O.read(x); } }
  protected override more(m: string): object {
    const w = this.H.house(m)!, { enter: _e, leave: _l, deposit, ...rules } = w.rules, house: BdHouse = { kind: w.kind, stars: w.stars, city: w.city, area: w.area, about: w.about, has: [...w.has], rules: { ...rules, quiet: rules.quiet ? [...rules.quiet] : null }, near: w.near.map((x) => ({ ...x })), rooms: w.rooms.map(({ units: _u, ...r }) => ({ ...r, beds: r.beds.map((b) => ({ ...b })), has: [...r.has] })), rates: w.rates.map((r) => ({ room: r.room, service: r.service, board: r.board, meal: r.meal })) };
    return { houses: { [w.place]: house }, taxes: { [w.place]: this.H.H.taxes.get(w.place) ?? [] }, long: {}, nights: YP_LONG, deposits: Object.fromEntries(w.rates.map((r) => [r.service, deposit])) };
  }
  protected override own_step(m: string, op: string, a: Record<string, unknown>): BdAnswer | null {
    const E = this.E, me = this.h.me, no = (why: string, x: object = {}): BdAnswer => ({ ok: false, why, ...x }), id = String(a["order"] ?? ""); 
    if (op === "deposit_ask" || op === "open_room") {
      const b = E.get(String(a["booking"])); if (!b || b.customer !== me) return no("none"); if (op === "deposit_ask") { const hold = this.h.code(), amount = this.due(b); this.holds.set(hold, b.id); this.keeps.set(b.id, { amount, state: "asked", taken: 0 }); return { ok: true, hold, amount }; }
      const u = String(a["unit"]), k = `${b.id}|${u}`; if (b.state !== "checked_in" || !b.units.includes(u)) return no("state"); this.doors.set(k, "asked"); setTimeout(() => this.doors.set(k, this.h.fails() ? "no" : "open"), 1200); return { ok: true };
    }
    if (op !== "order_more" && op !== "leave_early") return null; const l = this.own(id), was = l.reduce((n, b) => n + b.quote.total, 0);
    if (op === "order_more") {
      const x = a["one"] as { service: string; ask: BkAsk }, q = E.can(x.service, x.ask) ?? E.quote(x.service, x.ask); if (typeof q === "string") return no(q); if (l.some((b) => b.state !== "confirmed")) return no("state"); const told = { was, now: was + q.total, ask: q.total }; if (a["now"] === undefined) return { ok: true, ...told }; if (a["now"] !== told.now) return no("changed", told);
      const r = E.hold(x.service, x.ask, { customer: me, source: "lynkbooking" }); if (!r.ok) return no(r.why!); this.orders.get(id)!.refs.push(r.id!); void m; return { ok: true, ...told, held: true };
    }
    const date = String(a["date"]), t = E.now(), cut = (b: Bk, none: boolean): BkQuote => this.H.cut(b, this.H.rateOf(b.service)!.id, date, none); if (l.some((b) => b.state !== "checked_in" || b.to <= t)) return no("state");
    const full = l.map((b) => cut(b, false)), sum = (q: BkQuote[]): number => q.reduce((n, x) => n + x.total, 0), slept = sum(l.map((b) => cut(b, true))), back = l.reduce((n, b, i) => n + Math.max(0, b.quote.total - this.open_(b) - b.owed_back - full[i]!.total), 0), told = { slept, keeps: sum(full) - slept, back }; if (a["back"] === undefined) return { ok: true, ...told }; if (a["back"] !== back) return no("changed", told);
    for (const [i, b] of l.entries()) E.endsAt(b.id, this.H.endOf(b, date), full[i]!, "owner"); return { ok: true, ...told, done: true };
  }
}
export interface YpOpen { part: SleepPart; V: StayPractice }
/** Opened once the later part has arrived. Friends pay and a house answers a little later. */
export function ypOpen(h: Omit<OpHost, "refused" | "keep" | "codeOf" | "friend">, page: MpHost, codeOf: (booking: string) => string | undefined, way?: () => string): YpOpen {
  const x = {} as YpOpen, { find: _f, ...rest } = page;
  x.part = new SleepPart({ ...rest, apart: true, stays: (L) => (x.V = new StayPractice({ ...h, keep: (b, c) => page.keep?.(b, c), codeOf, refused: (w) => { x.part.refusedBy(w); h.after(); }, friend: (o) => void x.part.answered(o).then(h.after) }, L, { unit: page.unit(), zone: page.zone(), currency: page.currency(), ...(way ? { way } : {}) })).O }); x.part.waits = []; x.part.ready(); return x;
}
