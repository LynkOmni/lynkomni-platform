/** LynkTrace's yard (build section 8; leader gap yard; rules in catalog/shipping.v1.json yard): loading doors, booked times for trucks,
 *  who comes next, how long somebody waits, and where a trailer stands. It works alone; where the business also books through
 *  LynkBooking, its calendar is a door handed in (YdOther), so one place is never promised twice. No plate and no driver's name is here.
 *  Times are UTC seconds; a door's hours are minutes of the place's own day (`offset`). */
import { SHIPPING } from "./shipping.generated.js";
import type { LiveTrace, TrRes } from "./tracelive.js";

const YDR = SHIPPING.yard;
export type YdLoad = (typeof YDR.loads)[number];
export type YdState = (typeof YDR.states)[number];
export interface YdDoor { id: string; name: string; loads: YdLoad[]; /** Minutes of the day. */ from: number; to: number; /** 0 is Sunday. */ days: number[]; /** Minutes between two trucks. */ gap: number; base: number; each: number }
export interface YdVisit { id: string; ref: string; way: "in" | "out"; load: YdLoad; pallets: number; carrier: string; door: string | null; from: number | null; to: number | null; /** The booked time that counts for waiting; none for a walk-in or a truck that came too late. */ booked: number | null; state: YdState; came: number | null; docked: number | null; done: number | null; left: number | null; late: boolean; walk: boolean; moves: number; by: string; /** Why somebody was passed by. */ reason: string }
export interface YdShut { door: string; from: number; to: number; why: string; by: string }
/** Another calendar of the business (LynkBooking): is the door free there, take the time, give it back. */
export interface YdOther { free: (door: string, from: number, to: number) => boolean; take: (door: string, from: number, to: number, visit: string) => void; give: (visit: string) => void }
const ydNo = (why: string): TrRes => ({ ok: false, why }), ydInt = (n: number, lo: number, hi: number): boolean => Number.isSafeInteger(n) && n >= lo && n <= hi;
const YD_DAY = 86_400;

export class LiveYard {
  doors: YdDoor[] = []; visits: YdVisit[] = []; shuts: YdShut[] = []; spots: { id: string; name: string; visit: string | null; since: number }[] = []; private n = 0;
  constructor(private L: LiveTrace, public offset: () => number = () => 0, private other: YdOther | null = null) {}
  private role(who: string): string { return this.L.people.find((p) => p.id === who)?.role ?? ""; }
  can(who: string, what: "set_up" | "plan" | "floor"): boolean { return (YDR[what] as readonly string[]).includes(this.role(who)); }
  /** A planner every visit; a carrier only its own. */
  private mine(who: string, carrier: string): boolean { return this.can(who, "plan") || (this.role(who) === "carrier" && carrier === who); }
  door(id: string): YdDoor | undefined { return this.doors.find((d) => d.id === id); }
  get(id: string): YdVisit | undefined { return this.visits.find((v) => v.id === id); }

  // ---- doors
  addDoor(by: string, d: Omit<YdDoor, "id">): TrRes {
    if (!this.can(by, "set_up")) return ydNo("not_allowed");
    if (!d.name.trim() || this.doors.some((x) => x.name.toLowerCase() === d.name.trim().toLowerCase())) return ydNo("name");
    if (!d.loads.length || !d.loads.every((l) => (YDR.loads as readonly string[]).includes(l))) return ydNo("load");
    if (!ydInt(d.from, 0, 1440) || !ydInt(d.to, d.from + YDR.step_min, 1440) || !d.days.length || !d.days.every((x) => ydInt(x, 0, 6))) return ydNo("hours");
    if (!ydInt(d.gap, 0, YDR.gap_max_min) || !ydInt(d.base, 1, YDR.length_min[1]) || !ydInt(d.each, 0, 60)) return ydNo("minutes");
    const id = `dr${++this.n}`; this.doors.push({ ...d, id, name: d.name.trim(), loads: [...d.loads], days: [...new Set(d.days)] }); return { ok: true, id };
  }
  /** A door that cannot be used for a while. Nobody is moved: the visits it hits come back for a person to move. */
  shut(by: string, door: string, from: number, to: number, why: string): TrRes & { hit: string[] } {
    const no = (w: string) => ({ ...ydNo(w), hit: [] }); if (!this.can(by, "plan")) return no("not_allowed"); if (!this.door(door)) return no("no_door"); if (!(to > from)) return no("times"); if (!why.trim()) return no("reason");
    this.shuts.push({ door, from, to, why: why.trim(), by }); return { ok: true, hit: this.hit() };
  }
  /** Booked visits whose door is shut at their time. */
  hit(): string[] { return this.visits.filter((v) => this.holds(v) && v.state !== "at_dock" && this.shuts.some((s) => s.door === v.door && s.from < v.to! && v.from! < s.to)).map((v) => v.id); }
  /** The whole visit in minutes, up to the next step. */
  minutes(door: YdDoor, pallets: number): number { const m = Math.ceil((door.base + door.each * pallets) / YDR.step_min) * YDR.step_min; return Math.max(YDR.length_min[0], m); }

