/** The rarer cases of tours, tables, appointments, classes and rooms for a guest (ts/src/bookout.ts, bookcare.ts, bookroom.ts), each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import type { CarePart } from "../src/bookcare.js";
import type { BcLook } from "../src/bookcust.js";
import { mpOpen } from "../src/bookhub.js";
import type { OutPart } from "../src/bookout.js";
import type { RoomPart } from "../src/bookroom.js";

const T0 = Date.parse("2027-03-01T08:00:00Z") / 1000, D = 86400;   // a Monday, 10:00 in Kigali
/** The service's earlier part, inside its full page (ts/src/offerview.ts). */
const older = (p: unknown): unknown => (p as { part?: unknown }).part ?? p;
function make() {
  let t = T0, net = true, n = 0; const w = (k: string, v: Record<string, string | number> = {}): string => `${k}(${Object.values(v).join()})`, look = { t: w, esc: (s: string) => s, icon: () => "", lang: "en", locale: "en", money: (x: number) => `$${(x / 100).toFixed(2)}`, num: (x: number) => String(x) } as unknown as BcLook;
  const H = mpOpen({ look: () => look, me: "me", by: "op", online: () => net, now: () => t, zone: () => "Africa/Kigali", currency: () => "USD", unit: () => 100, code: () => `C${++n}` });
  const pay = (a = "pay"): number => { const r = H.act(a); if (r?.do !== "pay") throw new Error((older(H.part()) as { S: { why: string } }).S.why || JSON.stringify(r)); assert.ok(H.part().paid(r.order, r.amount, "p")); assert.equal(H.part().paid(r.order, r.amount, "p"), false); return r.amount; };
  return { H, O: older(H.part("tour")) as OutPart, C: older(H.part("appointment")) as CarePart, R: older(H.part("space")) as RoomPart, go: (s: number): void => { t = s; }, off: (x: boolean): void => { net = !x; }, pay };
}
test("a sight pass: each sight on a day it is open, and what is closed is not paid", () => {
  const { H, O, pay, off } = make(); H.start("tour"); H.act("pass"); assert.equal(O.S.day, "2027-03-02"); assert.ok(!H.html().includes("bc_z_off(Sea"));   // Tuesday and Wednesday: four of the five, the art house is shut on Tuesday, and a day has two sights
  assert.ok(H.html().includes("bc_z_off(Palm Garden)")); assert.ok(H.html().includes("City Art House")); H.input("stay", "3"); assert.ok(!H.html().includes("bc_z_off")); H.input("stay", "1"); H.input("day", "2027-03-08"); assert.ok(H.html().includes("bc_z_off(Sea Museum, Palm Garden, City Art House)"));   // Monday: the museum and the art house are shut
  off(true); assert.equal(H.act("paypass"), null); off(false); assert.equal(pay("paypass"), 4400);   // (12 + 10) x 2 guests
  assert.equal(H.order(O.S.id)!.state, "booked"); assert.ok(H.html().includes("Old Fort, Harbour Tower")); H.act("open:cancel"); assert.deepEqual(H.act("cancel"), { do: "back", order: O.S.id, amount: 4400 });
  H.start("tour"); H.act("pass"); for (const s of ["fort", "sea", "garden", "tower", "art"]) H.input(`sight:${s}`, "", false); assert.ok(!H.html().includes("mp:paypass")); assert.equal(H.act("paypass"), null);
});
test("a parent's yes: medicine needs an adult first, and nothing is written offline", () => {
  const { H, O, off } = make(); H.start("tour"); H.act("child"); H.input("medicine", "", true); assert.ok(H.html().includes("bc_z_medicine_first") && !H.html().includes("mp:kid:goes")); H.act("kid:goes"); assert.equal(O.child, ""); H.input("carries", "teacher"); off(true); H.act("kid:goes"); assert.equal(O.child, ""); off(false); H.act("kid:goes"); assert.ok(H.html().includes("bc_z_goes(Leo)")); H.act("child_again"); H.act("kid:stays"); assert.ok(H.html().includes("bc_z_stays(Leo)")); assert.equal(H.made().length, 0);
});
test("closed streets: a stop like it where there is one, and the lost minutes back", () => {
  const { H, O } = make(); O.sample("tour_route"); H.now = "tour"; assert.ok(H.html().includes("bc_z_route(Harbour Gate, Fish Market,$9.00)"));   // 24.00 x 45 of 120 minutes
  const id = O.S.id; assert.deepEqual(H.act("choose:route"), { do: "back", order: id, amount: 900 }); assert.equal(H.order(id)!.state, "booked"); H.act("open:cancel"); assert.deepEqual(H.act("cancel"), { do: "back", order: id, amount: 1500 });   // the rest of 24.00
});
test("a large party at two tables, the table of last time, rain, and menus until the day before", () => {
  const { H, O, go, pay } = make(); H.start("table"); H.act("one:hill"); H.input("day", "2027-03-04"); H.input("n", "9"); assert.ok(H.html().includes("bc_z_joined(2)")); assert.equal(pay(), 22500); let m = O.more.get(O.S.id)!; assert.deepEqual([m.table, ...m.joined].sort(), ["3", "4"]);   // 9 x 25.00, tables for 4 and 6
  const at = H.order(O.S.id)!.at; assert.equal(O.tables.get("hill")!.isFree("3", at, at + 60), false); assert.ok(!H.html().includes("mp:open:more")); H.act("open:menus"); H.input("fish", "5"); assert.equal(H.act("menus"), null); assert.equal(m.menus!.changes, 0); H.input("stew", "4"); H.act("menus"); assert.equal(m.menus!.count(), 9); go(at - D + 1); H.act("open:menus"); assert.ok(H.html().includes("bc_z_menus_over")); H.act("menus"); assert.equal(m.menus!.changes, 2);
  go(at - D); H.act("cancel"); assert.equal(H.order(O.S.id)!.back, 22500); for (const x of ["3", "4"]) assert.ok(O.tables.get("hill")!.isFree(x, at, at + 60));
  go(T0); H.start("table"); H.act("one:grill"); H.input("day", "2027-03-04"); H.input("n", "2"); H.input("same", "", true); assert.ok(H.html().includes("bc_z_same_ok")); H.act("pay"); assert.equal(O.more.get(O.S.id)!.table, "3"); H.start("table"); H.act("one:grill"); H.input("day", "2027-03-04"); H.input("same", "", true); assert.ok(H.html().includes("bc_z_same_busy")); H.act("pay"); assert.notEqual(O.more.get(O.S.id)!.table, "3");
  O.sample("dine_rain"); const o = H.order(O.S.id)!, was = o.at; assert.ok(H.html().includes("bc_z_rain(07:30 PM)")); H.act("choose:in"); assert.equal(o.at, was + 1800); m = O.more.get(o.id)!; const P = O.tables.get("hill")!; assert.equal(P.isFree(m.table, o.at, o.at + 60), false); H.act("open:cancel"); H.act("cancel"); assert.ok(P.isFree(m.table, o.at, o.at + 60)); O.sample("dine_rain"); assert.deepEqual(H.act("choose:money"), { do: "back", order: O.S.id, amount: 5000 });
});
test("six treatments with one person, each still free a day before", () => {
  const { H, C, go, pay } = make(); H.start("appointment", "2027-03-02"); H.act("one:back"); assert.ok(H.html().includes("bc_z_visits()")); assert.equal(pay(), 7200); const o = H.order(C.S.id)!, l = C.more.get(o.id)!.days; assert.equal(l.length, 6); assert.ok(l.every((x, i) => (i === 0 || x - l[i - 1]! === 3 * D) && new Date(x * 1000).getUTCDay() !== 0));   // 6 x 12.00, three days apart, never on Sunday
  go(l[2]!); H.act(`order:${o.id}`); H.act("open:cancel"); assert.deepEqual(H.act("cancel"), { do: "back", order: o.id, amount: 3600 });   // three of six are left
});
test("a monthly plan pays by the day, and next month only after a yes", () => {
  const { H, C, go, pay } = make(); go(T0 + 14 * D); H.start("class"); H.act("plan"); H.act("planpick:all"); assert.equal(pay("buyplan"), 1919); assert.equal(H.trips(), "");   // 15 March: 17 of 31 days of 35.00
  assert.equal(C.next_bill(), 3500); H.act("planpause"); assert.equal(C.next_bill(), 2683); H.act("planend"); assert.equal(C.next_bill(), 0); assert.ok(H.html().includes("bc_z_ended(Wed, Mar 31)")); H.act("plankeep"); assert.equal(C.next_bill(), 2683); assert.equal(H.act("buyplan"), null);   // April: 23 of 30 days
});
test("a recording only for who booked, a certificate by the lessons, and a room without steps when the lift is broken", () => {
  const { H, C, R } = make(); H.part("class").sample("klass_record"); H.now = "class"; assert.ok(H.html().includes("bc_z_minutes(0,20)") && H.html().includes("bc_z_minutes(26,60)")); H.act("back"); assert.equal(C.S.at, "order"); H.order(C.S.id)!.state = "cancelled"; H.act("record"); assert.ok(!H.html().includes("bc_z_minutes"));
  H.part("class").sample("klass_cert"); assert.ok(H.html().includes("bc_z_lessons(9,10)")); H.part("class").sample("klass_cert_not"); assert.ok(H.html().includes("bc_z_missed(5)"));   // two lessons were before this guest joined
  H.part("space").sample("room_broken"); H.now = "space"; const o = H.order(R.S.id)!, code = o.codes[0]!.code; assert.ok(H.html().includes("bc_z_lift(Garden Studio)")); H.act("choose:room"); const m = R.more.get(o.id)!; assert.deepEqual([m.of, o.title], ["studio", "Garden Studio"]); assert.ok(R.P.isFree("loft", m.from, m.to) && !R.P.isFree("studio", m.from, m.to)); assert.equal(R.D.in(code, "loft", m.from), false); assert.ok(R.D.in(code, "studio", m.from));
  H.part("space").sample("room_broken"); assert.equal(H.order(R.S.id)!.state, "booked");
});
