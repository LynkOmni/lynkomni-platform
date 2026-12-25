/** LynkMotion's jobs and routes (section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/motion.v1.json jobs and
 *  routes). Who could take a job, offers that come back by themselves, the driver's marks online and offline, proof, and the order
 *  of many stops with time windows, load and hours. It works on its own; other services hand jobs in by their own reference and
 *  read them back only through statusFor. Whole numbers only. Times are UTC seconds. No customer's name or contact is kept here. */
import { MOTION } from "./motion.generated.js";
import { locDistanceMm } from "./location.js";
import type { LocPlace } from "./location.js";

const DJ = MOTION.jobs, DROUTE = MOTION.routes;
export type DsState = (typeof DJ.states)[number];
export type DsProof = (typeof DJ.proofs)[number];
export type DsFail = (typeof DJ.fail_reasons)[number];
export type DsSpeed = keyof typeof DROUTE.speed_mms;
export interface DsRes { ok: boolean; why?: string; id?: string }
/** A vehicle's outside measures with its load, or the most a place or a road lets in: centimetres and kilograms. */
export interface DsSize { h_cm?: number; w_cm?: number; l_cm?: number; kg?: number }
/** The way a vehicle of this size may go between two places at this time, from a road map that knows the roads' own limits (LynkMap,
 *  handed in): its metres, its seconds and its tolls, or null where there is none it may use. */
export type DsRoad = (from: LocPlace, to: LocPlace, size: DsSize, at: number) => { metres: number; s: number; tolls?: readonly { minor: number; currency: string }[] } | null;
export interface DsStop { place: LocPlace; from: number | null; to: number | null; stay_s: number; load: number; limit?: DsSize }
export interface DsJob extends DsStop { id: string; ref: string; skills: string[]; proof: DsProof | null; state: DsState; driver: string | null; offered_at: number | null; tried: string[]; log: { t: number; by: string; state: DsState; note: string }[]; clash: { t: number; by: string; state: DsState } | null }
/** A driver as a dispatcher sees them now: on duty with a unit, where they are, what they can carry and do. */
export interface DsDriver { id: string; on_duty: boolean; place: LocPlace | null; room: number; skills: readonly string[] }
export interface DsPlanStop { job: string; arrive: number; start: number; leave: number; late_s: number; metres: number }
export interface DsPlan { stops: DsPlanStop[]; metres: number; late_s: number; ends: number; left_out: { job: string; why: "load" | "hours" | "too_many" | "size" | "no_road" }[]; tolls: { minor: number; currency: string }[]; estimate: boolean }

const dsWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const dsNo = (why: string): DsRes => ({ ok: false, why });
/** Metres by road, an estimate until there is a road map: the straight line and the register's part more. */
export const dsWay = (a: LocPlace, b: LocPlace): number => Math.round((locDistanceMm(a, b) * DROUTE.road_bp) / 10_000 / 1000);
const dsTime = (metres: number, speed: DsSpeed): number => Math.ceil((metres * 1000) / DROUTE.speed_mms[speed]);

/** Which measure is too much for a place, or null. A measure nobody wrote down is never guessed: it does not keep a vehicle out. */
export function dsTooBig(size: DsSize | undefined, limit: DsSize | undefined): keyof DsSize | null { return (["h_cm", "w_cm", "l_cm", "kg"] as const).find((k) => size?.[k] !== undefined && limit?.[k] !== undefined && size[k]! > limit[k]!) ?? null; }

export class LiveDispatch {
  jobs: DsJob[] = [];
  private n = 0;
  constructor(public people: readonly { id: string; role: string }[], public now: () => number) {}

  private boss(who: string): boolean { return (MOTION.roles.dispatch as readonly string[]).includes(this.people.find((p) => p.id === who)?.role ?? ""); }
  job(id: string): DsJob | undefined { return this.jobs.find((j) => j.id === id); }
  open(driver: string): DsJob[] { return this.jobs.filter((j) => j.driver === driver && ["accepted", "on_the_way", "arrived"].includes(j.state)); }
  private to(j: DsJob, state: DsState, by: string, note = "", t = this.now()): void { j.state = state; j.log.push({ t, by, state, note }); }

