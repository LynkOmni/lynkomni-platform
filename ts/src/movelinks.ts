/** The links between the location products and their neighbours (section 7B; master blueprint section 91; catalog/connections.v1.json
 *  motion-acc, guard-crm, motion-trace, motion-guard, motion-sentry, motion-sea-sentry, motion-air-sentry, guard-sentry,
 *  sentry-guard; motion-chat is the cloud's, services/office_chat.py). Each product works alone; a link only calls what the two
 *  products publish, does nothing twice, and never hands a position, a name or a plate on. No product brings this file in. */
import type { LiveAir } from "./airlive.js";
import type { LiveDispatch } from "./dispatchlive.js";
import type { LiveExpenses, Vehicle } from "./explive.js";
import type { GdAlarm, LiveGuard } from "./guardlive.js";
import { locInZone } from "./location.js";
import type { LocKept, LocPlace, LocZone } from "./location.js";
import type { LiveMotion } from "./motionlive.js";
import type { LiveSea } from "./sealive.js";
import type { LiveSentry, SnAlarm } from "./sentrylive.js";
import type { LiveTrace } from "./tracelive.js";

export interface MlRes { ok: boolean; why?: string; id?: string }
const mlNo = (why: string): MlRes => ({ ok: false, why });
const mlDay = (t: number): string => new Date(t * 1000).toISOString().slice(0, 10);

// ---- motion-acc: mileage into an expense claim
/** A driver's own business trips become a draft claim in LynkAcc, one line a day, priced there by the organisation's policy. Every
 *  day is checked before a trip is marked, so a missing rate loses nothing; the claim then goes the ordinary way to approval. */
export function mlMileage(motion: LiveMotion, exp: LiveExpenses, x: { driver: string; from: number; to: number; vehicle: Vehicle; title: string; by: string }): MlRes & { metres?: number; amount?: number } {
  if (x.by !== x.driver) return mlNo("not_allowed");
  const days = new Map<string, number>();
  for (const t of motion.trips) if (t.driver === x.driver && t.purpose === "business" && !t.claimed && t.start >= x.from && t.start < x.to) days.set(mlDay(t.start), (days.get(mlDay(t.start)) ?? 0) + t.distance_m);
  const rows = [...days].filter(([, m]) => m > 0).sort(([a], [b]) => (a < b ? -1 : 1));
  if (!rows.length) return mlNo("nothing_to_claim");
  for (const [d] of rows) if (exp.policyOn(d)?.mileage[x.vehicle] === undefined) return mlNo("no_rate");
  const c = exp.newClaim(x.driver, x.title, x.by);
  if (!c.ok || !c.id) return mlNo(c.why ?? "claim");
  let amount = 0;
  for (const [day, metres] of rows) {
    const l = exp.addLine(c.id, { kind: "mileage", day, metres, vehicle: x.vehicle }, x.by);
    if (!l.ok) { exp.claims = exp.claims.filter((k) => k.id !== c.id); return mlNo(l.why ?? "line"); }
    amount += l.value ?? 0;
  }
  const took = motion.claim(x.driver, x.from, x.to, x.by, c.id);
  return { ok: true, id: c.id, metres: took.metres!, amount };
}

// ---- guard-crm: field jobs on the customer's record
/** What LynkCRM publishes for this: a line on a record's timeline, and its lines. */
export interface MlTimeline { record(who: string, kind: string, rec: string, extra?: { field?: string; to?: string }): void; timeline(id: string): readonly { kind: string; field?: string }[]; account(id: string): unknown; contact(id: string): unknown }
/** Each ended job goes on its customer's timeline once: done or failed, never where. Jobs of nobody known are left out. */
export function mlJobs(jobs: LiveDispatch, crm: MlTimeline, customerOf: (ref: string) => string | null): number {
  let n = 0;
  for (const j of jobs.jobs) for (const l of j.log) {                                        // a visit that failed stays, also after a new try
    if (l.state !== "done" && l.state !== "failed") continue;
    const rec = customerOf(j.ref), key = `${j.id}@${l.t}`;
    if (!rec || !(crm.account(rec) || crm.contact(rec)) || crm.timeline(rec).some((e) => e.field === key)) continue;
    crm.record(l.by, l.state === "done" ? "job_done" : "job_failed", rec, { field: key });
    n++;
  }
  return n;
}

