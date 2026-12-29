/** What the arrivals board hears from LynkMotion (links motion-pos and motion-sea-pos; build section 13, leader gap port_boards): ferries and
 *  boats from LiveSea, buses from their positions along the way. It hands over only facts of the board (ts/src/arriveboard.ts AbFact): here,
 *  left, cancelled or an expected time, each with an id that stays the same, so hearing one twice changes nothing. Positions are read here and
 *  never handed on. Without a good, recent position there is no expected time: the board then shows the timetable. */
import type { AbFact, AbTrip, AbWay } from "./arriveboard.js";
import { LOCATION } from "./location.generated.js";
import { locInZone } from "./location.js";
import type { LocKept, LocPlace } from "./location.js";
import { voLeft, voSailed } from "./sealive.js";
import type { LiveSea } from "./sealive.js";

/** One crossing as the timetable says it: from one port to another, with the voyage that makes it. Times are UTC seconds. */
export interface BfSail { id: string; voyage: string; line: string; from: { port: string; bay: string }; to: { port: string; bay: string }; leaves: number; arrives: number; ramp?: boolean; /** The vessel comes from this earlier crossing and needs so long in port. */ after?: { id: string; turn_s: number } }
/** One bus at one stop. `at` is how far along the way the stop is. */
export interface BfStop { trip: string; line: LocPlace[]; stop: LocPlace; kept: readonly LocKept[]; usual_mms: number; from: number }
const bfSame = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
const BF = { near_m: 40, window_s: 600, least_s: 60, passed_m: 60 } as const;

/** The crossings of one port, for LiveArrivals.plan: `in` names where it comes from, `out` where it goes. */
export function bfTrips(sails: readonly BfSail[], port: string): AbTrip[] {
  const one = (s: BfSail, way: AbWay): AbTrip => { const here = way === "in" ? s.to : s.from, there = way === "in" ? s.from : s.to; return { id: `${s.id}:${way}`, way, line: s.line, place: there.port, bay: here.bay, planned: (way === "in" ? s.arrives : s.leaves) * 1000, ...(s.ramp ? { ramp: true } : {}) }; };
  return sails.flatMap((s) => [...(bfSame(s.to.port, port) ? [one(s, "in")] : []), ...(bfSame(s.from.port, port) ? [one(s, "out")] : [])]);
}
/** When a crossing's vessel is expected in, or came in; null when nobody can say. */
function bfIn(sea: LiveSea, s: BfSail, kept: (vessel: string) => readonly LocKept[]): { came: number } | { due: number; heard: number } | null {
  const v = sea.voyage(s.voyage); if (!v) return null;
  const call = v.calls.find((c) => bfSame(c.port, s.to.port)); if (call) return { came: call.came };
  const own = kept(v.vessel), a = sea.arrival(s.voyage, own), last = own.filter((x) => x.state === "ok").at(-1); return a && last ? { due: a.at, heard: last.t } : null;
}
/** What the board of one port hears now. */
export function bfSea(sea: LiveSea, sails: readonly BfSail[], port: string, kept: (vessel: string) => readonly LocKept[]): AbFact[] {
  const out: AbFact[] = [], say = (trip: string, what: AbFact["what"], at: number, more: Partial<AbFact> = {}): void => { out.push({ id: what === "cancelled" ? `${trip}:off` : `${trip}:${what}:${more.time ?? at}`, trip, what, at: at * 1000, by: "motion", ...more }); };
  for (const s of sails) {
    const v = sea.voyage(s.voyage); if (!v) continue;
    const off = v.state === "cancelled";
    if (bfSame(s.to.port, port)) { const id = `${s.id}:in`, a = bfIn(sea, s, kept); if (off) say(id, "cancelled", Math.min(v.leave, sea.now())); else if (a && "came" in a) say(id, "here", a.came); else if (a) say(id, "expected", a.heard, { time: a.due * 1000 }); }
    if (bfSame(s.from.port, port)) {
      const id = `${s.id}:out`, call = v.calls.find((c) => bfSame(c.port, s.from.port)), left = call ? call.left : v.left, first = s.after && sails.find((x) => x.id === s.after!.id), a = first ? bfIn(sea, first, kept) : null;
      if (off) say(id, "cancelled", Math.min(v.leave, sea.now())); else if (left !== null && left !== undefined) say(id, "left", left);
      // A late boat leaves late: it needs its time in port. An early one still waits for the timetable.
      else if (a && s.after) { const ready = ("came" in a ? a.came : a.due) + s.after.turn_s; if (ready > s.leaves) say(id, "expected", "came" in a ? sea.now() : a.heard, { time: ready * 1000 }); }
    }
  }
  return out;
}
/** What a stop's board hears of one bus: how long it still needs along its way, that it is here, or that it went by. */
export function bfBus(b: BfStop): AbFact[] {
  const good = b.kept.filter((x) => x.state === "ok" && x.t >= b.from && x.acc_m <= LOCATION.zones.accuracy_m), last = good.at(-1); if (!last) return [];
  const rest = voLeft(b.stop, b.line), left = (x: LocKept): number => voLeft([x.lat, x.lon], b.line) - rest, say = (what: AbFact["what"], t: number, more: Partial<AbFact> = {}): AbFact => ({ id: `${b.trip}:${what}:${t}`, trip: b.trip, what, at: t * 1000, by: "motion", ...more });
  const out: AbFact[] = [], here = good.find((x) => locInZone([x.lat, x.lon], { shape: "circle", lat: b.stop[0], lon: b.stop[1], radius_m: BF.near_m })), gone = good.find((x) => left(x) < -BF.passed_m);
  if (here) out.push(say("here", here.t)); if (gone) out.push(say("left", gone.t));
  if (!here && !gone) {
    const first = good.find((x) => x.t >= last.t - BF.window_s) ?? last, span = last.t - first.t, made = span >= BF.least_s ? Math.floor((voSailed(good, first.t, last.t).distance_m * 1000) / span) : 0, speed = made > 0 ? made : b.usual_mms;
    out.push(say("expected", last.t, { time: (last.t + Math.ceil((Math.max(0, left(last)) * 1000) / speed)) * 1000 }));
  }
  return out;
}
