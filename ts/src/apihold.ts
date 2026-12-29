/** What LynkSchool, LynkProperty and LynkGuard hand to the cloud so that an app the business allowed can read it (LynkAPI, section 11;
 *  services/move_api.py Held). Each list is whole and holds only the fields published in catalog/api-fields.v1.json: no name of a person,
 *  a learner, a teacher or a tenant, and no name or address of a home. An average is left out for fewer than five learners. */
import type { LiveGuard } from "./guardlive.js";
import type { LiveProperty } from "./propertylive.js";
import type { LiveSchool } from "./schoollive.js";
import type { LiveTimetable } from "./schooltime.js";

export type AhRow = Record<string, string | number | boolean | null>;
const AH_LEAST = 5;

export function ahTimetable(t: LiveTimetable): AhRow[] {
  return (t.now()?.lessons ?? []).map((l) => { const group = t.school.cls(l.cls)?.name ?? l.cls; return { id: `${l.cls}.${l.day}.${l.period}`, group, subject: l.subject, room: l.room, weekday: l.day, period: l.period }; });
}
/** One row for each piece of work: how many are marked and how many wait, and the average as a share of the points, rounded once. */
export function ahMarks(s: LiveSchool): AhRow[] {
  return s.works.map((w) => {
    const all = s.learners.filter((l) => l.cls === w.cls && l.left === null).map((l) => s.markOf(w.id, l.id)), own = all.filter((m) => m?.state === "final"), got = own.flatMap((m) => (m!.points === null ? [] : [m!.points])), sum = got.reduce((a, b) => a + b, 0), most = got.length * w.max;
    return { id: w.id, group: s.cls(w.cls)?.name ?? w.cls, subject: w.subject, term: w.term, most_points: w.max, marked: own.length, waiting: all.length - own.length, average_bp: got.length < AH_LEAST ? null : Math.floor((sum * 20_000 + most) / (2 * most)) };
  });
}
export function ahPlaces(p: LiveProperty): AhRow[] {
  return p.places.map((x) => { const u = p.units.filter((y) => y.place === x.id); return { id: x.id, kind: x.kind, country: x.country, currency: x.currency, units: u.length, free: u.filter((y) => p.status(y.id, p.today()) === "empty").length }; });
}
export function ahUnits(p: LiveProperty): AhRow[] {
  const day = p.today();
  return p.units.map((u) => { const l = p.holding(u.id, day, day)[0], ends = l ? p.ends(l) : null; return { id: u.id, place: u.place, kind: u.kind, area: u.area, status: p.status(u.id, day), free_from: ends }; });
}
/** `unit` gives the cloud's own id of a thing; one the cloud does not know is left out. */
export function ahRules(g: LiveGuard, unit: (name: string) => string | null): AhRow[] {
  return g.items.flatMap((i) => { const id = unit(i.unit); return id ? [{ id, moved_m: i.moved_m, from_minute: i.hours?.from_min ?? null, until_minute: i.hours?.to_min ?? null, has_area: i.zone !== null }] : []; });
}
