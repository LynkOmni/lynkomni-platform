/** One journey over several lines, perhaps of several companies (section 8; blueprint 64.12.12; services/lines.py). lwFind looks for a way with a change among the trips the page knows.
 *  LineWays keeps such journeys on one engine, for the page without a cloud; on a real page they are only ever the cloud's answer (ts/src/linecloud.ts). Each company is paid for its own
 *  part, nothing is booked before every part is paid, and when one company is late or a part does not run the traveller gets the next trip free or the money for the rest. */
import { LINES } from "./lines.generated.js";
import { bkDate } from "./booklive.js";
import type { LiveLine, LnPerson, LnTicket } from "./linelive.js";

export interface LwLeg { trip: string; from: number; to: number }
export interface LwWrong { kind: "failed" | "late"; leg: number; next: string | null }
export interface LwWay { id: string; state: "held" | "confirmed" | "off"; legs: { order: string }[]; wrong: LwWrong | null }
const LW_MOST = 3, LW_CHANGE = LINES.rail.change_min * 60, LW_WAIT = 8 * 3600, lwSame = (a: string): string => a.normalize("NFC").trim().toLowerCase();

/** Ways with a change on one day, the earliest arrival first. `room` says whether everybody has a seat on a part. A way that leaves earlier and arrives later than another is not shown. */
export function lwFind(L: LiveLine, from: string, to: string, day: string, room: (l: LwLeg) => boolean, most = 5): LwLeg[][] {
  const at = new Map<string, LwLeg[]>(); for (const t of L.trips.values()) { if (t.state !== "planned") continue; const r = L.route(t); r.stops.forEach((s, i) => { if (i + 1 < r.stops.length && !t.closed.has(i)) { const k = lwSame(s.name); at.set(k, [...(at.get(k) ?? []), { trip: t.id, from: i, to: i }]); } }); }
  const goal = lwSame(to), all: { legs: LwLeg[]; leaves: number; there: number }[] = [];
  const go = (here: string, after: number, by: number, legs: LwLeg[], seen: ReadonlySet<string>): void => {
    for (const s of at.get(here) ?? []) {
      const t = L.trips.get(s.trip)!, r = L.route(t), leaves = L.at(t.id, s.from, true); if (leaves < after || leaves > by || (!legs.length && (leaves <= L.now() || bkDate(L.at(t.id, s.from), r.stops[s.from]!.zone) !== day))) continue;
      if (legs.length) { const l = [...legs.map((x) => L.route(L.trips.get(x.trip)!)), r]; if (new Set(l.map((x) => x.company)).size > 1 && l.some((x) => !x.rules.joined)) continue; }
      for (let z = s.from + 1; z < r.stops.length; z++) {
        const name = lwSame(r.stops[z]!.name); if (t.closed.has(z) || seen.has(name)) continue; const leg = { trip: t.id, from: s.from, to: z }, there = L.at(t.id, z, true); if (name === goal ? !legs.length : legs.length + 2 > LW_MOST) continue; if (!room(leg)) continue;
        if (name === goal) all.push({ legs: [...legs, leg], leaves: legs.length ? L.at(legs[0]!.trip, legs[0]!.from, true) : leaves, there }); else go(name, there + LW_CHANGE, there + LW_WAIT, [...legs, leg], new Set([...seen, name]));
      }
    }
  }; go(lwSame(from), 0, Infinity, [], new Set([lwSame(from)]));
  all.sort((a, b) => a.there - b.there || b.leaves - a.leaves || a.legs.length - b.legs.length); const out: typeof all = []; for (const w of all) if (!out.some((x) => x.leaves >= w.leaves && x.there <= w.there)) out.push(w); return out.slice(0, most).map((x) => x.legs);
}
export class LineWays {
  ways = new Map<string, LwWay>(); constructor(private L: LiveLine, private me: string, private by: string) {}
  private live(o: string): LnTicket[] { return this.L.orders.get(o)!.tickets.map((k) => this.L.tickets.get(k)!).filter((t) => t.state === "live" || t.state === "boarded"); }
  /** Every part has its seats, or none. */
  hold(legs: readonly LwLeg[], people: readonly LnPerson[]): { id: string } | { why: string } {
    const id = this.L.id("way"), got: string[] = []; for (const l of legs) { const h = this.L.hold(l.trip, l.from, l.to, people, { customer: this.me, key: this.L.id("key"), source: "lynkbooking" }); if (!h.ok) { for (const o of got) this.L.letGo(o); return { why: h.why ?? "full" }; } const o = this.L.orders.get(h.id!)!; o.waits = true; o.way = id; got.push(o.id); }
    this.ways.set(id, { id, state: "held", legs: got.map((order) => ({ order })), wrong: null }); return { id };
  }
  /** A part was paid: when every part is, all are booked together. */
  paid(id: string): Record<string, string> { const w = this.ways.get(id), l = (w?.legs ?? []).map((x) => this.L.orders.get(x.order)!); if (!w || w.state !== "held" || !l.every((o) => o.state === "held" && this.L.paidIn(o) >= o.total)) return {}; w.state = "confirmed"; return Object.assign({}, ...l.map((o) => this.L.goes(o.id).codes ?? {})) as Record<string, string>; }
  /** One part that was not paid in time ends them all. */
  look(): void { this.L.sweep(); for (const w of this.ways.values()) { if (w.state === "held" && w.legs.some((x) => this.L.orders.get(x.order)!.state === "released")) { for (const x of w.legs) this.L.letGo(x.order); w.state = "off"; } w.wrong = w.state === "confirmed" ? this.wrong(w) : null; } }
  private wrong(w: LwWay): LwWrong | null {
    const l = w.legs.map((x) => this.live(x.order)), off = w.legs.findIndex((x, i) => !l[i]!.length && !this.L.orders.get(x.order)!.tickets.some((k) => this.L.tickets.get(k)!.fee) && this.L.trips.get(this.L.tickets.get(this.L.orders.get(x.order)!.tickets.at(-1)!)!.trip)!.state === "cancelled"); if (off >= 0 && l.some((x) => x.some((t) => t.state === "live"))) return { kind: "failed", leg: off, next: null };
    for (let i = 0; i + 1 < l.length; i++) { const a = l[i]![0], b = l[i + 1]![0]; if (!a || b?.state !== "live") continue; const there = this.L.at(a.trip, a.to, true) + LW_CHANGE; if (there > this.L.at(b.trip, b.from, true)) return { kind: "late", leg: i, next: this.L.next(b, there, false, l[i + 1]!.filter((t) => t.seat).length)[0]?.trip ?? null }; } return null;
  }
  /** A free seat on the next trip of the company that waits. */
  next(id: string): Record<string, string> | null { this.look(); const w = this.ways.get(id), x = w?.wrong; if (!w || x?.kind !== "late" || !x.next) return null; const l = this.live(w.legs[x.leg + 1]!.order), there = this.L.at(this.live(w.legs[x.leg]!.order)[0]!.trip, this.live(w.legs[x.leg]!.order)[0]!.to, true) + LW_CHANGE, n = this.L.next(l[0]!, there, false, l.filter((t) => t.seat).length)[0]!, codes: Record<string, string> = {}; for (const t of l) { const r = this.L.moveTo(t.id, n, this.by); if (r.ok) codes[r.id!] = r.code!; } return codes; }
  /** The money for the rest: here all of it, whoever pays. */
  drop(id: string): string[] { this.look(); const w = this.ways.get(id), x = w?.wrong; if (!w || !x) return []; const l = w.legs.filter((_, i) => i > x.leg || (x.kind === "failed" && i !== x.leg)).map((y) => y.order); for (const o of l) for (const t of this.live(o)) this.L.cancel(t.id, "operator", this.by); return l; }
  cancel(id: string): string[] { const w = this.ways.get(id); if (!w) return []; for (const x of w.legs) for (const t of this.live(x.order)) this.L.cancel(t.id, "customer", this.me); return w.legs.map((x) => x.order); }
}