  add(x: { ref: string; place: LocPlace; from?: number; to?: number; stay_s?: number; load?: number; skills?: readonly string[]; proof?: DsProof; limit?: DsSize; by: string }): DsRes {
    if (!this.boss(x.by)) return dsNo("not_allowed");
    if (!x.ref.trim()) return dsNo("ref_missing");
    if (this.jobs.some((j) => j.ref === x.ref.trim() && j.state !== "cancelled")) return dsNo("already_there");
    if (!dsWhole(x.stay_s ?? 0) || !dsWhole(x.load ?? 0) || !x.place.every(Number.isSafeInteger)) return dsNo("not_whole");
    if (Object.values(x.limit ?? {}).some((n) => !dsWhole(n) || n === 0)) return dsNo("not_whole");
    if (x.from !== undefined && x.to !== undefined && x.to < x.from) return dsNo("window");
    const id = `j${++this.n}`;
    const j: DsJob = { id, ref: x.ref.trim(), place: x.place, from: x.from ?? null, to: x.to ?? null, stay_s: x.stay_s ?? 0, load: x.load ?? 0, ...(x.limit ? { limit: { ...x.limit } } : {}), skills: [...(x.skills ?? [])], proof: x.proof ?? null, state: "waiting", driver: null, offered_at: null, tried: [], log: [], clash: null };
    this.jobs.push(j);
    j.log.push({ t: this.now(), by: x.by, state: "waiting", note: "" });
    return { ok: true, id };
  }

  /** Who could take a job, nearest first, and why each of the others cannot. */
  suggest(job: string, drivers: readonly DsDriver[]): { can: { driver: string; metres: number; open: number }[]; cannot: { driver: string; why: "off_duty" | "no_position" | "skill" | "room" | "asked_already" }[] } {
    const j = this.job(job), can: { driver: string; metres: number; open: number }[] = [], cannot: ReturnType<LiveDispatch["suggest"]>["cannot"] = [];
    if (!j) return { can, cannot };
    for (const d of drivers) {
      const carrying = this.open(d.id).reduce((s, x) => s + x.load, 0);
      const why = !d.on_duty ? "off_duty" : j.tried.includes(d.id) ? "asked_already" : j.skills.some((s) => !d.skills.includes(s)) ? "skill" : d.room - carrying < j.load ? "room" : !d.place ? "no_position" : null;
      if (why) cannot.push({ driver: d.id, why }); else can.push({ driver: d.id, metres: dsWay(d.place!, j.place), open: this.open(d.id).length });
    }
    can.sort((a, b) => a.metres - b.metres || a.open - b.open || (a.driver < b.driver ? -1 : 1));
    return { can, cannot };
  }

  offer(job: string, driver: string, by: string): DsRes {
    const j = this.job(job);
    if (!j) return dsNo("no_job");
    if (!this.boss(by)) return dsNo("not_allowed");
    if (!this.people.some((p) => p.id === driver && p.role === "driver")) return dsNo("no_driver");
    if (j.state !== "waiting") return dsNo("not_waiting");
    j.driver = driver; j.offered_at = this.now(); j.tried.push(driver);
    this.to(j, "offered", by);
    return { ok: true };
  }

  answer(job: string, driver: string, yes: boolean): DsRes {
    this.tick();
    const j = this.job(job);
    if (!j || j.driver !== driver || j.state !== "offered") return dsNo("offer_gone");
    j.offered_at = null;
    if (yes) this.to(j, "accepted", driver); else { j.driver = null; this.to(j, "waiting", driver); }
    return { ok: true };
  }

  /** Offers nobody answered come back by themselves. Returns the jobs that wait again. */
  tick(): string[] {
    const back = this.jobs.filter((j) => j.state === "offered" && this.now() - j.offered_at! >= DJ.offer_s);
    for (const j of back) { j.driver = null; j.offered_at = null; this.to(j, "waiting", "system"); }
    return back.map((j) => j.id);
  }

  /** A driver's mark, online or made offline at an earlier time. The same mark twice changes nothing. A mark on a job that was
   *  cancelled or given to someone else meanwhile is kept beside it for a person to settle. */
  mark(x: { job: string; driver: string; state: DsState; t?: number; proof?: { kind: DsProof; ok: boolean }; reason?: DsFail }): DsRes {
    const j = this.job(x.job), t = x.t ?? this.now();
    if (!j) return dsNo("no_job");
    if (!(DJ.driver_moves as readonly string[]).includes(x.state)) return dsNo("not_allowed");
    if (!dsWhole(t) || t > this.now()) return dsNo("time");
    const had = j.log.some((l) => l.state === "accepted" && l.by === x.driver);
    if (!had) return dsNo("not_yours");
    if (j.log.some((l) => l.by === x.driver && l.state === x.state && l.t === t)) return { ok: true };
    if (j.driver !== x.driver || j.state === "cancelled") { j.clash = { t, by: x.driver, state: x.state }; return dsNo("clash"); }
    if (!(DJ.moves[j.state] as readonly DsState[]).includes(x.state)) return dsNo("out_of_order");
    if (t < j.log.at(-1)!.t) return dsNo("time");
    if (x.state === "failed" && !x.reason) return dsNo("reason_missing");
    if (x.state === "done" && j.proof && !(x.proof?.kind === j.proof && x.proof.ok)) return dsNo("proof_missing");
    this.to(j, x.state, x.driver, x.reason ?? x.proof?.kind ?? "", t);
    return { ok: true };
  }

