/** LynkMotion's dashcams (section 7B; catalog/motion.v1.json dashcam). Every expected figure is worked by hand beside it. 9 November 2026
 *  is a Monday; H is 3 600 s. The camera writes 2 000 kilobits a second: 250 000 bytes. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMotion } from "../src/motionlive.js";
import { LiveCoach } from "../src/coachlive.js";
import { LiveDash, dcWeight } from "../src/dashlive.js";
import type { DcDoors } from "../src/dashlive.js";
import { mp4 } from "./dashfile.js";

const H = 3_600, D = 86_400, T = Date.UTC(2026, 10, 9) / 1000;
const PEOPLE = [{ id: "olga", role: "owner" }, { id: "max", role: "manager" }, { id: "ann", role: "driver" }, { id: "bo", role: "driver" }];
export function world(doors: DcDoors = {}) {
  let t = T, n = 0; const m = new LiveMotion(PEOPLE, () => t), c = new LiveCoach(m), u = m.addUnit({ name: "Van", kind: "vehicle", by: "olga" }).id!, d = new LiveDash(m, c, doors);
  const trip = (driver: string, from: number, to: number, purpose: "business" | "private" | null = "business") => { m.trips.push({ id: `x${++n}`, unit: u, driver, purpose, claimed: null, differs_m: 0, start: T + from * H, end: T + to * H, distance_m: 60_000, duration_s: (to - from) * H, stopped_s: 0, stops: 0, idle_s: 0, gaps: 0, top_mms: 0, open: false } as never); };
  const at = (h: number): void => { t = T + h * H; };
  const bring = (id: string, seconds: number, sound = false) => { d.sent(id, "wifi"); return d.came(id, mp4(seconds * 1000, sound)); };
  return { m, c, d, u, trip, at, bring };
}

test("a hard brake on a business trip makes one clip of twenty seconds, a private trip none", () => {
  const { c, d, u, trip, at, bring } = world(); assert.equal(d.addCamera(u, "road", "ann").why, "not_allowed"); assert.ok(d.addCamera(u, "road", "max").ok); assert.equal(d.addCamera(u, "road", "max").why, "already");
  trip("ann", 8, 10); trip("ann", 12, 13, "private"); at(14);
  c.felt({ unit: u, kind: "hard_brake", t: T + 9 * H, source: "tracker" }); c.felt({ unit: u, kind: "hard_start", t: T + 9.5 * H, source: "tracker" }); c.felt({ unit: u, kind: "hard_brake", t: T + 12.5 * H, source: "tracker" });
  assert.equal(d.fromEvents(), 1, "the brake at 9; a hard start makes none; the private trip has no event"); assert.equal(d.fromEvents(), 0);
  const k = d.clips[0]!; assert.deepEqual([k.from - T, k.to - T], [32_390, 32_410], "9 x 3 600 = 32 400, ten seconds each way"); assert.equal(dcWeight(20), 5_000_000, "20 x 250 000");
  assert.ok(bring(k.id, 20).ok); assert.equal(k.state, "confirmed"); assert.equal(k.sha.length, 64);
  assert.equal(d.askOwn(u, T + 12.5 * H, "ann").why, "not_yours", "nobody fetches a private trip");
});

test("a clip with sound, of the wrong length or that is no video is refused and never kept", () => {
  const { d, u, trip, at, bring } = world(); d.addCamera(u, "road", "olga"); trip("ann", 8, 10); at(11);
  const a = d.askOwn(u, T + 9 * H, "ann").id!; assert.equal(bring(a, 120, true).why, "sound"); assert.equal(d.clip(a)!.sha, "", "nothing of it is kept");
  const b = d.askOwn(u, T + 9 * H, "ann").id!; assert.notEqual(a, b); assert.equal(bring(b, 117).why, "length", "3 seconds off; 2 are allowed");
  const c = d.askOwn(u, T + 9 * H, "ann").id!; d.sent(c, "wifi"); assert.equal(d.came(c, new Uint8Array(500)).why, "not_a_video");
  const e = d.askOwn(u, T + 9 * H, "ann").id!; assert.ok(bring(e, 118).ok); d.askOwn(u, T + 8.5 * H, "ann"); assert.equal(d.askOwn(u, T + 9.5 * H, "ann").why, "too_many", "five in a day");
});

test("the camera inside works only while the driver says yes", () => {
  const { c, d, u, trip, at } = world(); d.addCamera(u, "road", "olga"); d.addCamera(u, "cab", "olga"); trip("ann", 8, 10); trip("ann", 12, 14);
  at(11); c.felt({ unit: u, kind: "hard_turn", t: T + 9 * H, source: "phone" }); assert.equal(d.fromEvents(), 1, "the road only");
  assert.equal(d.sayYes("ann", true, "olga").why, "not_yours"); d.sayYes("ann", true, "ann"); at(15); c.felt({ unit: u, kind: "hard_turn", t: T + 13 * H, source: "phone" });
  assert.equal(d.fromEvents(), 2, "road and cab"); d.sayYes("ann", false, "ann"); const cab = d.clips.find((x) => x.side === "cab")!; assert.deepEqual([cab.state, cab.fail], ["failed", "no_yes"], "not fetched yet, so not fetched any more");
});

test("the driver sees a clip first; a manager after that or three days; after a crash at once, and the driver is told", () => {
  const told: string[] = [], { c, d, u, trip, at, bring } = world({ tell: (w, x) => { told.push(`${w} ${x}`); } }); d.addCamera(u, "road", "olga"); trip("ann", 8, 10); at(11);
  c.felt({ unit: u, kind: "hard_brake", t: T + 9 * H, source: "tracker" }); d.fromEvents(); const k = d.clips[0]!.id; assert.equal(d.may(k, "ann"), "no", "it is not here yet"); bring(k, 20);
  assert.equal(d.look(k, "max").why, "driver_first"); assert.equal(d.look(k, "bo").why, "not_allowed"); assert.ok(d.look(k, "ann").ok); assert.ok(d.look(k, "max").ok);
  assert.deepEqual(d.looks.map((l) => `${l.who} ${l.what}`), ["max refused", "bo refused", "ann looked", "max looked"]);
  const b = d.askOwn(u, T + 8.5 * H, "ann").id!; bring(b, 120); at(11 + 71.9); assert.equal(d.may(b, "max"), "driver_first"); at(11 + 72); assert.equal(d.may(b, "max"), "yes", "72 hours");
  trip("bo", 90, 92, null); at(92); const [x] = d.crash(u, T + 91 * H); assert.ok(told.includes("bo crash_clip")); bring(x!, 60); assert.equal(d.may(x!, "olga"), "yes");
  // Bo says later that it was a private trip: the clip goes at once
  d.motion.trips.at(-1)!.purpose = "private"; assert.equal(d.tick(), 1); assert.equal(d.may(x!, "olga"), "no");
});

test("mobile data has a limit for each vehicle and month; a crash always travels", () => {
  const { d, u, trip, at } = world(); d.addCamera(u, "road", "olga"); trip("ann", 6, 10); at(11);
  // the month's 500 000 000 bytes are 2 000 seconds of video: 16 clips of 120 s are 1 920 s, the 17th would be 2 040 s
  for (let i = 0; i < 17; i++) { d.clips.push({ id: `k${i}`, camera: "c", unit: u, driver: "ann", side: "road", from: T + 7 * H + i * 200, to: T + 7 * H + i * 200 + 120, why: "event", event: null, by: "x", t: T + 11 * H + i, state: "queued", fail: "", bytes: 0, mobile: false, sent: null, sha: "", hold: null, gone: null }); }
  assert.equal(d.due(u, "none").length, 0); assert.equal(d.due(u, "wifi").length, 17); assert.equal(d.due(u, "mobile").length, 16);
  for (const k of d.due(u, "mobile")) assert.ok(d.sent(k.id, "mobile").ok); assert.equal(d.mobileUsed(u), 480_000_000, "16 x 120 x 250 000"); assert.equal(d.sent("k16", "mobile").why, "not_now");
  const [x] = d.crash(u, T + 9 * H); assert.deepEqual(d.due(u, "mobile").map((k) => k.id), [x], "a crash is over the limit and still goes"); at(24 * 22 + 1); assert.equal(d.mobileUsed(u), 0, "22 days later it is December");
});

test("thirty days, a hold with a reason, and the camera's own two days", () => {
  const { d, u, trip, at, bring } = world(); d.addCamera(u, "road", "olga"); trip("ann", 8, 10); at(11); const a = d.askOwn(u, T + 8.5 * H, "ann").id!, b = d.askOwn(u, T + 9.5 * H, "ann").id!; bring(a, 120); bring(b, 120);
  d.look(a, "ann"); assert.equal(d.hold(a, "max", " ").why, "reason_missing"); assert.ok(d.hold(a, "max", "Claim 12").ok); at(11 + 30 * 24 - 1); assert.equal(d.tick(), 0); at(11 + 30 * 24); assert.equal(d.tick(), 1); assert.deepEqual([d.clip(a)!.gone, d.clip(b)!.gone === null], [null, false]);
  assert.equal(d.letGo(a, "max").why, "someone_else"); at(11 + 180 * 24); assert.equal(d.oldHolds().length, 1, "still needed?"); assert.ok(d.letGo(a, "olga").ok); assert.equal(d.tick(), 1);
  const w = world(); w.d.addCamera(w.u, "road", "olga"); w.trip("ann", 8, 10); w.at(9 + 48); assert.ok(w.d.askOwn(w.u, T + 9.5 * H, "ann").ok); assert.equal(w.d.askOwn(w.u, T + 8.5 * H, "ann").why, "written_over"); w.at(9.5 + 48); w.d.tick(); assert.equal(w.d.clips[0]!.fail, "written_over");
});

test("outside the business only with a second yes, blurred, and by a link that ends", () => {
  let blurred = false; const { d, u, trip, at, bring } = world({ blur: () => blurred, code: () => "K7M2QX" }); d.addCamera(u, "road", "olga"); trip("ann", 8, 10); at(11); const a = d.askOwn(u, T + 9 * H, "ann").id!; bring(a, 120);
  assert.equal(d.askShare([a], "insurer", "Claim 12", false, "max").why, "driver_first"); d.look(a, "ann"); assert.equal(d.askShare([a], "insurer", "Claim 12", true, "max").why, "blur_needed");
  const s = d.askShare([a], "insurer", "Claim 12", false, "max").id!; assert.equal(d.approveShare(s, "max").why, "someone_else"); assert.equal(d.approveShare(s, "olga").why, "not_blurred"); blurred = true;
  const ok = d.approveShare(s, "olga"); assert.equal(ok.code, "K7M2QX"); assert.ok(!JSON.stringify(d.shares).includes("K7M2QX"), "the code is not kept"); assert.equal(d.clip(a)!.hold?.reason, "Claim 12");
  const got = d.open(s, "K7M2QX")!; assert.equal(got.clips[0]!.sha, d.clip(a)!.sha); assert.ok(!JSON.stringify(got).includes("ann"), "never who drove");
  at(11 + 14 * 24); assert.equal(d.open(s, "K7M2QX"), null, "fourteen days"); at(12); for (let i = 0; i < 5; i++) d.open(s, "x"); assert.equal(d.open(s, "K7M2QX"), null, "five wrong codes close it");
});

test("a silent or covered camera is a fact about a device", () => {
  const { d, u, trip, at } = world(); const r = d.addCamera(u, "road", "olga").id!; trip("ann", 8, 10); at(10.5); assert.deepEqual(d.health(), [{ camera: r, unit: u, what: "silent" }]);
  d.beat(r, true, T + 9 * H); assert.equal(d.health()[0]!.what, "covered"); assert.deepEqual(d.covered(T, T + D), { trips: 1, with: 0 }); d.beat(r, false, T + 9.5 * H); assert.deepEqual(d.health(), []); assert.deepEqual(d.covered(T, T + D), { trips: 1, with: 1 });
});