// ---- motion-trace: trips move a shipment's legs
export interface MlCarry { shipment: string; leg: number; unit: string; from: number; dest: LocZone; by: string }
/** A leg left when its unit's first trip after loading began, and came when the unit was first seen inside the place it goes to,
 *  twice in a row. A stop on the way is not an arrival. A person's own mark stands; nothing here overwrites it. */
export function mlLegs(motion: LiveMotion, trace: LiveTrace, carries: readonly MlCarry[], kept: (unit: string) => readonly LocKept[]): { shipment: string; leg: number; what: "left" | "came"; t: number }[] {
  const out: { shipment: string; leg: number; what: "left" | "came"; t: number }[] = [];
  for (const c of carries) {
    const leg = trace.get(c.shipment)?.legs[c.leg], trip = motion.trips.filter((t) => t.unit === c.unit && t.start >= c.from).sort((a, b) => a.start - b.start)[0];
    if (!leg || !trip) continue;
    if (leg.left === null && trace.leg(c.shipment, c.leg, "left", trip.start, c.by).ok) out.push({ shipment: c.shipment, leg: c.leg, what: "left", t: trip.start });
    if (leg.left === null || leg.came !== null) continue;
    const seen = kept(c.unit).filter((k) => k.state === "ok" && k.t > leg.left!), at = seen.findIndex((k, i) => i > 0 && locInZone([k.lat, k.lon], c.dest) && locInZone([seen[i - 1]!.lat, seen[i - 1]!.lon], c.dest));
    if (at > 0 && trace.leg(c.shipment, c.leg, "came", seen[at - 1]!.t, c.by).ok) out.push({ shipment: c.shipment, leg: c.leg, what: "came", t: seen[at - 1]!.t });
  }
  return out;
}

// ---- motion-guard: units and their state
/** Protects one of LynkMotion's units: its kind comes from there, so nobody types it again and a boat is never taken for a car. */
export function mlProtect(motion: LiveMotion, guard: LiveGuard, x: Omit<Parameters<LiveGuard["protect"]>[0], "kind">): MlRes {
  const u = motion.unit(x.unit);
  return u ? guard.protect({ ...x, kind: u.kind }) : mlNo("no_unit");
}
/** Keeps the watch in step for the units a person switched this on for: watched while nobody has the unit, not watched while a
 *  driver has it. A unit with an open alarm or in theft mode is left as it is, so taking it never quiets its own alarm. */
export function mlWatch(motion: LiveMotion, guard: LiveGuard, on: readonly { unit: string; by: string }[], place: (unit: string) => LocPlace | null): { unit: string; watched: boolean }[] {
  const out: { unit: string; watched: boolean }[] = [];
  for (const { unit, by } of on) {
    const i = guard.item(unit), s = motion.statusFor(unit), p = place(unit);
    if (!i || !s || i.theft || guard.alarms.some((a) => a.unit === unit && !a.ended && i.armed && a.t >= i.armed.t)) continue;
    if (s.given && i.armed && guard.disarm(unit, by).ok) out.push({ unit, watched: false });
    else if (!s.given && !i.armed && p && guard.arm(unit, p, by).ok) out.push({ unit, watched: true });
  }
  return out;
}

// ---- alarms into LynkSentry, always under one id per fact, so the same fact twice is one alarm
const mlRaise = (s: LiveSentry, a: SnAlarm): MlRes => s.raise(a);

