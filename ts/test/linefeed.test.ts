/** Johnny's MOT-32: a city's timetable goes out as an open feed every map app reads (catalog/leaders.v1.json, LynkMotion). Invented sample
 *  figures; every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LiveArrivals } from "../src/arriveboard.js";
import { LiveLineBook, tfAt, tfBoard, tfDays, tfEvery, tfFiles, tfProblems, tfRead, tfRealtime, tfRows, tfTrip } from "../src/linefeed.js";
import { tfHeard } from "../src/lineheard.js";
import type { TfBook, TfLive } from "../src/linefeed.js";
import { zip } from "../src/outputs.js";
import { stUnzip } from "../src/statements.js";

const H = 3600, M = 60;
const book = (): TfBook => ({
  agency: { name: "Sample City Lines", url: "https://lines.example.com", tz: "Europe/Paris", lang: "fr" },
  stops: [{ id: "A", name: "Harbour", place: [48_850_000, 2_350_000], step_free: true }, { id: "B", name: 'Market, "Old Hall"', place: [48_860_000, 2_350_000], step_free: null }, { id: "C", name: "Hill", place: [48_870_000, 2_350_000], step_free: false }, { id: "Z", name: "Closed stop", place: [48_900_000, -350_000], step_free: null }],
  lines: [{ id: "L4", short: "4", name: "Harbour to Hill", kind: "bus" }],
  services: [{ id: "wk", days: [0, 1, 2, 3, 4], from: "2026-12-01", to: "2026-12-31", added: ["2026-12-27"], removed: ["2026-12-25"] }, { id: "sum", days: [6], from: "2027-03-28", to: "2027-03-28", added: [], removed: [] }],
  runs: [{ id: "r1", line: "L4", service: "wk", head: "Hill", calls: [{ stop: "A", arrive: 8 * H, leave: 8 * H }, { stop: "B", arrive: 8 * H + 5 * M, leave: 8 * H + 6 * M }, { stop: "C", arrive: 8 * H + 11 * M, leave: 8 * H + 11 * M }] },
    { id: "night", line: "L4", service: "wk", head: "Hill", calls: [{ stop: "A", arrive: 23 * H + 55 * M, leave: 23 * H + 55 * M }, { stop: "B", arrive: 24 * H + 1 * M, leave: 24 * H + 2 * M }, { stop: "C", arrive: 24 * H + 7 * M, leave: 24 * H + 7 * M }] },
    { id: "spring", line: "L4", service: "sum", head: "Hill", calls: [{ stop: "A", arrive: 8 * H, leave: 8 * H }, { stop: "C", arrive: 8 * H + 10 * M, leave: 8 * H + 10 * M }] }],
});

test("the days, holidays and clock changes are right", () => {
  const b = book(); assert.deepEqual(tfProblems(b), []);
  // December 2026 begins on a Tuesday: 23 weekdays, less Christmas (a Friday), plus Sunday the 27th = 23.
  const d = tfDays(b.services[0]!); assert.equal(d.length, 23); assert.ok(!d.includes("2026-12-25") && d.includes("2026-12-27"));
  assert.equal(tfAt("2026-12-01", 8 * H, "Europe/Paris"), Date.parse("2026-12-01T07:00:00Z") / 1000);          // winter, one hour ahead
  assert.equal(tfAt("2027-03-28", 8 * H, "Europe/Paris"), Date.parse("2027-03-28T06:00:00Z") / 1000);          // the clocks went forward that night
  assert.equal(tfAt("2026-10-25", 8 * H, "Europe/Paris"), Date.parse("2026-10-25T07:00:00Z") / 1000);          // and back
  assert.equal(tfAt("2026-12-01", 8 * H, "Pacific/Kiritimati"), Date.parse("2026-11-30T18:00:00Z") / 1000);    // 14 hours ahead
});

test("mistakes are named before anybody publishes, and nobody publishes their own", () => {
  const T = Date.parse("2026-11-20T10:00:00Z") / 1000, L = new LiveLineBook([{ id: "ana", role: "manager" }, { id: "ben", role: "owner" }, { id: "dee", role: "driver" }], () => T), bad = book();
  bad.runs[0] = { ...bad.runs[0]!, calls: [bad.runs[0]!.calls[0]!, { stop: "B", arrive: 7 * H, leave: 7 * H }] };
  bad.runs[1] = { ...bad.runs[1]!, line: "L9" };
  bad.stops[1] = { ...bad.stops[1]!, place: [0, 0] }; bad.agency.tz = "Mars/Base";
  bad.runs.push({ ...bad.runs[2]!, id: "fast", calls: [{ stop: "A", arrive: 0, leave: 0 }, { stop: "Z", arrive: 300, leave: 300 }] });          // some 198 km in five minutes
  bad.services.push({ id: "never", days: [], from: "2026-12-01", to: "2026-12-31", added: [], removed: [] });
  const w = L.write(bad, "2026-12-01", "ana"); assert.deepEqual(w.wrong!.map((x) => `${x.file} ${x.id} ${x.why}`).sort(), ["agency  zone", "calendar never days", "stop_times fast too_fast", "stop_times r1 times", "stops B place", "trips night unknown"]);
  assert.equal(L.publish(w.n!, "ben").why, "mistakes"); assert.equal(L.write(book(), "2026-12-01", "dee").why, "not_allowed");
  const g = L.write(book(), "2026-12-01", "ana"); assert.equal(L.publish(g.n!, "ana").why, "same_person"); assert.equal(L.publish(g.n!, "ben").ok, true); assert.equal(L.publish(g.n!, "ben").why, "already");
  const next = book(); next.lines[0]!.name = "New way"; const n = L.write(next, "2026-12-15", "ben"); assert.equal(L.publish(n.n!, "ana").ok, true);
  assert.equal(L.on("2026-11-30"), null); assert.equal(L.on("2026-12-14")!.lines[0]!.name, "Harbour to Hill"); assert.equal(L.on("2026-12-15")!.lines[0]!.name, "New way");
  assert.equal(L.publish(L.write(book(), "2026-11-19", "ana").n!, "ben").why, "day");                          // never for a day that has passed
});

test("the open feed goes out and comes back the same, inside a zip", async () => {
  const b = book(), back = await stUnzip(zip(tfFiles(b, "2026-12-01")), () => true);
  assert.equal(back["stop_times.txt"]!.split("\r\n")[5], "night,24:01:00,24:02:00,B,2");                        // after midnight the day goes on counting
  assert.equal(back["stops.txt"]!.split("\r\n")[2], 'B,"Market, ""Old Hall""",48.860000,2.350000,0');
  assert.ok(!back["stops.txt"]!.includes("Closed stop"));                                                    // a stop nothing serves is not offered
  assert.ok(!/driver|passenger|plate/i.test(Object.values(back).join()));
  const r = tfRead(back); assert.deepEqual(r.wrong, []); assert.deepEqual(r.book, { ...b, stops: b.stops.slice(0, 3) });
});

test("somebody else's feed is read, and what is missing is named and never made up", () => {
  const r = tfRead({ "agency.txt": "\uFEFFagency_name,agency_url,agency_timezone\nOther,https://o.example.org,Africa/Douala\n", "stops.txt": "stop_id,stop_name,stop_lat,stop_lon,location_type\nS,Station,4.05,9.7,1\n1,One,4.0500004,9.7,\n2,Two,-0.5,9.71,0\n3,Three,4.0600006,9.71,0\n",
    "routes.txt": "route_id,route_long_name,route_type\nR,Long way round,3\nQ,Cable car,6\n", "calendar_dates.txt": "service_id,date,exception_type\nd,20261230,1\nd,20261231,1\n", "trips.txt": "route_id,service_id,trip_id\nR,d,t1\nR,d,t2\n",
    "stop_times.txt": "trip_id,stop_sequence,stop_id,arrival_time,departure_time\nt1,20,3,,9:10:00\nt1,10,1,9:00:00,\nt2,1,1,9:00:00,9:00:00\nt2,2,3,,\nt2,3,1,9:30:00,9:30:00\n" });
  assert.equal(r.book.stops.length, 3); assert.deepEqual(r.book.stops.map((s) => s.place[0]), [4_050_000, -500_000, 4_060_001]);
  assert.deepEqual(r.book.runs[0]!.calls, [{ stop: "1", arrive: 9 * H, leave: 9 * H }, { stop: "3", arrive: 9 * H + 600, leave: 9 * H + 600 }]); assert.equal(r.book.runs[0]!.head, "Three");
  assert.deepEqual(tfDays(r.book.services[0]!), ["2026-12-30", "2026-12-31"]); assert.deepEqual(r.wrong, [{ file: "routes", id: "Q", why: "kind" }, { file: "stop_times", id: "t2", why: "times" }]);
  assert.deepEqual(tfRows('a,b\r\n"x\ny",2\r\n\r\n'), [{ a: "x\ny", b: "2" }]);
});

test("a stop's board shows the night run of the day before, and takes the same reported times", () => {
  const b = book(), now = Date.parse("2026-12-02T22:58:00Z") / 1000;                                          // 23:58 in Paris
  assert.deepEqual(tfBoard(b, "B", now).map((x) => [x.id, new Date(x.planned).toISOString().slice(11, 16)]), [["night|2026-12-02|1|in", "23:01"], ["night|2026-12-02|1|out", "23:02"]]);
  assert.deepEqual(tfBoard(b, "A", now).map((x) => x.way), ["out"]); assert.deepEqual(tfBoard(b, "C", now).map((x) => x.way), ["in"]); assert.equal(tfBoard(b, "A", now)[0]!.ramp, undefined);      // the hill has steps, so nobody is promised a step-free way there
  const flat = book(); flat.stops.forEach((x) => { x.step_free = true; }); assert.equal(tfBoard(flat, "A", now)[0]!.ramp, true);
  assert.equal(tfBoard(b, "B", Date.parse("2026-12-26T23:30:00Z") / 1000).length, 0);                           // Saturday night: nothing runs
  const board = new LiveArrivals(); for (const x of tfBoard(b, "B", now)) assert.equal(board.plan(x), true);
  assert.equal(board.take({ id: "f1", trip: tfTrip("night", "2026-12-02", 1, "out"), at: now * 1000, what: "expected", time: (now + 600) * 1000, by: "motion" }, now * 1000), true); assert.equal(board.row(tfTrip("night", "2026-12-02", 1, "out"), now * 1000)!.late, 6);      // 00:02 becomes 00:08
});

test("live times go out as the published messages, and an unknown run is never called on time", () => {
  const b = book(), start = tfAt("2026-12-02", 0, "Europe/Paris"), now = start + 8 * H, dec = (u: Uint8Array): string => Buffer.from(u).toString("hex");
  const got = tfRealtime(b, [{ run: "r1", day: "2026-12-02", heard: now - 30, calls: [{ call: 1, arrive: start + 8 * H + 8 * M, leave: start + 8 * H + 9 * M }, { call: 2, arrive: start + 8 * H + 10 * M }] }, { run: "night", day: "2026-12-02", heard: now - 9_000, off: true },
    { run: "spring", day: "2027-03-28", heard: now - 400, calls: [{ call: 0, leave: now }] }, { run: "gone", day: "2026-12-02", heard: now, off: true }], now, 180);
  assert.equal(dec(got), "0a0d0a03322e30100018f083bfd806125e0a0d72317c323032362d31322d30321a4d0a0e0a0272311a083230323631323032121b0802120908b40110d087bfd8061a0908b401108c88bfd80622014212180803121108c4ffffffffffffffff0110c888bfd80622014320d283bfd806122f0a106e696768747c323032362d31322d30321a1b0a130a056e696768741a083230323631323032200320c8bdbed806");       // read back with the published schema's own Python library, 29 December 2026: 3 minutes late at B, a minute early at C, the night run cancelled
});

test("a line that leaves every so many minutes is written once", () => {
  const w = { id: "L4a", line: "L4", service: "wk", head: "Hill", calls: [{ stop: "A", min: 0 }, { stop: "B", min: 5 }, { stop: "C", min: 11 }], first: 6 * H, last: 22 * H, every_min: 20 }, r = tfEvery(w)!;
  assert.equal(r.length, 49); assert.equal(r[48]!.id, "L4a-2200"); assert.equal(r[1]!.calls[2]!.arrive, 6 * H + 31 * M);     // 16 hours are 48 times 20 minutes, and the first
  assert.equal(tfEvery({ ...w, every_min: 0 }), null); assert.equal(tfEvery({ ...w, calls: [{ stop: "A", min: 2 }, { stop: "B", min: 5 }] }), null); assert.equal(tfEvery({ ...w, last: 5 * H }), null);
});

test("the cloud's copy and this one say the same", () => {
  const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/linefeed.v1.json", import.meta.url), "utf8")) as { books: Record<string, { book: TfBook; problems: unknown }>; days: string[]; at: [string, number, string, number][]; files: [string, string][]; live: { now: number; fresh_s: number; runs: TfLive[]; hex: string } };
  for (const [k, x] of Object.entries(V.books)) assert.deepEqual(tfProblems(x.book), x.problems, k);
  const good = V.books["good"]!.book; assert.deepEqual(tfDays(good.services[0]!), V.days); for (const [d, s, z, t] of V.at) assert.equal(tfAt(d, s, z), t, `${d} ${z}`);
  assert.deepEqual(tfFiles(good, "2026-12-01-3"), V.files); assert.equal(Buffer.from(tfRealtime(good, V.live.runs, V.live.now, V.live.fresh_s)).toString("hex"), V.live.hex);
});

test("what the boards heard goes to map apps, in any order and only the newest word", () => {
  const S = tfAt("2026-12-02", 0, "Europe/Paris"), now = S + 8 * H + 7 * M, id = (run: string, call: number, way: "in" | "out"): string => tfTrip(run, "2026-12-02", call, way), f = (n: number, trip: string, what: "expected" | "here" | "not_here" | "left" | "cancelled" | "not_cancelled", at: number, time?: number, by: "motion" | "staff" = "motion") => ({ id: `f${n}`, trip, what, at: at * 1000, by, ...(time === undefined ? {} : { time: time * 1000 }) });
  const facts = [f(1, id("r1", 0, "out"), "left", S + 8 * H + 60), f(2, id("r1", 1, "in"), "expected", now - 200, S + 8 * H + 5 * M), f(3, id("r1", 1, "in"), "here", now - 60), f(4, id("r1", 1, "in"), "expected", now - 30, now + 900), f(5, id("r1", 2, "in"), "expected", now - 40, now + 300), f(6, id("night", 0, "out"), "cancelled", now - 5_000), f(7, id("night", 0, "out"), "not_cancelled", now - 4_000), f(8, "another board's trip", "here", now), f(9, id("r1", 2, "in"), "expected", now + 50, now)];
  const want = [{ run: "r1", day: "2026-12-02", heard: now - 40, calls: [{ call: 0, leave: S + 8 * H + 60 }, { call: 1, arrive: now - 60 }, { call: 2, arrive: now + 300 }] }];      // the guess after it was here is not taken, nor a word from the future
  assert.deepEqual(tfHeard(facts, now), want); assert.deepEqual(tfHeard([...facts].reverse(), now), want);
  assert.deepEqual(tfHeard([f(1, id("night", 0, "out"), "cancelled", now - 5_000), f(2, id("r1", 1, "out"), "expected", now - 5_000, now + 60, "staff"), f(3, id("spring", 0, "out"), "left", now - 50), f(4, id("spring", 0, "in"), "here", now - 60), f(5, id("spring", 0, "in"), "not_here", now - 55)], now), [{ run: "night", day: "2026-12-02", heard: now - 5_000, off: true }, { run: "r1", day: "2026-12-02", heard: now, calls: [{ call: 1, leave: now + 60 }] }, { run: "spring", day: "2026-12-02", heard: now - 50, calls: [{ call: 0, leave: now - 50 }] }]);
});