  // ---- times
  /** A visit keeps its time while it may still come, and once at the door until it leaves. */
  private holds(v: YdVisit): boolean { return v.door !== null && v.from !== null && (v.state === "at_dock" || v.state === "done" || v.state === "waiting" || (v.state === "booked" && this.L.now() <= v.from + YDR.late_s)); }
  private until(v: YdVisit): number { return v.state === "at_dock" || v.state === "done" ? Math.max(v.to!, this.L.now()) : v.to!; }
  private open(d: YdDoor, from: number, to: number): boolean {
    const day = Math.floor((from + this.offset()) / YD_DAY), start = day * YD_DAY - this.offset(); return d.days.includes((((day + 4) % 7) + 7) % 7) && from >= start + d.from * 60 && to <= start + d.to * 60;
  }
  private clear(d: YdDoor, from: number, to: number, but = ""): boolean {
    return !this.shuts.some((s) => s.door === d.id && s.from < to && from < s.to) && !this.visits.some((v) => v.id !== but && v.door === d.id && this.holds(v) && v.from! < to + d.gap * 60 && from < this.until(v) + d.gap * 60) && (this.other?.free(d.id, from, to) ?? true);
  }
  /** The free times of one day (its first second, UTC) for a load: only times, never who else comes. */
  free(day: number, load: YdLoad, pallets: number, but = ""): { door: string; from: number; to: number }[] {
    if (!ydInt(pallets, 1, 200)) return []; const out: { door: string; from: number; to: number }[] = [], step = YDR.step_min * 60;
    for (const d of this.doors) { const len = this.minutes(d, pallets) * 60; if (!d.loads.includes(load) || len > YDR.length_min[1] * 60) continue; for (let from = day + d.from * 60; from + len <= day + d.to * 60; from += step) if (from > this.L.now() && this.open(d, from, from + len) && this.clear(d, from, from + len, but)) out.push({ door: d.id, from, to: from + len }); }
    return out.sort((a, b) => a.from - b.from || (a.door < b.door ? -1 : 1));
  }
  private fits(door: string, from: number, load: YdLoad, pallets: number, but = ""): TrRes & { to?: number } {
    const d = this.door(door); if (!d) return ydNo("no_door"); if (!d.loads.includes(load)) return ydNo("load"); if (!ydInt(pallets, 1, 200)) return ydNo("pallets");
    const len = this.minutes(d, pallets) * 60, to = from + len; if (len > YDR.length_min[1] * 60) return ydNo("too_long"); if (!Number.isSafeInteger(from) || from <= this.L.now() || from > this.L.now() + YDR.ahead_days * YD_DAY) return ydNo("times");
    return !this.open(d, from, to) ? ydNo("hours") : !this.clear(d, from, to, but) ? ydNo("taken") : { ok: true, to };
  }
  book(by: string, x: { ref: string; way: "in" | "out"; load: YdLoad; pallets: number; carrier: string; door: string; from: number }): TrRes {
    if (!this.mine(by, x.carrier)) return ydNo("not_allowed"); if (!x.ref.trim()) return ydNo("ref_missing"); if (!x.carrier.trim()) return ydNo("carrier");
    if (this.visits.some((v) => v.ref === x.ref.trim() && v.way === x.way && !["left", "cancelled"].includes(v.state))) return ydNo("already_there");
    const f = this.fits(x.door, x.from, x.load, x.pallets); if (!f.ok) return f;
    const id = this.make(by, x, false); const v = this.get(id)!; v.door = x.door; v.from = v.booked = x.from; v.to = f.to!; this.other?.take(x.door, v.from, v.to, id); return { ok: true, id };
  }
  private make(by: string, x: { ref: string; way: "in" | "out"; load: YdLoad; pallets: number; carrier: string }, walk: boolean): string { const id = `yv${++this.n}`; this.visits.push({ id, ref: x.ref.trim(), way: x.way, load: x.load, pallets: x.pallets, carrier: x.carrier, door: null, from: null, to: null, booked: null, state: walk ? "waiting" : "booked", came: walk ? this.L.now() : null, docked: null, done: null, left: null, late: false, walk, moves: 0, by, reason: "" }); return id; }
  /** Another time. A carrier may move its own visit a few times; the business as often as it must. */
  move(by: string, id: string, door: string, from: number): TrRes {
    const v = this.get(id); if (!v || !this.mine(by, v.carrier)) return ydNo("not_allowed"); if (!["booked", "missed", "waiting"].includes(v.state)) return ydNo("state"); if (!this.can(by, "plan") && v.moves >= YDR.moves_max) return ydNo("moves");
    const f = this.fits(door, from, v.load, v.pallets, id); if (!f.ok) return f; this.other?.give(id); Object.assign(v, { door, from, booked: from, to: f.to!, state: v.state === "missed" ? "booked" : v.state, moves: v.moves + 1 }); this.other?.take(door, from, v.to!, id); return { ok: true };
  }
  cancel(by: string, id: string): TrRes { const v = this.get(id); if (!v || !this.mine(by, v.carrier)) return ydNo("not_allowed"); if (!["booked", "missed", "waiting"].includes(v.state)) return ydNo("state"); v.state = "cancelled"; this.other?.give(id); this.offSpot(id); return { ok: true }; }

