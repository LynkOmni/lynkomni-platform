/** What a business that sails or flies plans and looks back on (section 7B; rules in catalog/voyages.v1.json and catalog/flights.v1.json
 *  plus): its own ports and airfields with a note, routes over several stops with distance, times, fuel and the areas they touch, past days
 *  of one boat or aircraft, the notices each person wants, a day of flights with its clashes, what moving one flight moves, and what an
 *  aircraft's own tracker says it is doing. Everything is an estimate; nothing here is a chart or a permission. */
import { avTouches } from "./airlive.js";
import type { AvFlight } from "./airlive.js";
import { FLIGHTS } from "./flights.generated.js";
import { locDistanceM } from "./location.js";
import type { LocKept, LocPlace, LocZone } from "./location.js";
import { pbKey } from "./placebook.js";
import type { PlaceBook } from "./placebook.js";
import { voBearing } from "./sealive.js";
import { VOYAGES } from "./voyages.generated.js";

export type PgSide = "sea" | "air";
export interface PgRes { ok: boolean; why?: string; id?: string }
export interface PgRoute { id: string; name: string; stops: string[]; by: string }
export interface PgLeg { from: string; to: string; distance_m: number; bearing: number; at: number }
export type PgNotice = (typeof VOYAGES.plus.notices)[number] | (typeof FLIGHTS.plus.notices)[number];
export interface PgMove { flight: string; leave: number; was: number; by_s: number; why: "chosen" | "craft" | "pilot" }
export type PgStage = "moves" | "took_off" | "landed" | "parked";
const passNo = (why: string): PgRes => ({ ok: false, why });
const passGood = (x: LocKept): boolean => x.state === "ok" && x.acc_m <= VOYAGES.voyage.accuracy_m;

export class LivePassage {
  /** Names of the own ports or airfields, each with its note; where they are is in the PlaceBook every page shares. */
  places: { name: string; note: string }[] = []; routes: PgRoute[] = []; turn_s: number = FLIGHTS.plus.turn_s;
  private off = new Map<string, Set<string>>(); private n = 0;
  constructor(readonly side: PgSide, public book: () => PlaceBook, private boss: (who: string) => boolean) {}
  private get P() { return this.side === "sea" ? VOYAGES.plus : FLIGHTS.plus; }

  // ---- own ports and airfields
  place(by: string, name: string, at: LocPlace | null, note = ""): PgRes {
    if (!this.boss(by)) return passNo("not_allowed"); const n = name.trim(); if (!n) return passNo("name_missing"); if (!at) return passNo("place"); if (note.trim().length > this.P.note_max) return passNo("note_long");
    const had = this.places.find((p) => pbKey(p.name) === pbKey(n)); if (!had && this.places.length >= this.P.places_max) return passNo("too_many");
    this.book().set(n, at, by); if (had) had.note = note.trim(); else this.places.push({ name: n, note: note.trim() }); return { ok: true };
  }
  /** Taken off the list; a place a route still needs stays. */
  unplace(by: string, name: string): PgRes {
    if (!this.boss(by)) return passNo("not_allowed"); if (this.routes.some((r) => r.stops.some((s) => pbKey(s) === pbKey(name)))) return passNo("in_use");
    const n = this.places.length; this.places = this.places.filter((p) => pbKey(p.name) !== pbKey(name)); if (n === this.places.length) return passNo("not_there"); this.book().clear(name, by); return { ok: true };
  }
  at(name: string): LocPlace | null { return this.book().get(name)?.at ?? null; }

  // ---- routes over several stops
  route(by: string, name: string, stops: readonly string[]): PgRes {
    if (!this.boss(by)) return passNo("not_allowed"); const n = name.trim(), s = stops.map((x) => x.trim()).filter(Boolean); if (!n) return passNo("name_missing"); if (this.routes.some((r) => pbKey(r.name) === pbKey(n))) return passNo("name_taken");
    if (s.length < this.P.stops[0] || s.length > this.P.stops[1] || s.some((x, i) => i > 0 && pbKey(x) === pbKey(s[i - 1]!))) return passNo("stops"); if (s.some((x) => !this.at(x))) return passNo("no_place"); if (this.routes.length >= this.P.routes_max) return passNo("too_many");
    const id = `r${++this.n}`; this.routes.push({ id, name: n, stops: s, by }); return { ok: true, id };
  }
  drop(by: string, id: string): PgRes { if (!this.boss(by)) return passNo("not_allowed"); const n = this.routes.length; this.routes = this.routes.filter((r) => r.id !== id); return n > this.routes.length ? { ok: true, id } : passNo("not_there"); }
  line(r: PgRoute): LocPlace[] { return r.stops.flatMap((s) => { const p = this.at(s); return p ? [p] : []; }); }
  /** Each leg with its distance, its bearing in whole degrees and when it ends at this speed; the time of a stop is not in it. */
  legs(r: PgRoute, speed_mms: number, leave: number): PgLeg[] {
    let t = leave; return r.stops.slice(1).flatMap((to, i) => { const from = r.stops[i]!, a = this.at(from), b = this.at(to); if (!a || !b) return []; const distance_m = locDistanceM(a, b); t += Math.ceil((distance_m * 1000) / speed_mms); return [{ from, to, distance_m, bearing: voBearing(a, b), at: t }]; });
  }
  /** The own areas a way touches, by name; `width_m` is how wide the way is. */
  touches(r: PgRoute, areas: readonly { name: string; zone: LocZone }[], width_m: number): string[] { const l = this.line(r); return l.length < 2 ? [] : areas.filter((a) => avTouches(l, Math.floor(width_m / 2), a.zone)).map((a) => a.name); }
  /** Fuel this distance needs, from the vessel's own ended voyages; null while there are too few, because a guess could strand somebody. */
  fuel(distance_m: number, past: readonly { distance_m: number; ml: number }[]): { ml: number; most_ml: number; voyages: number } | null {
    const p = past.filter((x) => x.distance_m > 0 && x.ml > 0); if (p.length < this.P.fuel_least) return null;
    const div = (a: bigint, b: bigint): number => Number((a + b - 1n) / b), d = p.reduce((n, x) => n + x.distance_m, 0), m = p.reduce((n, x) => n + x.ml, 0), worst = Math.max(...p.map((x) => div(BigInt(x.ml) * BigInt(distance_m), BigInt(x.distance_m))));
    return { ml: div(BigInt(m) * BigInt(distance_m), BigInt(d)), most_ml: worst, voyages: p.length };
  }

