/** The big screen of an airfield or its office (section 7B): the flights of LynkMotion Air on the arrivals board (ts/src/arriveboard.ts), as
 *  facts only: it left, it is here, it was cancelled, or a time it is expected. Who flies or is on board is never handed on, and a time is
 *  always an estimate from the business's own flights. */
import type { LiveAir } from "./airlive.js";
import type { AbFact, AbTrip } from "./arriveboard.js";

const fbSame = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
const fbId = (f: { id: string }, way: "in" | "out"): string => `${f.id}:${way}`;

/** The flights that come to a field or leave it between two times. */
export function fbTrips(air: LiveAir, field: string, from: number, to: number): AbTrip[] {
  const near = (t: number): boolean => t >= from && t < to;
  return air.flights.flatMap((f): AbTrip[] => [...(fbSame(f.to, field) && near(f.deadline) ? [{ id: fbId(f, "in"), way: "in" as const, line: f.ref, place: f.from, bay: "", planned: f.deadline * 1000 }] : []), ...(fbSame(f.from, field) && near(f.leave) ? [{ id: fbId(f, "out"), way: "out" as const, line: f.ref, place: f.to, bay: "", planned: f.leave * 1000 }] : [])]);
}
/** What the board hears now; hearing it twice changes nothing. */
export function fbFacts(air: LiveAir, field: string): AbFact[] {
  const out: AbFact[] = [], say = (trip: string, what: AbFact["what"], at: number, time?: number): void => { out.push({ id: `${trip}:${what}:${time ?? at}`, trip, what, at: at * 1000, by: "motion", ...(time === undefined ? {} : { time: time * 1000 }) }); };
  for (const f of air.flights) {
    if (fbSame(f.to, field)) { const p = air.predict(f.id); if (f.state === "cancelled") say(fbId(f, "in"), "cancelled", Math.min(f.leave, air.now())); else if (f.down !== null) say(fbId(f, "in"), "here", f.down); else if (f.state === "airborne" && p) say(fbId(f, "in"), "expected", air.now(), p.on_stand ?? p.landing); }
    if (fbSame(f.from, field)) { if (f.state === "cancelled") say(fbId(f, "out"), "cancelled", Math.min(f.leave, air.now())); else if (f.off !== null) say(fbId(f, "out"), "left", f.off); }
  }
  return out;
}