/** motion-sentry: a check-in that did not come. Only plans the person themself shares with this business; nobody's private trip. */
export function mlOverdue(sentry: LiveSentry, plans: readonly { id: string; person: string; due: number; shared: boolean; checked_in: number | null }[]): MlRes[] {
  return plans.filter((p) => p.shared && p.checked_in === null && p.due <= sentry.now()).map((p) => mlRaise(sentry, { id: `plan:${p.id}`, about: p.person, alarm: "gone_silent", level: "urgent", t: p.due }));
}
/** motion-sentry: a crash the device sensed. It asked "Are you OK?" first; a yes raises nothing. */
export function mlCrash(sentry: LiveSentry, c: { id: string; about: string; t: number; answered_ok: boolean }): MlRes {
  return c.answered_ok ? { ok: true } : mlRaise(sentry, { id: `crash:${c.id}`, about: c.about, alarm: "crash", level: "urgent", t: c.t });
}
/** motion-sea-sentry: someone in the water is an SOS, which tells everyone at once; an anchor that drags left its circle. */
export function mlSea(sea: LiveSea, sentry: LiveSentry): MlRes[] {
  const out: MlRes[] = [];
  for (const m of sea.overboards) if (m.closed === null) out.push(mlRaise(sentry, { id: `overboard:${m.id}`, about: m.vessel, alarm: "sos", level: "urgent", t: m.t }));
  for (const w of sea.watches) for (const a of w.alarms) if (a.answer === null) out.push(mlRaise(sentry, { id: `watch:${w.id}:${a.id}`, about: w.vessel, alarm: a.what === "outside" ? "zone_breach" : "gone_silent", level: "urgent", t: a.t }));
  return out;
}
/** motion-air-sentry: what LiveAir.overdue just said. The first step is a warning, every later one is urgent. */
export function mlAir(air: LiveAir, sentry: LiveSentry, said: ReturnType<LiveAir["overdue"]>): MlRes[] {
  return said.flatMap((o) => { const f = air.flight(o.flight); return f ? [mlRaise(sentry, { id: `flight:${f.id}:${o.tell}`, about: f.craft, alarm: "gone_silent", level: o.tell === "ops" ? "warning" : "urgent", t: sentry.now() })] : []; });
}
/** guard-sentry: from now on every alarm of LynkGuard is LynkSentry's too. What listened before still hears it. */
export function mlGuardAlarms(guard: LiveGuard, sentry: LiveSentry): void {
  const before = guard.onAlarm;
  guard.onAlarm = (a: GdAlarm): void => { before(a); mlRaise(sentry, { id: `guard:${a.id}`, about: a.unit, alarm: a.alarm, level: a.level, t: a.t }); };
}

// ---- sentry-guard: the person's decision on an incident goes back
export type MlDecision = { what: "theft"; on: boolean } | { what: "link"; hours: number; to: string; secret: string } | { what: "stop"; pin_ok: boolean; reason: string; live: Parameters<LiveGuard["askStop"]>[4] };
/** LynkGuard decides by its own rules whether this person may; the incident only keeps what was decided, in the words the screen gives (said). A safe stop here is still
 *  only asked: a second person agrees in LynkGuard. Nothing is queued: a refusal is a refusal. */
export function mlDecide(sentry: LiveSentry, guard: LiveGuard, incident: string, by: string, d: MlDecision, said: string): MlRes & { problems?: string[] } {
  const i = sentry.incident(incident);
  if (!i) return mlNo("no_incident");
  if (i.closed) return mlNo("closed");
  if (!said.trim()) return mlNo("note_missing");
  const r = d.what === "theft" ? guard.theft(i.about, d.on, by) : d.what === "link" ? guard.link(i.about, d.hours, d.to, by, d.secret) : guard.askStop(i.about, by, d.pin_ok, d.reason, d.live);
  if (r.ok) sentry.note(incident, by, said);
  return r;
}