  // ---- the day itself
  /** A time nobody came for is free again after the half hour; the visit stays, and the truck is welcome when it comes. */
  tick(): string[] { const out: string[] = []; for (const v of this.visits) if (v.state === "booked" && this.L.now() > v.from! + YDR.late_s) { v.state = "missed"; this.other?.give(v.id); out.push(v.id); } return out; }
  arrive(by: string, id: string): TrRes & { late?: boolean } {
    const v = this.get(id); if (!this.can(by, "floor")) return ydNo("not_allowed"); if (!v || !["booked", "missed"].includes(v.state)) return ydNo("state");
    v.came = this.L.now(); v.late = v.came > v.from! + YDR.late_s; if (v.late) { if (v.state === "booked") this.other?.give(id); v.door = v.from = v.to = v.booked = null; } v.state = "waiting"; return { ok: true, late: v.late };
  }
  /** A truck without a booked time waits like everybody else. */
  walkIn(by: string, x: { ref: string; way: "in" | "out"; load: YdLoad; pallets: number; carrier: string }): TrRes {
    if (!this.can(by, "floor")) return ydNo("not_allowed"); if (!x.ref.trim()) return ydNo("ref_missing"); if (!x.carrier.trim()) return ydNo("carrier"); if (!ydInt(x.pallets, 1, 200)) return ydNo("pallets"); if (!this.doors.some((d) => d.loads.includes(x.load))) return ydNo("load");
    return { ok: true, id: this.make(by, x, true) };
  }
  at(door: string): YdVisit | undefined { return this.visits.find((v) => v.door === door && (v.state === "at_dock" || v.state === "done")); }
  /** Who should come to this door now, and why: its own time has come; or somebody who fits before the next booked time (cold goods first,
   *  then who waits longest); or its next one, already here. A suggestion only. */
  next(door: string): { visit: string; why: "time" | "fits" | "early" } | null {
    const d = this.door(door), now = this.L.now(); if (!d || this.at(door)) return null; const here = this.visits.filter((v) => v.state === "waiting"), own = here.filter((v) => v.door === door && v.from !== null).sort((a, b) => a.from! - b.from!);
    if (own[0] && own[0].from! <= now) return { visit: own[0].id, why: "time" };
    const fits = here.filter((v) => v.from === null && d.loads.includes(v.load) && this.open(d, now, now + this.minutes(d, v.pallets) * 60) && this.clear(d, now, now + this.minutes(d, v.pallets) * 60)).sort((a, b) => Number(b.load === "cold") - Number(a.load === "cold") || a.came! - b.came! || (a.id < b.id ? -1 : 1))[0];
    return fits ? { visit: fits.id, why: "fits" } : own[0] && this.clear(d, now, now + (own[0].to! - own[0].from!), own[0].id) ? { visit: own[0].id, why: "early" } : null;
  }
  /** To the door. Somebody other than the suggested one needs a reason, and it is kept. */
  dock(by: string, id: string, door: string, reason = ""): TrRes {
    const v = this.get(id), d = this.door(door); if (!this.can(by, "floor")) return ydNo("not_allowed"); if (!v || v.state !== "waiting") return ydNo("state"); if (!d) return ydNo("no_door"); if (!d.loads.includes(v.load)) return ydNo("load"); if (this.at(door)) return ydNo("taken");
    const n = this.next(door), now = this.L.now(); if (this.shuts.some((s) => s.door === door && s.from <= now && now < s.to)) return ydNo("shut"); if (n?.visit !== id && !reason.trim()) return ydNo("reason");
    const len = this.minutes(d, v.pallets) * 60; this.other?.give(id); Object.assign(v, { door, from: now, to: now + len, state: "at_dock", docked: now, reason: reason.trim() }); this.other?.take(door, now, now + len, id); this.offSpot(id); return { ok: true };
  }
  finish(by: string, id: string): TrRes { const v = this.get(id); if (!this.can(by, "floor")) return ydNo("not_allowed"); if (!v || v.state !== "at_dock") return ydNo("state"); v.done = this.L.now(); v.state = "done"; return { ok: true }; }
  /** The door is free only when the truck has left it. */
  leave(by: string, id: string): TrRes { const v = this.get(id); if (!this.can(by, "floor")) return ydNo("not_allowed"); if (!v || !["at_dock", "done"].includes(v.state)) return ydNo("state"); v.left = this.L.now(); v.done ??= v.left; v.state = "left"; this.other?.give(id); return { ok: true }; }

