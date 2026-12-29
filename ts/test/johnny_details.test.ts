// What a customer is asked before a booking (LynkBooking section 8). Every expected answer is worked by hand beside it. Names and numbers are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { wdAge, wdCount, wdFields, wdNames, wdOpen, wdPerson, wdReady, wdSet, wdWhy } from "../src/bookwho.js";
import type { WdNeed, WdPerson } from "../src/bookwho.js";

const TODAY = "2027-03-01", need = (x: Partial<WdNeed>): WdNeed => ({ svc: "bus", n: 1, kids: 0, border: false, vehicle: false, first: "2027-04-05", until: "2027-04-06", ...x });
const one = (x: Partial<WdPerson> = {}): WdPerson => ({ ...wdPerson(), given: "Amina", family: "Otieno", y: "1990", m: "2", d: "18", ...x });
const reach = { tel: "7", tel_ok: true, mail: "a@example.com", mail_ok: true };

test("DET-01 each service asks only what it needs", () => {
  assert.deepEqual([...wdFields(need({}))], [], "a bus at home: names and contact only"); assert.deepEqual([...wdFields(need({ border: true }))], ["born", "nat", "doc"]);
  assert.deepEqual([...wdFields(need({ svc: "ferry", vehicle: true }))], ["born", "plate"]); assert.deepEqual([...wdFields(need({ svc: "car", vehicle: true }))], ["born", "licence", "note"]); assert.deepEqual([...wdFields(need({ svc: "car" }))], ["born", "note"], "a bicycle needs no licence");
  assert.deepEqual([...wdFields(need({ svc: "table" }))], ["occasion", "note"]); assert.equal(wdCount(need({ n: 4 })), 4); assert.equal(wdCount(need({ svc: "hotel", n: 4 })), 1, "the main guest speaks for the room"); assert.equal(wdCount(need({ n: 10 })), 1, "from 10 people the leader and a list");
});
test("DET-02 over a border: the number, its country and its last day, or later; never compared", () => {
  const n = need({ border: true }), p = one({ nat: "KE", no: "ab 123-456", from: "KE", ey: "2027", em: "4", ed: "6" }); assert.equal(wdWhy(p, n, TODAY, false), null, "good on the last day itself");
  assert.equal(wdWhy({ ...p, ed: "5" }, n, TODAY, false), "old"); assert.equal(wdWhy({ ...p, no: "AB1" }, n, TODAY, false), "no", "3 signs, 5 needed"); assert.equal(wdWhy({ ...p, from: "" }, n, TODAY, false), "from"); assert.equal(wdWhy({ ...p, ed: "31" }, n, TODAY, false), "until", "April has 30 days"); assert.equal(wdWhy({ ...p, nat: "" }, n, TODAY, false), "nat");
  assert.equal(wdWhy(one({ nat: "KE", later: true }), n, TODAY, false), null); assert.deepEqual(wdOpen({ ...wdSet(), people: [one({ later: true })] }, n), { docs: 1, names: false });
});
test("DET-03 a child's ticket fits the date of birth on the day of the trip", () => {
  const n = need({ svc: "ferry", n: 2, kids: 1 }); assert.equal(wdAge("2015-04-05", "2027-04-05"), 12); assert.equal(wdAge("2015-04-06", "2027-04-05"), 11, "12 only tomorrow");
  const kid = one({ y: "2015", m: "4", d: "6" }); assert.equal(wdWhy(kid, n, TODAY, true), null); assert.equal(wdWhy({ ...kid, d: "5" }, n, TODAY, true), "age", "12 on the day: an adult's ticket"); assert.equal(wdWhy(kid, n, TODAY, false), "age"); assert.equal(wdWhy(one({ y: "2027", m: "3", d: "2" }), n, TODAY, true), "born", "not born yet");
});
test("DET-04 nothing is booked before the names and a way to reach the buyer are there", () => {
  const s = { ...wdSet(), ...reach, people: [one()] }; assert.equal(wdReady(s, need({}), TODAY), true); assert.equal(wdReady({ ...s, tel_ok: false }, need({}), TODAY), false); assert.equal(wdReady({ ...s, mail_ok: false }, need({}), TODAY), false); assert.equal(wdReady(s, need({ n: 2 }), TODAY), false, "the second traveller has no name");
  const boat = need({ svc: "ferry", vehicle: true }); assert.equal(wdReady(s, boat, TODAY), false, "the plate is missing"); assert.equal(wdReady({ ...s, plate: "KBC 123A" }, boat, TODAY), true);
});
test("DET-05 a group of 12: the leader, and 11 names now or later", () => {
  const n = need({ svc: "train", n: 12 }), names = Array.from({ length: 11 }, (_, i) => `Guest${"abcdefghijk"[i]} Otieno`), s = { ...wdSet(), ...reach, people: [one()], names: names.join("\n") }; assert.equal(wdReady(s, n, TODAY), true); assert.equal(wdReady({ ...s, names: names.slice(1).join("\n") }, n, TODAY), false, "10 of 11");
  assert.equal(wdNames(`${names[0]}\nDaniel\n`).bad, 2); assert.equal(wdReady({ ...s, names: "", names_later: true }, n, TODAY), true); assert.equal(wdOpen({ ...s, names_later: true }, n).names, true);
});
