/** Events and cinema on the live bookings, to try without a server (section 8): the practice cloud of ts/src/bookpractice.ts for a sample hall and a sample cinema. It answers the calls of
 *  services/shows.py with the same engine (contract/vectors/shows-play.v1.json holds page and cloud to the same answers). A place is somebody's only once the practice partner confirmed
 *  the payment; the friends of a split order pay a little later, as real ones would by their links. */
import type { BdAnswer } from "./bookcloud.js";
import { bkAt, bkDate, bkDay } from "./booklive.js";
import { PracticeFans } from "./fancloud.js";
import { MoreHub } from "./bookmore.js";
import type { MpHost } from "./bookmore.js";
import type { EvSection } from "./eventlive.js";
import { ShowRide } from "./showcloud.js";
import { ppHall } from "./placeplan.js";
import { LiveShows } from "./showlive.js";
import type { ShOrder, ShPass, ShWant } from "./showlive.js";
import { HousePart } from "./showpage.js";
import { SHOWS } from "./shows.generated.js";

export interface ZqHost { me: string; by: string; unit: number; now: () => number; online: () => boolean; fails: () => boolean; zone: () => string; currency: () => string; code: () => string; digest: (x: string) => string; after: () => void; refused: (why: string) => void; heard: (op: string, ok: boolean) => void; /** How long a friend takes to open the link and pay. */ friend_ms: number }
interface ZqHouse { business: string; name: string; handle: string; E: LiveShows }
const ZQ_TURN = SHOWS.event.line.turn_s, ZQ_AHEAD = 3, ZQ_EACH = 15;

