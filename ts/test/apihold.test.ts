/** What the services hand in for LynkAPI. Every expected figure is worked by hand beside it, and every row is checked against the
 *  published field list. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ahMarks, ahPlaces, ahRules, ahTimetable, ahUnits } from "../src/apihold.js";
import type { AhRow } from "../src/apihold.js";
import { LiveGuard } from "../src/guardlive.js";
import { LiveGuardCare } from "../src/guardcare.js";
import { LiveProperty } from "../src/propertylive.js";
import { LiveSchool } from "../src/schoollive.js";
import { LiveTimetable } from "../src/schooltime.js";

const root = new URL(import.meta.url).pathname.split("/ts/")[0];
const GIVES = JSON.parse(readFileSync(`${root}/catalog/api-fields.v1.json`, "utf8")).gives as Record<string, Record<string, string>>;
const only = (rows: AhRow[], scope: string, ...never: string[]) => {
  assert.ok(rows.length); for (const r of rows) assert.deepEqual(Object.keys(r).sort(), Object.keys(GIVES[scope]!).sort());
  for (const n of never) assert.ok(!JSON.stringify(rows).includes(n), n);
};

test("a school hands in its approved timetable and counts of marks, never who", () => {
  const s = new LiveSchool([{ id: "head", name: "Ama", role: "head" }, { id: "off", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }], () => "2026-09-07", () => 1);
  const term = s.addTerm("head", "Term 1", "2026-09-07", "2026-12-18").id!, cls = s.addClass("off", "4A", "tia", [{ subject: "Maths", teacher: "tia" }]).id!;
  const kids = ["Zoe", "Kai", "Lea", "Max", "Ida", "Noa"].map((name) => s.enrol("off", { name, adult: false, cls }).id!);
  const w = s.addWork("tia", { cls, subject: "Maths", term, title: "Fractions", max: 20, weight: 1000 }).id!;
  [18, 11, 15, 7].forEach((p, i) => assert.ok(s.mark("tia", w, kids[i]!, p).ok));
  assert.deepEqual(ahMarks(s), [{ id: w, group: "4A", subject: "Maths", term, most_points: 20, marked: 4, waiting: 2, average_bp: null }]);     // four marks: no average
  s.propose("quiz", w, kids[5]!, 20); assert.equal(ahMarks(s)[0]!.marked, 4);                                                               // a proposed mark still waits
  assert.ok(s.mark("tia", w, kids[4]!, 12).ok);
  assert.equal(ahMarks(s)[0]!.average_bp, 6300);                                                                                            // 18+11+15+7+12 = 63 of 100
  only(ahMarks(s), "school:marks.read", "Zoe", "Tia", "tia", "Fractions");
  const T = new LiveTimetable(s, 5, 6); T.addRoom("head", "R1", 30);
  const id = T.save("off", [{ cls, subject: "Maths", teacher: "tia", room: "R1", day: 0, period: 2 }]).id!;
  assert.deepEqual(ahTimetable(T), []);                                                                                                     // a draft is not a timetable
  assert.ok(T.approve(id, "head").ok);
  assert.deepEqual(ahTimetable(T), [{ id: `${cls}.0.2`, group: "4A", subject: "Maths", room: "R1", weekday: 0, period: 2 }]);
  only(ahTimetable(T), "school:timetable.read", "tia");
});

test("a landlord hands in places and units, never a name or a tenant", () => {
  const h = new LiveProperty([{ id: "own", name: "own", role: "owner" }, { id: "man", name: "man", role: "manager" }], () => "2026-02-10");
  const place = h.addPlace("man", { name: "River House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01" }).id!;
  const a = h.addUnit("man", { place, name: "Flat 4", kind: "home", area: 5000 }).id!, b = h.addUnit("man", { place, name: "Flat 5", kind: "home", area: 4000 }).id!;
  assert.ok(h.offUse("man", b, "repair", "2026-02-01").ok);
  assert.deepEqual(ahPlaces(h), [{ id: place, kind: "building", country: "US", currency: "USD", units: 2, free: 1 }]);                       // one is empty, one is out of use
  assert.deepEqual(ahUnits(h).map((u) => [u.id, u.place, u.area, u.status, u.free_from]), [[a, place, 5000, "empty", null], [b, place, 4000, "off", null]]);
  only(ahPlaces(h), "property:properties.read", "River", "ann"); only(ahUnits(h), "property:units.read", "Flat");
});

test("LynkGuard hands in when it warns, never the area itself or a thing the cloud does not know", () => {
  const g = new LiveGuard([{ id: "omar", role: "owner" }], () => 1_800_000_000), k = new LiveGuardCare(g, () => undefined, () => ({ service: "ok", unsafe: false }));
  assert.ok(k.protectThing({ unit: "drill", type: "tool", by: "omar" }).ok); assert.ok(k.protectThing({ unit: "car", type: "car", by: "omar" }).ok);
  assert.deepEqual(ahRules(g, (u) => (u === "car" ? "LOAST-1" : null)), [{ id: "LOAST-1", moved_m: 100, from_minute: null, until_minute: null, has_area: false }]);
  only(ahRules(g, (u) => u), "guard:rules.read", "omar", "lat");
});