  // ---- where a trailer stands
  addSpot(by: string, name: string): TrRes { if (!this.can(by, "set_up")) return ydNo("not_allowed"); if (!name.trim() || this.spots.some((s) => s.name.toLowerCase() === name.trim().toLowerCase())) return ydNo("name"); const id = `sp${++this.n}`; this.spots.push({ id, name: name.trim(), visit: null, since: 0 }); return { ok: true, id }; }
  private offSpot(visit: string): void { for (const s of this.spots) if (s.visit === visit) s.visit = null; }
  park(by: string, id: string, spot: string): TrRes { const v = this.get(id), s = this.spots.find((x) => x.id === spot); if (!this.can(by, "floor")) return ydNo("not_allowed"); if (!v || v.state !== "waiting") return ydNo("state"); if (!s) return ydNo("no_spot"); if (s.visit && s.visit !== id) return ydNo("taken"); this.offSpot(id); s.visit = id; s.since = this.L.now(); return { ok: true }; }

  // ---- waiting
  /** Seconds waited so far, from the later of coming and the booked time: whoever comes early waits for nobody's fault. */
  waited(v: YdVisit): number { return v.came === null ? 0 : Math.max(0, (v.docked ?? this.L.now()) - Math.max(v.came, v.booked ?? 0)); }
  /** Cold goods that wait too long, for a live alert. */
  coldWaits(): string[] { return this.visits.filter((v) => v.state === "waiting" && v.load === "cold" && this.L.now() - v.came! >= YDR.cold_wait_s).map((v) => v.id); }
  /** Per carrier from five finished visits up: came in time, the usual time on the ground, and visits past the free waiting time. */
  carriers(by: string): { carrier: string; visits: number; on_time_bp: number; ground_s: number; over: number }[] | null {
    if (!this.can(by, "plan")) return null; const by_: Record<string, YdVisit[]> = {}; for (const v of this.visits) if (v.state === "left") (by_[v.carrier] ??= []).push(v);
    return Object.entries(by_).filter(([, l]) => l.length >= YDR.min_history).map(([carrier, l]) => { const timed = l.filter((v) => !v.walk), g = l.map((v) => v.left! - v.came!).sort((a, b) => a - b); return { carrier, visits: l.length, on_time_bp: timed.length ? Math.floor((timed.filter((v) => !v.late).length * 10_000) / timed.length) : 0, ground_s: g[Math.floor((g.length - 1) / 2)]!, over: l.filter((v) => this.over(v) > 0).length }; }).sort((a, b) => (a.carrier < b.carrier ? -1 : 1));
  }
  /** Seconds past the free waiting time; what it costs is between the two businesses. */
  over(v: YdVisit): number { return Math.max(0, this.waited(v) - YDR.free_wait_s); }
  /** What somebody outside sees: a carrier only its own visits. */
  list(by: string): YdVisit[] { return this.can(by, "floor") ? this.visits : this.role(by) === "carrier" ? this.visits.filter((v) => v.carrier === by) : []; }
}
