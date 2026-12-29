/** What a business's own devices send so its other tools can read it through LynkAPI (build section 11; services/device_records.py): for every
 *  service whose records live on its devices, the fields of catalog/api-fields.v1.json and nothing else. Never a person, a plate, a place on
 *  the map, a picture or what somebody wrote; groups of people too small to show stay hidden. Pure functions over the services' own engines. */
import type { LiveAir } from "./airlive.js";
import type { LiveCameraAlarms } from "./camalarmlive.js";
import type { LiveCameras } from "./camlive.js";
import type { LiveDealRoom } from "./dealroomlive.js";
import type { LiveGate } from "./gatelive.js";
import type { LiveGrow } from "./growlive.js";
import type { LiveGuard } from "./guardlive.js";
import type { LiveMotion } from "./motionlive.js";
import type { LiveProperty } from "./propertylive.js";
import type { LiveSchool } from "./schoollive.js";
import type { LiveFees } from "./schoolfees.js";
import type { LiveTimetable } from "./schooltime.js";
import type { LiveSea } from "./sealive.js";
import type { LiveSentry } from "./sentrylive.js";
import type { LiveStock } from "./stocklive.js";
import type { LiveTrace } from "./tracelive.js";

export type DrRow = Record<string, unknown> & { id: string };
export type DrRows = Record<string, DrRow[]>;
export const DR_LEAST = 5;
const few = (n: number): number | null => (n > 0 && n < DR_LEAST ? null : n);

/** Transfers between warehouses, never what they cost; and the tasks of deals, never what they say or whose they are. */
export const drStock = (S: LiveStock): DrRows => ({ "stock:transfers.read": S.transfers.map((t) => ({ id: t.no, leaves_from: t.from, goes_to: t.to, day: t.day, items: t.lines.length, state: t.state })) });
export const drDeals = (D: LiveDealRoom): DrRows => ({ "crm:tasks.read": D.tasks.map((t) => ({ id: t.id, deal: t.deal, due: t.due, state: t.done === null ? "open" : "done" })) });
export const drLand = (M: LiveMotion): DrRows => {
  const units = M.units.filter((u) => u.kind !== "person");
  return { "motion-land:units.read": units.map((u) => { const s = M.statusFor(u.id)!; return { id: u.id, name: u.name, kind: u.kind, given_out: s.given, service: s.service, unsafe: s.unsafe }; }),
    "motion-land:trips.read": M.trips.filter((x) => !x.open && x.purpose !== "private" && units.some((u) => u.id === x.unit)).map((x) => ({ id: x.id, unit: x.unit, start: x.start, end: x.end, distance_m: x.distance_m, duration_s: x.duration_s, stops: x.stops, gaps: x.gaps })) };
};
export const drSea = (S: LiveSea): DrRows => ({ "motion-sea:units.read": S.vessels.map((v) => ({ id: v.id, name: v.name, capacity: v.capacity })),
  "motion-sea:voyages.read": S.voyages.map((v) => ({ id: v.id, vessel: v.vessel, ref: v.ref, state: v.state, leave: v.leave, deadline: v.deadline, left: v.left, ended: v.ended, calls: v.calls.map((c) => ({ port: c.port, came: c.came, left: c.left })), late: v.state === "under_way" && S.now() > v.deadline })) });
export const drAir = (A: LiveAir): DrRows => ({ "motion-air:units.read": A.crafts.map((c) => ({ id: c.id, name: c.name, kind: c.kind, airframe_s: c.airframe_s, landings: c.landings })),
  "motion-air:flights.read": A.flights.map((f) => ({ id: f.id, aircraft: f.craft, ref: f.ref, leaves_from: f.from, goes_to: f.to, state: f.state, leave: f.leave, deadline: f.deadline, took_off: f.off, landed: f.down, late: f.state === "airborne" && A.now() > f.deadline })) });