  /** Taking a job back, cancelling it, or trying a failed one again: a dispatcher, always with a reason. */
  change(job: string, state: "waiting" | "cancelled", by: string, reason: string): DsRes {
    const j = this.job(job);
    if (!j) return dsNo("no_job");
    if (!this.boss(by)) return dsNo("not_allowed");
    if (!reason.trim()) return dsNo("reason_missing");
    if (!(DJ.moves[j.state] as readonly DsState[]).includes(state)) return dsNo("out_of_order");
    if (state === "waiting") { j.driver = null; j.offered_at = null; j.tried = []; }
    this.to(j, state, by, reason.trim());
    return { ok: true };
  }

  /** A person settles a clash: what the driver marked stands, or what the office decided does. Both stay in the record. */
  settle(job: string, keep: "driver" | "office", by: string, reason: string): DsRes {
    const j = this.job(job);
    if (!j?.clash) return dsNo("no_clash");
    if (!this.boss(by)) return dsNo("not_allowed");
    if (!reason.trim()) return dsNo("reason_missing");
    const c = j.clash;
    j.clash = null;
    if (keep === "driver") { j.driver = c.by; this.to(j, c.state, by, reason.trim()); } else j.log.push({ t: this.now(), by, state: j.state, note: reason.trim() });
    return { ok: true };
  }

  /** What the service that sent the job reads back: its own reference and the state, never who or where. */
  statusFor(ref: string): { ref: string; state: DsState; since: number } | null {
    const j = this.jobs.filter((x) => x.ref === ref).at(-1);
    return j ? Object.freeze({ ref, state: j.state, since: j.log.at(-1)!.t }) : null;
  }
}

// ---- routes
export interface DsRouteAsk { start: LocPlace; leave: number; speed: DsSpeed; room: number; hours_s: number; back?: LocPlace; size?: DsSize; road?: DsRoad; stops: readonly (DsStop & { id: string })[] }

type DsLeg = { metres: number; s: number; tolls: readonly { minor: number; currency: string }[] };
/** The times of one order of stops. */
function dsTimes(a: DsRouteAsk, way_of: (a: LocPlace, b: LocPlace) => DsLeg, order: readonly (DsStop & { id: string })[]): { stops: DsPlanStop[]; metres: number; late_s: number; ends: number; tolls: DsPlan["tolls"] } {
  let at = a.start, t = a.leave, metres = 0, late = 0;
  const stops: DsPlanStop[] = [], tolls = new Map<string, number>(), pay = (w: DsLeg): void => { for (const x of w.tolls) tolls.set(x.currency, (tolls.get(x.currency) ?? 0) + x.minor); };
  for (const s of order) {
    const way = way_of(at, s.place), arrive = t + way.s, start = Math.max(arrive, s.from ?? arrive), late_s = s.to === null ? 0 : Math.max(0, start - s.to);
    t = start + s.stay_s; metres += way.metres; late += late_s; at = s.place; pay(way);
    stops.push({ job: s.id, arrive, start, leave: t, late_s, metres: way.metres });
  }
  if (a.back && order.length) { const way = way_of(at, a.back); metres += way.metres; t += way.s; pay(way); }
  return { stops, metres, late_s: late, ends: t, tolls: [...tolls].map(([currency, minor]) => ({ minor, currency })).sort((x, y) => (x.currency < y.currency ? -1 : 1)) };
}

/** Puts many stops in a good order: fewest late seconds first, then fewest metres, within the load and the hours. The same
 *  question always gets the same answer, and the answer is never worse than the order given when that order fits.
 *  A place that lets nothing so high, wide, long or heavy in is left out and said so. With a road map every way is one the vehicle
 *  may use, with its tolls; a stop with no such way there or back is left out too. Without one, every time is an estimate. */