export class PracticeShows {
  readonly C: ShowRide; private houses = new Map<string, ZqHouse>(); private paid_in = new Map<string, { ref: string; amount: number }[]>(); private back_out = new Map<string, number>(); private stands = new Map<string, { t: number; until: number }>();
  constructor(private h: ZqHost) {
    this.town(); this.C = new ShowRide(async (m, op, a) => { const quiet = ["shelf", "look", "mine", "codes", "link"].includes(op); await new Promise((r) => setTimeout(r, quiet ? 120 : 450)); if (!h.online()) throw new Error("offline"); const r = this.answer(m, op, a); if (!quiet) h.heard(op, r.ok); return structuredClone(r); }, { now: h.now, after: h.after, refused: h.refused });
  }
  private house(business: string, name: string, handle: string): LiveShows { const E = new LiveShows([{ id: this.h.by, role: "owner" }], this.h.now, { code: this.h.code, digest: this.h.digest }); this.houses.set(business, { business, name, handle, E }); return E; }
  /** What is on in the sample town. */
  private town(): void {
    const { by, unit: u } = this.h, z = this.h.zone(), on = (d: number, m: number): number => bkAt(bkDay(bkDate(this.h.now(), z), d), m, z), rows = (l: string, n: number): EvSection["rows"] => [...l].map((id) => ({ id, seats: n })), sec = (id: string, kind: EvSection["kind"], price: number, r: EvSection["rows"], room = 0, first?: [number, number]): EvSection => ({ id, level: 1, kind, side: "any", rows: r, room, phases: [...(first ? [{ n: first[0], price: first[1] }] : []), { n: 0, price }] });
    const drawn = (P: { book: string }): unknown => JSON.parse(P.book), film = (p: number): unknown => drawn(ppHall("screen", [{ n: 8, count: 6, price: p }], [4])), H = this.house("hall", "Harbour Hall", "harbour.hall"), less = { kids: 5000, seniors: 8000 };
    H.addEvent({ name: "Harbour Concert", film: "https://example.com/harbour-concert", cat: "concert", area: "Riverside", doors: 60, from_age: 6, facts: ["indoor", "step_free", "parking"], about: "Songs of the harbour for strings and one voice, with a break in the middle.", with: ["The Harbour Strings", "Mara Lind"], at: on(9, 1170), limit: 4, back_h: 48, less, plan: drawn(ppHall("stage", [{ n: 10, count: 2, price: 32 * u, name: "Hall" }, { n: 4, count: 1, from: 22, price: 18 * u, name: "Front", mark: "wheelchair" }], [5], [{ room: 120, price: 18 * u, name: "Floor" }])), sections: [sec("Hall", "seat", 32 * u, rows("AB", 10)), sec("Floor", "stand", 24 * u, [], 120, [40, 18 * u]), sec("Front", "chair", 18 * u, rows("W", 4))] }, by); H.addEvent({ name: "Late Comedy Night", cat: "comedy", area: "Riverside", doors: 45, facts: ["indoor", "step_free"], about: "Four comedians, one microphone and no script.", with: ["Mara Lind", "Old Pete"], at: on(5, 1290), adult: true, sections: [sec("Hall", "seat", 12 * u, rows("ABC", 8))] }, by);
    H.addEvent({ name: "City Cup Final", cat: "match", area: "Hillside", doors: 90, facts: ["outdoor", "family", "parking"], about: "The last match of the cup, under lights.", at: on(30, 960), opens: this.h.now() + 60, limit: 2, line: true, sections: [sec("East", "seat", 25 * u, rows("ABCD", 10))] }, by); const l = [3, 10, 17].map((d) => H.addEvent({ name: "Harbour Stars", cat: "match", area: "Hillside", doors: 60, facts: ["outdoor", "family"], about: "A home game of the Harbour Stars.", at: on(d, 1140), sections: [sec("West", "seat", 15 * u, rows("AB", 12))] }, by).id!); H.addPlan({ name: "Harbour Stars, all home games", price: 36 * u, events: l, section: "West", back_days: 14 }, by);
    const K = this.house("cinema", "Star Cinema", "star.cinema"); K.addSnack("Popcorn", 3 * u, by); K.addSnack("Water", u, by); K.addPlan({ name: "Five films", price: 30 * u, kind: "cinema", visits: 5, days: 90, most: 8 * u, back_days: 14 }, by);
    for (const [name, min, day, at, price] of [["The Paper River", 104, 1, 900, 7], ["The Ninth Mask", 118, 1, 1080, 8], ["The Paper River", 104, 1, 1230, 7], ["The Ninth Mask", 118, 2, 1200, 8]] as const) K.addEvent({ name, cat: name === "The Ninth Mask" ? "action" : "drama", area: "Central", facts: ["subtitles", "large_screen", "step_free"], about: name === "The Ninth Mask" ? "A thief, a museum and eight copies that nobody can tell apart." : "Two sisters follow a letter down a river.", kind: "cinema", at: on(day, at), minutes: min, limit: 8, back_h: 2, less, plan: film(price * u), sections: [sec("Hall 1", "seat", price * u, rows("ABCDEF", 8))] }, by);
    const first = [...K.events.values()][0]!; K.sell(first.id, "Hall 1", "someone", { seats: ["C4", "C5"], key: "sold" }, by);
  }
  // ---- one order or pass, and its money
  private of(id: string): { H: ZqHouse; o: ShOrder | ShPass; pass: boolean } | null { for (const H of this.houses.values()) { const o = H.E.orders.get(id) ?? H.E.passes.get(id); if (o) return { H, o, pass: H.E.passes.has(id) }; } return null; }
  private got(id: string): number { return (this.paid_in.get(id) ?? []).reduce((n, p) => n + p.amount, 0); }
  private owed(o: ShOrder | ShPass): number { const had = "handed" in o && o.handed ? (o.snacks ?? []).reduce((n, x) => n + x.price * x.n, 0) : 0; return Math.max(0, this.got(o.id) - (o.state === "off" ? had : o.total) - (this.back_out.get(o.id) ?? 0)); }
  private due(o: ShOrder | ShPass): number { return o.state === "off" ? 0 : Math.max(0, o.total - this.got(o.id) + (this.back_out.get(o.id) ?? 0)); }
  private money(o: ShOrder | ShPass): object { return { id: o.id, way: "online", paid: this.got(o.id) - (this.back_out.get(o.id) ?? 0), owed: this.owed(o), due: this.due(o) }; }
  private card(E: LiveShows, o: ShOrder): object {
    const v = E.events.get(o.event)!, beside = [...E.orders.values()].filter((f) => f.with === o.id);
    return { until: o.until, state: o.state, total: o.total, ask: o.ask, made: o.made, pass: o.pass ?? null, season: !!(o.pass && E.passes.get(o.pass)?.events.length), snacks: o.snacks ?? [], handed: !!o.handed, event: { id: v.id, name: v.name, kind: v.kind, at: v.at, minutes: v.minutes, stopped: v.stopped }, back_until: E.backUntil(o), ...this.money(o), with: beside.map((f) => { const t = E.tickets.get(f.tickets[0] ?? o.tickets[0]!)!; return { id: f.id, seat: t.seat || t.section, price: t.price, state: f.state, taken: !f.friend }; }),
      tickets: o.tickets.map((k) => E.tickets.get(k)!).map((t) => ({ id: t.id, section: t.section, seat: t.seat, price: t.price, state: t.state, ...(t.group ? { group: t.group } : {}) })), gives: [...E.gives.values()].filter((g) => g.order === o.id && g.state === "open").map((g) => ({ id: g.id, tickets: g.tickets, price: g.price, taker: !!g.taker })) };
  }
  /** Some came before this person; every little while one more has bought and the next may go in. */
  private stand(H: ZqHouse, e: string): { event: string; place: number; until: number | null } | null {
    const k = `${H.business}|${e}`, w = this.stands.get(k), v = H.E.events.get(e)!, now = this.h.now(); if (!w) return null; if (w.until && w.until <= now) { this.stands.delete(k); return null; } if (now < v.opens) return { event: e, place: 0, until: null }; const place = w.until ? 0 : Math.max(0, ZQ_AHEAD - Math.floor((now - Math.max(w.t, v.opens)) / ZQ_EACH)); if (!place && !w.until) w.until = now + ZQ_TURN; return { event: e, place, until: w.until || null };
  }
  private begun(E: LiveShows, r: { ok: boolean; why?: string; id?: string }): BdAnswer { if (!r.ok) return { ok: false, why: r.why ?? "state" }; const o = (E.orders.get(r.id!) ?? E.passes.get(r.id!))!; if (o.state === "held" && !o.total && E.orders.has(o.id)) E.book(o.id); return { ok: true, order: o.id, amount: this.due(o) }; }
  private fans = new PracticeFans(() => [...this.houses.values()].flatMap((H) => [...H.E.events.values()].filter((v) => v.with?.length && !v.stopped && v.at > this.h.now()).map((v) => ({ with: v.with!, what: v.name, by: H.name, at: v.at, id: `${H.business}:${v.id}`, in: "show" as const }))));
  private answer(m: string, op: string, a: Record<string, unknown>): BdAnswer {
    const fan = this.fans.answer(op, a); if (fan) return fan;
    const { me } = this.h, now = this.h.now(), no = (why: string): BdAnswer => ({ ok: false, why }), res = (r: { ok: boolean; why?: string }): BdAnswer => (r.ok ? { ...r, ok: true } : no(r.why ?? "state")), on = (E: LiveShows) => [...E.events.values()].filter((v) => !v.stopped && v.at + v.minutes * 60 > now).sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1));
    if (op === "shelf") return { ok: true, rows: [...this.houses.values()].map((x) => ({ business: x.business, name: x.name, handle: x.handle, event: on(x.E).some((v) => v.kind === "event"), cinema: on(x.E).some((v) => v.kind === "cinema"), hall: false })) };
    const H = this.houses.get(m); if (!H) throw new Error("offline"); const E = H.E; E.sweep(); const key = `${me}|${String(a["key"])}`;
    if (op === "look") return { ok: true, now, zone: this.h.zone(), currency: this.h.currency(), snacks: E.house.snacks ?? [], events: on(E).map((v) => ({ ...v, sold: Object.fromEntries(v.sections.map((x) => [x.id, x.phases.map((_, j) => [...E.tickets.values()].filter((t) => t.event === v.id && t.section === x.id && t.phase === j && t.state !== "gone").length)])), taken: E.seats(v.id) })), plans: [...E.plans.values()].filter((p) => E.planOpen(p)).map((p) => ({ ...p, place: p.events.length ? E.seasonSeat(p.id) : "" })) };
    if (op === "mine") return { ok: true, orders: [...E.orders.values()].filter((o) => o.customer === me && !(o.state === "off" && !this.got(o.id))).map((o) => this.card(E, o)), passes: [...E.passes.values()].filter((p) => p.customer === me && (p.state !== "off" || this.owed(p))).map((p) => ({ plan: p.plan, name: p.name, kind: p.kind, until: p.until, state: p.state, price: p.price, total: p.total, visits: p.visits, most: p.most, events: p.events, seat: p.seat, section: p.section, ends: p.ends, lost: p.lost, made: p.made, left: E.leftOn(p.id), back_until: E.passBackUntil(p), ...this.money(p) })), lines: on(E).filter((v) => v.line).map((v) => this.stand(H, v.id)).filter(Boolean) };
    if (op === "join" || op === "leave") { const k = `${m}|${String(a["event"])}`; if (op === "leave") this.stands.delete(k); else if (!this.stands.has(k)) this.stands.set(k, { t: now, until: 0 }); return { ok: true }; }
    if (op === "hold") { const v = E.events.get(String(a["event"])); if (v?.line && now >= v.opens && !this.stand(H, v.id)?.until) return no("line"); const r = this.begun(E, E.hold(String(a["event"]), String(a["section"]), me, { ...(a as unknown as ShWant), key, source: "lynkbooking" })); if (r.ok && v?.line) this.stands.delete(`${m}|${v.id}`); return r; }
    if (op === "buy_pass") return this.begun(E, E.buy(String(a["plan"]), me, { ...(a as { seat?: string; adult?: boolean; needs_chair?: boolean }), key, source: "lynkbooking" }));
    if (op === "link") { const f = E.friend(String(a["code"])), g = f ? undefined : E.link(String(a["code"])), v = E.events.get(f?.event ?? g?.event ?? ""); if (!v || (!f && (!g || g.taker))) return no("none"); const t = E.tickets.get((f ?? g)!.tickets[0]!)!; return { ok: true, zone: this.h.zone(), currency: this.h.currency(), name: H.name, event: { id: v.id, name: v.name, kind: v.kind, at: v.at, minutes: v.minutes, adult: v.adult }, price: g?.price ?? t.price, tickets: (f ?? g)!.tickets.map((i) => E.tickets.get(i)!).map((x) => ({ section: x.section, seat: x.seat })), own: (f?.customer ?? E.orders.get(g!.order)!.customer) === me, ...(f ? { until: f.until } : {}) }; }
    if (op === "take") return this.begun(E, E.friend(String(a["code"])) ? E.join(String(a["code"]), me, { adult: a["adult"] === true }) : E.take(String(a["code"]), me, { key, adult: a["adult"] === true }));
    if (op === "ungive") return res(E.ungive(String(a["give"]), me)); const o = E.orders.get(String(a["order"])), p = E.passes.get(String(a["order"])), x = o ?? p; if (!x || x.customer !== me) throw new Error("offline");
    if (op === "pay") { const n = this.due(x); return x.state === "off" ? no("hold_over") : n > 0 ? { ok: true, pay: this.h.code(), amount: n } : no("nothing_due"); }
    if (op === "let_go") return res(p ? E.cancelPass(p.id, me) : E.letGo(x.id)); if (op === "pass_back" && p) { const r = res(E.cancelPass(p.id, me)); this.later(p.id); return r; } if (!o) return no("state");
    if (op === "codes") return res(E.codesOf(o.id)); if (op === "cancel") { const r = res(E.cancel(o.id, me)); this.later(o.id); return r; } if (op === "choose") { const r = res(E.choose(o.id, me, a["what"] === "money" ? "money" : "day")); this.later(o.id); return r; }
    if (op === "give") { const r = E.give(o.id, me, a["tickets"] as string[], a["price"] as number); return r.ok ? { ok: true, give: r.id, code: r.code } : no(r.why ?? "state"); }
    if (op === "split") { const r = E.split(o.id, me); if (!r.ok) return no(r.why ?? "state"); Object.entries(r.codes!).forEach(([i, c], n) => setTimeout(() => void this.friend(H, i, c, `friend-${n + 1}`), this.h.friend_ms * (n + 1))); return { ok: true, codes: r.codes }; }
    return no("none");
  }
  private async friend(H: ZqHouse, i: string, code: string, who: string): Promise<void> { const r = H.E.join(code, who, { adult: true }); if (r.ok && !this.h.fails()) await this.paid(i, r.total!, `from-${who}-${i}`, H.business); }
  private later(id: string): void { setTimeout(() => void this.back(id), 6000); }
  // ---- the practice partner's own answers
  async paid(id: string, amount: number, reference: string, shop = ""): Promise<boolean> {
    if (this.h.fails()) return false; const x = this.of(id); if (!x) return false; const l = this.paid_in.get(id) ?? []; if (!l.some((p) => p.ref === reference)) this.paid_in.set(id, [...l, { ref: reference, amount }]);
    const ok = this.due(x.o) > 0 ? false : (x.pass ? x.H.E.bookPass(id) : x.H.E.book(id)).ok; if (!ok) this.later(id); await this.C.open(shop || x.H.business); return ok;
  }
  async back(id: string): Promise<void> { const x = this.of(id); if (!x || this.h.fails()) return; const n = this.owed(x.o); if (!n) return; this.back_out.set(id, (this.back_out.get(id) ?? 0) + n); await this.C.open(x.H.business); }
}
/** Opened once the later part has arrived: the practice cloud and the page part that asks it. */
export function zqOpen(h: ZqHost, page: MpHost, paying: (order: string, amount: number) => void, draw: () => void, more: ConstructorParameters<typeof MoreHub>[0] = []): { Q: PracticeShows; hub: MoreHub; part: HousePart } { const Q = new PracticeShows(h), part = new HousePart({ ...page, live: { C: Q.C, paying: (o, n) => { part.coming(); paying(o, n); }, draw } }); return { Q, part, hub: new MoreHub([part, ...more], page) }; }