export const drTrace = (T: LiveTrace): DrRows => ({
  "trace:shipments.read": T.shipments.map((s) => { const v = T.receiverView(s.id)!; return { id: s.id, ref: s.ref, pieces: v.pieces, delivered: v.delivered, step: v.step, arrive: v.arrival.arrive, early: v.arrival.early, late: v.arrival.late, problems_open: s.issues.filter((i) => i.ended === null).map((i) => i.problem) }; }),
  "trace:proof.read": T.shipments.map((s) => { const c = T.chain(s.id); return { id: s.id, hand_overs: s.hands.map((h) => ({ pieces: h.pieces.length, method: h.method, at: h.t, gap: h.gap })), gaps: c.gaps.length, sealed: c.whole }; }) });
export const drGuard = (G: LiveGuard, name: (unit: string) => string): DrRows => { const l = G.items.filter((i) => i.kind !== "person"); return {
  "guard:assets.read": l.map((i) => ({ id: i.unit, name: name(i.unit), kind: i.kind, watched: !!i.armed, stolen: !!i.theft, stolen_since: i.theft?.t ?? null })),
  "guard:rules.read": l.map((i) => ({ id: i.unit, moved_m: i.moved_m, from_minute: i.hours?.from_min ?? null, to_minute: i.hours?.to_min ?? null, has_zone: !!i.zone })) }; };
/** `quiet` says which incidents came from a quiet call for help: they, and their alarms, are never given out. */
export const drSentry = (S: LiveSentry, quiet: (incident: string) => boolean): DrRows => { const l = S.incidents.filter((i) => !quiet(i.id)); return {
  "sentry:alerts.read": l.flatMap((i) => i.alarms.map((a, n) => ({ id: `${i.id}-${n + 1}`, alert: a.alarm, level: a.level, at: a.t }))),
  "sentry:incidents.read": l.map((i) => ({ id: i.id, kind: i.kind, level: i.level, opened: i.opened, taken: i.has !== null, closed: i.closed?.t ?? null, outcome: i.closed?.outcome ?? null, alerts: i.alarms.length })) }; };
export const drGate = (G: LiveGate): DrRows => { const money = (site: string): string => G.sites.find((s) => s.id === site)!.currency; return {
  "gate:lanes.read": G.lanes.map((l) => ({ id: l.id, site: l.site, name: l.name, way: l.dir, turns: l.turns, on_foot: l.people, shut: l.shut !== null, urgent: l.urgent !== null })),
  "gate:passages.read": G.passed.map((p) => ({ id: p.id, lane: p.lane, site: p.site, way: p.dir, at: p.t, how: p.how, kind: p.cls, flags: [...p.flags], price_minor: p.price, paid_minor: p.paid, currency: money(p.site) })),
  "gate:passes.read": G.passes.map((p) => ({ id: p.id, kind: p.kind, site: p.site, starts: p.from, until: p.until, entries: p.entries, used: p.used.length, state: p.cancelled ? "cancelled" : p.until <= G.now() ? "ended" : p.entries !== null && p.used.length >= p.entries ? "used_up" : "open" })) }; };
/** Cameras, alarms and what is kept: never a picture, and never the camera of a private place. */
export const drCctv = (C: LiveCameras, A: LiveCameraAlarms): DrRows => { const l = C.cameras.filter((c) => c.place !== "private"), own = new Set(l.map((c) => c.id)); return {
  "cctv:cameras.read": l.map((c) => ({ id: c.id, site: c.site, name: c.name, place: c.place, state: c.at.state, since: c.at.t, off: c.off })),
  "cctv:alarms.read": A.alarms.filter((a) => a.camera === null || own.has(a.camera)).map((a) => ({ id: a.id, site: a.site, camera: a.camera, kind: a.kind, level: a.level, at: a.t, times: a.times, seen: a.seen !== null, done: a.done !== null, outcome: a.done?.what ?? null })),
  "cctv:clips.read": C.pieces.filter((p) => own.has(p.camera) && p.gone === null).map((p) => ({ id: p.id, camera: p.camera, start: p.start, end: p.end, size: p.bytes, sha256: p.digest })) }; };