export function dsRoute(a: DsRouteAsk): DsPlan {
  type Stop = DsStop & { id: string };
  const left_out: DsPlan["left_out"] = [];
  const ways = new Map<LocPlace, Map<LocPlace, DsLeg | null>>();                                    // each way is measured once
  const leg = (x: LocPlace, y: LocPlace): DsLeg | null => {
    const row = ways.get(x) ?? new Map<LocPlace, DsLeg | null>();
    if (!row.size) ways.set(x, row);
    let w = row.get(y);
    if (w === undefined) {
      if (a.road) { const g = a.road(x, y, a.size ?? {}, a.leave); w = g && { metres: g.metres, s: g.s, tolls: g.tolls ?? [] }; }
      else { const metres = dsWay(x, y); w = { metres, s: dsTime(metres, a.speed), tolls: [] }; }
      row.set(y, w);
    }
    return w;
  };
  // A way a road map does not have is worked with a day's delay, so an order that needs it is never chosen while another one exists.
  const way_of = (x: LocPlace, y: LocPlace): DsLeg => leg(x, y) ?? { metres: 1_000_000, s: 86_400, tolls: [] };
  const dsWalk = (order: readonly Stop[]): ReturnType<typeof dsTimes> => dsTimes(a, way_of, order);
  const better = (x: { late_s: number; metres: number }, y: { late_s: number; metres: number }): boolean => x.late_s < y.late_s || (x.late_s === y.late_s && x.metres < y.metres);
  const fits = (w: { ends: number }): boolean => w.ends - a.leave <= a.hours_s;
  let load = 0;
  const take: Stop[] = [];
  for (const s of a.stops) {
    if (dsTooBig(a.size, s.limit)) left_out.push({ job: s.id, why: "size" });
    else if (leg(a.start, s.place) === null || (a.back && leg(s.place, a.back) === null)) left_out.push({ job: s.id, why: "no_road" });
    else if (take.length >= DROUTE.max_stops) left_out.push({ job: s.id, why: "too_many" });
    else if (load + s.load > a.room) left_out.push({ job: s.id, why: "load" });
    else { load += s.load; take.push(s); }
  }
  const improve = (from: Stop[]): Stop[] => {
    let best = from, w = dsWalk(best);
    for (let again = true, round = 0; again && round < 50; round++) {
      again = false;
      for (let i = 0; i < best.length; i++) for (let k = 0; k < best.length; k++) {
        if (i === k) continue;
        const tries = [best.filter((_, n) => n !== i)];
        tries[0]!.splice(k, 0, best[i]!);                                                    // one stop moved
        if (i < k) tries.push([...best.slice(0, i), ...best.slice(i, k + 1).reverse(), ...best.slice(k + 1)]);   // one stretch turned round
        for (const o of tries) { const v = dsWalk(o); if (better(v, w) && (fits(v) || !fits(w))) { best = o; w = v; again = true; } }
      }
    }
    return best;
  };
  // Two starts: the order given, and each stop put where it costs least. The better one wins.
  let built: Stop[] = [];
  for (const s of take) {
    let best: Stop[] | null = null, w: ReturnType<typeof dsTimes> | null = null;
    for (let i = 0; i <= built.length; i++) { const o = [...built.slice(0, i), s, ...built.slice(i)], v = dsWalk(o); if (!w || better(v, w)) { best = o; w = v; } }
    built = best!;
  }
  const one = improve(take), two = improve(built), w1 = dsWalk(one), w2 = dsWalk(two);
  let order = fits(w1) !== fits(w2) ? (fits(w1) ? one : two) : better(w2, w1) ? two : one;
  // Over the hours: the stop whose leaving saves the most time stays behind, one at a time.
  while (order.length && !fits(dsWalk(order))) {
    let drop = 0, ends = Infinity;
    order.forEach((_, i) => { const e = dsWalk(order.filter((__, n) => n !== i)).ends; if (e < ends) { ends = e; drop = i; } });
    left_out.push({ job: order[drop]!.id, why: "hours" });
    order = improve(order.filter((_, n) => n !== drop));
  }
  // Two stops may have no way between them: whichever needs one stays behind.
  for (let k = 1; k < order.length; k++) if (leg(order[k - 1]!.place, order[k]!.place) === null) { left_out.push({ job: order[k]!.id, why: "no_road" }); order = order.filter((_, n) => n !== k); k--; }
  return { ...dsWalk(order), left_out, estimate: !a.road };
}
