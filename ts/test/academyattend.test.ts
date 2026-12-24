import { test } from "node:test";
import assert from "node:assert/strict";
import { ClassDoor } from "../src/academyattend.js";
import { LiveAcademy } from "../src/academylive.js";
import type { AcRes } from "../src/academylive.js";
const ok = (r: AcRes): string => { assert.ok(r.ok, r.why); return r.id ?? ""; }, M = 60000, S = Date.parse("2027-02-01T09:00:00Z");
test("the door marks a class in a room, once, and those there for most of it have their certificate", () => {
  const A = new LiveAcademy("Microsoft (sample)", "max"); for (const [id, role] of [["olga", "owner"], ["ali", "author"], ["tom", "teacher"]] as const) ok(A.addPerson({ id, name: id, role }));
  const c = ok(A.build("ali", { title: "First aid", langs: ["en"], day: "2027-01-01" })); ok(A.addLesson("ali", c, { title: "In the hall", kind: "live", minutes: 60, text: { en: "Come to the hall." } })); ok(A.send("ali", c, "2027-01-01")); ok(A.decide("olga", c, true, "2027-01-02"));
  for (const id of ["ann", "ben", "cat", "dan"]) { ok(A.addPerson({ id, name: id, role: "learner" })); ok(A.assign("olga", { courses: [c], to: { kind: "person", id }, days: 60, day: "2027-01-03" })); ok(A.start(id, c, "2027-01-04")); }
  const l = ok(A.planLive("olga", { course: c, lesson: `${c}.l1`, teacher: "tom", start: S, minutes: 60, seats: 20, place: "Hall" })); for (const id of ["ann", "ben", "cat"]) ok(A.book(id, l));
  const D = new ClassDoor(A); D.place("door1", "Hall"); D.place("door2", "Shop");
  assert.equal(D.checkIn("r0", "ann", "door1", S).why, "off"); D.on = true;
  assert.equal(D.checkIn("r1", "ann", "door1", S - 16 * M).why, "no_class");             // the door opens 15 minutes before
  assert.equal(D.checkIn("r2", "ann", "door1", S - 5 * M).live, l); assert.equal(D.checkIn("r2", "ann", "door1", S - 4 * M).why, "again");
  assert.equal(D.checkIn("r3", "ben", "door2", S).why, "no_class");                      // another door
  assert.equal(D.checkIn("r4", "ben", "door1", S + 10 * M).live, l);                     // 50 of 60 minutes is 83%: present
  assert.equal(D.checkIn("r5", "cat", "door1", S).live, l); D.checkOut("cat", S + 47 * M);   // 47 of 60 is 78%, under 80%
  assert.equal(D.checkIn("r6", "dan", "door1", S).why, "no_class");                      // not booked
  assert.deepEqual(D.close(S + 59 * M, "2027-02-01"), []);
  assert.deepEqual(D.close(S + 60 * M, "2027-02-01"), [{ live: l, present: ["ann", "ben"], absent: ["cat"] }]); assert.deepEqual(D.close(S + 61 * M, "2027-02-01"), []);
  assert.deepEqual(["ann", "ben", "cat"].map((p) => A.certsOf(p).length), [1, 1, 0]);
});
