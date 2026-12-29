/** What the services on a business's own devices send for its other tools (ts/src/devicerecords.ts), on their own engines with invented records. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, writeFileSync } from "node:fs";
import { drAir, drCctv, drDeals, drGate, drGrowth, drGuard, drLand, drProperty, drSchool, drSea, drSentry, drStock, drTrace } from "../src/devicerecords.js";
import type { DrRows } from "../src/devicerecords.js";
import { LiveAir } from "../src/airlive.js";
import { LiveCameraAlarms } from "../src/camalarmlive.js";
import { LiveCameras } from "../src/camlive.js";
import { LiveDealRoom, SandboxMailCalendar } from "../src/dealroomlive.js";
import { LiveStock } from "../src/stocklive.js";
import { LiveGate } from "../src/gatelive.js";
import { LiveGrow } from "../src/growlive.js";
import { LiveGuard } from "../src/guardlive.js";
import { LiveMotion } from "../src/motionlive.js";
import { LiveProperty } from "../src/propertylive.js";
import { LiveSchool } from "../src/schoollive.js";
import { LiveFees } from "../src/schoolfees.js";
import { LiveTimetable } from "../src/schooltime.js";
import { LiveSea } from "../src/sealive.js";
import { LiveSentry } from "../src/sentrylive.js";
import { LiveTrace } from "../src/tracelive.js";

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../../catalog/${p}`, import.meta.url), "utf8"));
const GIVES = read("api-fields.v1.json").gives as Record<string, Record<string, string>>, SCOPES = read("device-records.v1.json").scopes as string[], ADDED = read("device-records.v1.json").added as string[];
const T = 1_800_000_000, H = 3600, now = (): number => T, x = <A>(v: unknown): A => v as A, WHO = [{ id: "own", role: "owner" }, { id: "g", role: "guard" }];

function world(): { all: DrRows; secrets: string[] } {
  const M = new LiveMotion(x(WHO), now), van = M.addUnit({ name: "Van 1", kind: "vehicle", by: "own" }).id!; M.units.push(x({ ...M.units[0]!, id: "u-rose", name: "Rose", kind: "person" }));
  const trip = { start: T - H, end: T, distance_m: 9000, duration_s: H, stopped_s: 60, stops: 2, idle_s: 0, gaps: 1, top_mms: 20000, open: false, driver: "Ali", purpose: "business", claimed: null, differs_m: 0 }; M.trips.push(x({ ...trip, id: "t1", unit: van }), x({ ...trip, id: "t2", unit: van, purpose: "private" }), x({ ...trip, id: "t3", unit: "u-rose" }), x({ ...trip, id: "t4", unit: van, open: true }));
  const S = new LiveSea(x(WHO), now); S.vessels.push({ id: "v1", name: "Boat", usual_mms: 5000, capacity: null, needs: [], wind_mms: null, wave_mm: null }); S.voyages.push(x({ id: "w1", vessel: "v1", ref: "R1", state: "under_way", leave: T - 9 * H, deadline: T - 1, left: T - 9 * H, ended: null, calls: [{ port: "Mombasa", came: null, left: null }], skipper: "Ali" }));
  const A = new LiveAir(x(WHO), now); A.crafts.push(x({ id: "c1", name: "Drone 1", kind: "drone", airframe_s: 100, landings: 3, engines: [], needs: [] })); A.flights.push(x({ id: "f1", craft: "c1", ref: "F1", from: "Base", to: "Clinic", state: "airborne", leave: T - H, deadline: T + H, off: T - H, down: null, pilot: "Ali" }));
  const R = new LiveTrace(x(WHO), now), sent = R.send({ ref: "CM-1", weights: [900, 100], legs: [{ mode: "road", carrier: "Our own", from: "Shop", to: "Clinic", leave: T, arrive: T + 5 * H, cost: 0, currency: "USD" }], by: "own" }); assert.ok(sent.ok, sent.why);
  const G = new LiveGuard(x(WHO), now); G.items.push(x({ unit: "a1", kind: "asset", moved_m: 50, hours: { from_min: 480, to_min: 1080, offset_min: 60 }, zone: null, trusted: [], armed: null, theft: { t: T, by: "Ali" } }), x({ unit: "a2", kind: "person", moved_m: 1, hours: null, zone: null, armed: null, theft: null }));
  const Y = new LiveSentry(WHO, now), inc = (id: string) => x<LiveSentry["incidents"][number]>({ id, about: "yard", kind: "alarm", level: "high", opened: T, alarms: [{ id: `${id}a`, alarm: "tamper", level: "high", t: T, about: "yard" }], has: "g", closed: null }); Y.incidents.push(inc("i1"), inc("i2"));
  const Q = new LiveGate(x(WHO), "k", now); Q.sites.push({ id: "s1", name: "Yard", kind: "toll", currency: "USD" } as LiveGate["sites"][number]); Q.lanes.push({ id: "l1", site: "s1", name: "1", dir: "in", turns: false, types: [], people: false, at_m: 0, shut: null, urgent: null, turn: null });
  Q.passed.push(x({ id: "p1", lane: "l1", site: "s1", dir: "in", t: T, how: "tag", who: "RAB123C", flags: ["plate_unsure"], price: 200, paid: 200, by: "Ali", second: null, reason: "", cls: "car", metres: null, went: null, again: 0 })); Q.passes.push(x({ id: "q1", kind: "visitor", site: "s1", name: "Rose", from: T, until: T + H, entries: null, plate: "RAB123C", host: "Ali", cancelled: false, used: [T] }));
  const C = new LiveCameras(WHO, "k", now), cam = (id: string, place: string) => x<LiveCameras["cameras"][number]>({ id, site: "s1", name: id, place, at: { state: "well", t: T }, off: false }); C.cameras.push(cam("c1", "public"), cam("c2", "private")); C.pieces.push(...["c1", "c2"].map((camera) => x<LiveCameras["pieces"][number]>({ id: `v-${camera}`, camera, start: T, end: T + 60, bytes: 1000, digest: "ab".repeat(32), gone: null })));
  const L = new LiveCameraAlarms(C); L.alarms.push(...["c1", "c2", null].map((camera, n) => x<LiveCameraAlarms["alarms"][number]>({ id: `a${n}`, site: "s1", camera, kind: "line", level: "now", t: T, last: T, times: 2, seen: { by: "g", t: T }, done: null })));
  const day = "2026-09-07", P = new LiveSchool([["head", "head"], ["off", "office"], ["ta", "teacher"], ["bur", "bursar"]].map(([id, role]) => ({ id: id!, name: `${id} name`, role: role as "head" })), () => day, now), term = P.addTerm("head", "Term 1", day, "2026-12-18").id!, a = P.addClass("off", "A", "ta", [{ subject: "Maths", teacher: "ta" }]).id!, b = P.addClass("off", "B", "ta", [{ subject: "Maths", teacher: "ta" }]).id!;
  const kids = (n: number, cls: string): string[] => Array.from({ length: n }, (_, i) => P.enrol("off", { name: `Kid${cls}${i}`, adult: false, cls }).id!), ka = kids(10, a), kb = kids(4, b);
  ka.forEach((k, i) => { const r = P.tick("ta", a, day, k, i < 5 ? "present" : "absent"); assert.ok(r.ok, r.why); }); kb.forEach((k) => assert.ok(P.tick("ta", b, day, k, "present").ok));
  P.works.push({ id: "wk", cls: a, subject: "Maths", term, title: "Quiz", max: 20, weight: 1, by: "ta" }, { id: "wb", cls: b, subject: "Maths", term, title: "Quiz", max: 20, weight: 1, by: "ta" }); for (const [w, l] of [["wk", ka.slice(0, 6)], ["wb", kb]] as const) for (const k of l) assert.ok(P.mark("ta", w, k, 15).ok);
  const TT = new LiveTimetable(P, 5, 3); TT.tables.push({ id: "tt", version: 1, lessons: [{ cls: a, subject: "Maths", teacher: "ta", room: "R1", day: 0, period: 1 }], by: "off", state: "approved", approved_by: "head" }); const F = new LiveFees(P, "USD"); F.bills.push({ id: "b1", learner: ka[0]!, family: "fam", term, lines: [], total: 5000, parts: [{ due: "2026-10-01", amount: 5000 }], made: day, invoice: null, full: 5000 });
  const O = new LiveProperty([{ id: "man", name: "Mandla", role: "manager" }, { id: "own", name: "Olga", role: "owner" }], () => "2026-02-10"), place = O.addPlace("man", { name: "River House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01", fee_bp: 800, keep: 0, cost_limit: 0 }).id!, unit = O.addUnit("man", { place, name: "A1", kind: "home", area: 5000 }).id!;
  O.leases.push(x({ id: "le1", unit, tenants: ["Tomasz"], kind: "home", from: "2026-01-01", to: null, rent: 100000, every: "month", ok: "own", signed: {}, rises: [], pages: [], notice: null, words: "" })); O.bills.push(x({ id: "bl", key: "k", lease: "le1", kind: "rent", name: "Rent", from: "2026-01-01", to: "2026-01-31", due: "2026-01-05", amount: 100000, off: 0 }));
  const W = new LiveGrow([{ id: "own", name: "Olga", role: "owner", business: "biz" } as LiveGrow["people"][number]], "biz", now); W.segments.push({ id: "g1", name: "Regulars", kind: "static", keys: ["a", "b"], rules: [] }); for (const k of ["a", "b"]) W.contacts.set(k, x({ key: k })); W.campaigns.push(x({ id: "m1", business: "biz", name: "Spring", segment: "g1", steps: [], state: "live", launched: T, closed: null })); for (const k of ["a", "b"]) W.sends.push(x({ id: `s${k}`, key: k, campaign: "m1", channel: "email", at: T, test: false }));
  const K = new LiveStock(); K.transfers.push(x({ no: "TRF-1", from: "MAIN", to: "SHOP", day: "2026-12-05", by: "Olga", lines: [{ sku: "CUP" }], state: "shipped", receipts: 0 }));
  const N = new LiveDealRoom(x({ alertDue: () => null }), new SandboxMailCalendar(), () => "2026-12-05T08:00Z", () => true); N.tasks.push(x({ id: "DT1", deal: "d1", text: "Call Olga", owner: "Olga", due: "2026-12-06", by: "Olga", at: "", done: null, doneBy: null }));
  return { all: { ...drStock(K), ...drDeals(N), ...drLand(M), ...drSea(S), ...drAir(A), ...drTrace(R), ...drGuard(G, () => "Generator"), ...drSentry(Y, (i) => i === "i2"), ...drGate(Q), ...drCctv(C, L), ...drSchool(P, TT, F, "USD"), ...drProperty(O), ...drGrowth(W) }, secrets: ["Ali", "Rose", "RAB123C", "Tomasz", "fam", "Olga", "Mandla", "Kid", ...ka, ...kb] };
}
test("every kind is there, with exactly the fields other tools may read, and nobody in it", () => {
  const { all, secrets } = world(); assert.deepEqual(Object.keys(all).sort(), [...SCOPES].sort());
  for (const [k, rows] of Object.entries(all)) { assert.ok(rows.length, k); for (const r of rows) assert.deepEqual(Object.keys(r).sort(), Object.keys(GIVES[k]!).filter((f) => !ADDED.includes(f)).sort(), k); }
  const text = JSON.stringify(all); for (const s of secrets) assert.ok(!text.includes(s), s); if (process.env["DR_OUT"]) writeFileSync(process.env["DR_OUT"], text);
});
test("what stays home: a person's trips, private trips, a quiet call for help and the camera of a private place", () => {
  const { all } = world(), ids = (k: string): string[] => all[k]!.map((r) => r.id); assert.deepEqual(ids("motion-land:trips.read"), ["t1"]); assert.equal(all["motion-land:units.read"]!.length, 1); assert.deepEqual(ids("guard:assets.read"), ["a1"]);
  assert.deepEqual(ids("sentry:incidents.read"), ["i1"]); assert.equal(all["sentry:alerts.read"]!.length, 1); assert.deepEqual(ids("cctv:cameras.read"), ["c1"]); assert.deepEqual(ids("cctv:clips.read"), ["v-c1"]); assert.deepEqual(ids("cctv:alarms.read"), ["a0", "a2"]); assert.equal(all["motion-sea:voyages.read"]![0]!["late"], true);
});
test("groups of fewer than five stay hidden, and so does the part that would give them away", () => {
  const { all } = world(), [a, b] = all["school:attendance.read"]!; assert.deepEqual([a!["here"], a!["away"]], [5, 5]); assert.deepEqual([b!["here"], b!["away"]], [null, null]); assert.deepEqual(all["school:classes.read"]!.map((r) => r["learners"]), [10, null]);
  assert.deepEqual(all["school:marks.read"]!.map((r) => [r["marked"], r["mean_bp"]]), [[6, 7500], [null, null]]);          // six marks of 15 out of 20: 75%
  assert.deepEqual([all["growth:audiences.read"]![0]!["people"], all["growth:campaigns.read"]![0]!["reached"], all["growth:campaigns.read"]![0]!["sent"]], [null, null, null]); assert.deepEqual([all["school:fees.read"]![0]!["owed_minor"], all["property:leases.read"]![0]!["owed_minor"]], [5000, 100000]);
});