/** A school's figures by class, never by learner: a count or a mean of fewer than five learners stays hidden. */
export const drSchool = (S: LiveSchool, T: LiveTimetable | null, F: LiveFees | null, currency: string): DrRows => {
  const live = S.learners.filter((l) => l.left === null), of = (cls: string): typeof live => live.filter((l) => l.cls === cls), table = T?.tables.find((x) => x.state === "approved");
  return { "school:classes.read": S.classes.map((c) => ({ id: c.id, name: c.name, learners: few(of(c.id).length), subjects: c.subjects.map((x) => x.subject) })),
    "school:timetable.read": (table?.lessons ?? []).map((l) => ({ id: `${l.cls}.${l.day}.${l.period}`, group: l.cls, subject: l.subject, room: l.room, weekday: l.day, period: l.period })),
    "school:attendance.read": S.sessions.map((s) => { const last = Object.values(s.ticks).map((x) => x[x.length - 1]?.mark), all = last.length, here = last.filter((m) => m === "present" || m === "late").length, show = all >= DR_LEAST && (all - here === 0 || all - here >= DR_LEAST); return { id: `${s.cls}.${s.day}.${s.part}`, group: s.cls, day: s.day, part: s.part, here: show ? here : null, away: show ? all - here : null }; }),
    "school:marks.read": S.works.map((w) => { const l = of(w.cls).map((x) => S.markOf(w.id, x.id)?.points).filter((p): p is number => p !== null && p !== undefined), on = l.length >= DR_LEAST; return { id: w.id, group: w.cls, subject: w.subject, term: w.term, title: w.title, most: w.max, marked: few(l.length), mean_bp: on ? Math.floor((l.reduce((a, b) => a + b, 0) * 10000) / (l.length * w.max)) : null }; }),
    "school:fees.read": (F?.bills ?? []).map((b) => ({ id: b.id, term: b.term, total_minor: b.total, owed_minor: F!.owed(b.id), currency, next_due: b.parts.map((p) => p.due).sort().find((d) => d >= S.today()) ?? null })) };
};
export const drProperty = (P: LiveProperty): DrRows => { const day = P.today(), place = (u: string): LiveProperty["places"][number] => P.places.find((x) => x.id === P.units.find((y) => y.id === u)!.place)!; return {
  "property:properties.read": P.places.map((p) => ({ id: p.id, name: p.name, kind: p.kind, country: p.country, currency: p.currency, units: P.units.filter((u) => u.place === p.id).length })),
  "property:units.read": P.units.map((u) => ({ id: u.id, property: u.place, name: u.name, kind: u.kind, area: u.area, closed: u.off.some((o) => o.from <= day && (o.to === null || o.to >= day)), let_now: P.leases.some((l) => l.unit === u.id && P.state(l) === "running") })),
  "property:leases.read": P.leases.map((l) => ({ id: l.id, unit: l.unit, kind: l.kind, first_day: l.from, last_day: l.to, rent_minor: l.rent, every: l.every, state: P.state(l), owed_minor: P.owed(l.id), currency: place(l.unit).currency })) }; };
export const drGrowth = (G: LiveGrow): DrRows => ({ "growth:campaigns.read": G.campaigns.map((c) => { const s = G.sends.filter((x) => x.campaign === c.id && !x.test); const reached = few(new Set(s.map((x) => x.key)).size); return { id: c.id, name: c.name, state: c.state, audience: c.segment, sent: reached === null ? null : s.length, reached, launched: c.launched, closed: c.closed }; }),
  "growth:audiences.read": G.segments.map((s) => ({ id: s.id, name: s.name, kind: s.kind, people: few(G.members(s.id).length) })) });