  // ---- past days
  /** The positions of the last days, oldest first; nothing is filled in. */
  past(kept: readonly LocKept[], now: number, days: number): LocKept[] { return kept.filter((x) => x.t > now - days * 86_400 && x.t <= now); }

  // ---- the notices each person wants
  wants(who: string, what: string): boolean { return (this.P.always as readonly string[]).includes(what) || !this.off.get(who)?.has(what); }
  want(who: string, what: PgNotice): PgRes { if ((this.P.always as readonly string[]).includes(what)) return passNo("always"); if (!(this.P.notices as readonly string[]).includes(what)) return passNo("not_there"); const s = this.off.get(who) ?? new Set(); if (!s.delete(what)) s.add(what); this.off.set(who, s); return { ok: true }; }

  // ---- a day of flights
  /** Each aircraft's flights that touch the day, in order, and which of them leave before the aircraft or the pilot is ready again. */
  day(flights: readonly AvFlight[], from: number, to: number): { craft: string; flights: { f: AvFlight; clash: "craft" | "pilot" | null }[] }[] {
    const live = flights.filter((f) => f.state !== "cancelled" && (f.off ?? f.leave) < to && (f.down ?? f.deadline) > from), out = new Map<string, { f: AvFlight; clash: "craft" | "pilot" | null }[]>();
    for (const f of [...live].sort((a, b) => a.leave - b.leave || (a.id < b.id ? -1 : 1))) { const l = out.get(f.craft) ?? []; l.push({ f, clash: this.clash(f, flights) }); out.set(f.craft, l); }
    return [...out].map(([craft, l]) => ({ craft, flights: l }));
  }
  private clash(f: AvFlight, all: readonly AvFlight[]): "craft" | "pilot" | null {
    if (f.state !== "planned") return null;
    for (const what of ["craft", "pilot"] as const) if (all.some((g) => g !== f && (g.state === "planned" || g.state === "airborne") && g[what] === f[what] && (g.leave < f.leave || (g.leave === f.leave && g.id < f.id)) && g.deadline + this.turn_s > f.leave)) return what;
    return null;
  }
  setTurn(by: string, s: number): PgRes { const [lo, hi] = FLIGHTS.plus.turn_range_s; if (!this.boss(by)) return passNo("not_allowed"); if (!Number.isSafeInteger(s) || s < lo || s > hi) return passNo("turn"); this.turn_s = s; return { ok: true }; }
  /** What moves when one flight moves: the later flights of the same aircraft or pilot that would no longer fit, each only as far as it must. */
  moved(flights: readonly AvFlight[], flight: string, by_s: number): PgMove[] {
    const first = flights.find((f) => f.id === flight); if (!first || first.state !== "planned") return []; const by = new Map<string, PgMove>([[flight, { flight, leave: first.leave + by_s, was: first.leave, by_s, why: "chosen" }]]);
    const rest = flights.filter((f) => f.state === "planned" && f !== first && f.leave >= first.leave).sort((a, b) => a.leave - b.leave || (a.id < b.id ? -1 : 1)), done: AvFlight[] = [first];
    for (const f of rest) {
      let need = 0, why: PgMove["why"] = "craft";
      for (const g of done) { const m = by.get(g.id); if (!m) continue; for (const what of ["craft", "pilot"] as const) if (g[what] === f[what]) { const d = g.deadline + m.by_s + this.turn_s - f.leave; if (d > need) { need = d; why = what; } } }
      if (need > 0) by.set(f.id, { flight: f.id, leave: f.leave + need, was: f.leave, by_s: need, why }); done.push(f);
    }
    return [...by.values()];
  }

  // ---- what an aircraft does, from its own tracker
  /** Two good positions in a row must agree, so one bad position never says that somebody took off. */
  stages(kept: readonly LocKept[]): { what: PgStage; t: number }[] {
    const g = kept.filter(passGood), out: { what: PgStage; t: number }[] = [], F = FLIGHTS.plus; const kind = (a: LocKept, b: LocKept): "still" | "slow" | "fast" => { const v = (locDistanceM([a.lat, a.lon], [b.lat, b.lon]) * 1000) / Math.max(1, b.t - a.t); return v < F.slow_mms ? "still" : v < F.taxi_mms ? "slow" : "fast"; };
    let now: "still" | "slow" | "fast" = "still", had = null as { s: "still" | "slow" | "fast"; from: LocKept } | null;
    for (let i = 1; i < g.length; i++) {
      const a = g[i - 1]!, b = g[i]!, s = kind(a, b);
      if (s === now) { had = null; continue; } if (!had || had.s !== s || kind(had.from, b) !== s) { had = { s, from: a }; continue; } const t = had.from.t;
      if (s === "fast") out.push({ what: "took_off", t }); else if (now === "fast") { out.push({ what: "landed", t }); if (s === "still") out.push({ what: "parked", t }); } else out.push({ what: s === "still" ? "parked" : "moves", t });
      now = s; had = null;
    }
    return out;
  }
}
