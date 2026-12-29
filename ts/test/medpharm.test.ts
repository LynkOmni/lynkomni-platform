/** The pharmacy (MED, section 121.12). Every expected figure is worked by hand beside it (TST-001). Samples, never medical advice. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMed } from "../src/medcare.js";
import type { MedList } from "../src/medcare.js";
import { LivePharmacy } from "../src/medpharm.js";
import type { MedParcel } from "../src/medpharm.js";
import { medPrivate } from "../src/medreach.js";

const D = 1440, T0 = 29_000_000;
const TEAM = [{ id: "ama", role: "doctor" }, { id: "nia", role: "nurse" }, { id: "rex", role: "reception" }, { id: "pia", role: "pharmacist" }, { id: "pol", role: "pharmacist" }, { id: "cl", role: "clinical_lead" }] as const;
const LIST: MedList = { day: T0, of: { amox: ["penicillin"], ibu: ["anti"], para: ["para"], warf: ["thin"], morph: ["opioid"] }, clash: [["thin", "anti"]], two_people: ["morph"] };
const ok = <X extends { ok: boolean }>(x: X): Extract<X, { ok: true }> => { assert.ok(x.ok, JSON.stringify(x)); return x as Extract<X, { ok: true }>; };
const why = (x: { ok: boolean; why?: string }): string | undefined => { assert.equal(x.ok, false, "it should have been refused"); return x.why; };
const place = () => {
  const c = { t: T0 }, sent: MedParcel[] = [], orders: unknown[] = [];
  const M = new LiveMed("a", TEAM, () => c.t, { list: LIST }), P = new LivePharmacy(M, (x) => { sent.push(x); return true; }, (o) => { orders.push(o); return true; });
  const person = () => ok(M.register("rex", { ref: "v" })).p;
  const rx = (p: string, item: string, qty: number, reason?: string, days?: number) => { c.t++; return ok(M.prescribe("ama", p, item, qty, reason, "1 a day", days)).id; };
  return { c, sent, orders, M, P, person, rx };
};

test("the pack in the hand must be the pack the shelf asks for; the one that ends first goes first", () => {
  const { M, P, person, rx } = place(), p = person();
  ok(M.receive("pia", "para", "LATE", 100, T0 + 90 * D)); ok(M.receive("pia", "para", "SOON", 15, T0 + 20 * D));
  const id = rx(p, "para", 20);
  assert.deepEqual(P.take(id), { from: [{ batch: "SOON", qty: 15 }, { batch: "LATE", qty: 5 }], short: 0 }); // 15 of the first, 20 - 15 = 5 of the next
  assert.equal(why(P.pack("pia", id, ["LATE"])), "wrong_pack"); assert.equal(why(P.pack("pia", id, [])), "wrong_pack"); assert.equal(why(P.pack("rex", id, ["SOON", "LATE"])), "role");
  assert.equal(P.usable("para"), 115); ok(P.pack("pia", id, ["LATE", "SOON"])); assert.equal(P.usable("para"), 95); // 115 - 20
  assert.equal(why(P.pack("pia", id, ["LATE"])), "not_enough"); // nothing is owed any more
  assert.equal(why(P.handOver("pia", id, false)), "ask_the_name"); ok(P.handOver("pia", id, true)); assert.equal(LivePharmacy.state(M.rx()[0]!), "handed"); assert.equal(why(P.handOver("pia", id, true)), "unknown");
});

test("part now, the rest stays owed and is given once", () => {
  const { M, P, person, rx } = place(), p = person(); ok(M.receive("pia", "para", "A", 12, T0 + 90 * D)); const id = rx(p, "para", 30);
  assert.equal(P.take(id).short, 18); // 30 - 12
  assert.equal(ok(P.pack("pia", id, ["A"])).short, 18); assert.equal(P.waiting().length, 0, "it is in the bag"); ok(P.handOver("pia", id, true));
  assert.equal(LivePharmacy.state(M.rx()[0]!), "part"); assert.equal(P.waiting()[0]!.left, 18); assert.equal(why(P.pack("pia", id, ["A"])), "not_enough");
  ok(M.receive("pia", "para", "B", 50, T0 + 90 * D)); ok(P.pack("pia", id, ["B"])); assert.equal(P.usable("para"), 32); // 50 - 18
  ok(P.handOver("pia", id, true)); assert.equal(M.rx()[0]!.left, 0); assert.equal(P.waiting().length, 0);
});

test("an allergy written down after the prescription stops it at the counter until the doctor answers", () => {
  const { M, P, person, rx } = place(), p = person(); ok(M.receive("pia", "amox", "A", 99, T0 + 90 * D)); const id = rx(p, "amox", 21);
  ok(M.allergy("pia", p, "penicillin")); assert.deepEqual(M.news(M.rx()[0]!), ["allergy:penicillin"]); assert.equal(why(P.pack("pia", id, ["A"])), "warning"); assert.equal(why(M.dispense("nia", id)), "warning", "the clinic tablet too");
  assert.equal(why(P.ask("pia", id, " ")), "reason"); ok(P.ask("pia", id, "New allergy")); assert.equal(why(P.pack("pia", id, ["A"])), "asked"); assert.equal(why(P.ask("pia", id, "again")), "unknown");
  assert.equal(why(P.answer("pia", id, true, "fine")), "role", "a pharmacist never answers their own question"); assert.equal(why(P.answer("ama", id, true, "")), "reason");
  ok(P.answer("ama", id, true, "Test was negative")); assert.deepEqual(M.news(M.rx()[0]!), []); ok(P.pack("pia", id, ["A"]));
  const no = rx(p, "amox", 5, "known"); ok(P.ask("pia", no, "Sure?")); ok(P.answer("ama", no, false, "Changed my mind")); assert.equal(why(P.pack("pia", no, ["A"])), "stopped"); assert.equal(P.waiting().length, 0);
});

test("a clash the doctor accepted on one medicine is not asked again on the other", () => {
  const { M, P, person, rx } = place(), p = person(); ok(M.receive("pia", "warf", "W", 50, T0 + 90 * D)); ok(M.receive("pia", "ibu", "I", 50, T0 + 90 * D));
  const w = rx(p, "warf", 10); assert.deepEqual(M.prescribe("ama", p, "ibu", 6), { ok: false, why: "warning", warnings: ["clash:warf"], list_day: T0 }); const i = rx(p, "ibu", 6, "Two days only");
  ok(P.pack("pia", w, ["W"])); ok(P.pack("pia", i, ["I"]));
});

test("a controlled medicine: two people, and a book that adds up line by line", () => {
  const { M, P, person, rx } = place(), p = person(); ok(M.receive("pia", "morph", "M", 40, T0 + 90 * D)); const id = rx(p, "morph", 6);
  assert.equal(why(P.pack("pia", id, ["M"])), "second_person"); assert.equal(why(P.pack("pia", id, ["M"], "pia")), "second_person"); assert.equal(why(P.pack("pia", id, ["M"], "rex")), "second_person"); ok(P.pack("pia", id, ["M"], "nia"));
  assert.equal(why(P.count("pia", "M", 34)), "second_person", "even when it agrees"); assert.equal(ok(P.count("pia", "M", 34, "pol")).diff, 0); // 40 - 6
  assert.equal(why(P.count("pia", "M", 33, "pol")), "reason"); assert.equal(ok(P.count("pia", "M", 33, "pol", "broken")).diff, -1);
  assert.equal(why(P.throwAway("pia", "M", "damaged")), "second_person"); assert.equal(ok(P.throwAway("pia", "M", "damaged", "pol")).qty, 33);
  assert.deepEqual(P.book("morph").map((l) => [l.kind, l.qty, l.balance, l.by, l.second]), [["in", 40, 40, "pia", null], ["out", -6, 34, "pia", "nia"], ["counted", 0, 34, "pia", "pol"], ["counted", -1, 33, "pia", "pol"], ["thrown", -33, 0, "pia", "pol"]]);
});

test("a recall: nothing more leaves, not even a packed bag, and everyone who received it is told once", () => {
  const { M, P, person, rx } = place(), [a, b, c] = [person(), person(), person()]; ok(M.receive("pia", "para", "BAD", 60, T0 + 90 * D)); ok(M.receive("pia", "para", "GOOD", 60, T0 + 200 * D));
  const x = rx(a, "para", 10), y = rx(b, "para", 10), z = rx(c, "para", 10); ok(P.pack("pia", x, ["BAD"])); ok(P.handOver("pia", x, true)); ok(P.pack("pia", y, ["BAD"]));
  assert.equal(ok(P.recall("pia", "BAD", "Maker's notice 12")).people, 2); ok(P.recall("pia", "BAD", "again")); assert.equal(P.recalls().length, 1);
  assert.equal(why(P.handOver("pia", y, true)), "held"); assert.equal(why(P.toDoor("pia", y, true)), "held"); assert.deepEqual(P.toTell("BAD").map((q) => q.here).sort(), [false, true]);
  ok(P.unpack("pia", y)); assert.equal(P.toTell("BAD").length, 1, "the second person never had it"); assert.equal(M.stock().find((q) => q.batch === "BAD")!.left, 50); // 60 - 10 - 10 + 10
  assert.deepEqual(P.take(y).from, [{ batch: "GOOD", qty: 10 }]); assert.deepEqual(P.take(z).from, [{ batch: "GOOD", qty: 10 }]);
  assert.equal(why(P.letGo("pol", "BAD", "looks fine")), "recall"); ok(P.told("pia", "BAD", a)); ok(P.told("pia", "BAD", a)); assert.equal(M.kinds("told").length, 1); assert.equal(why(P.told("pia", "BAD", c)), "unknown");
});

test("a held pack is let go only by somebody else", () => {
  const { M, P } = place(); ok(M.receive("pia", "para", "A", 10, T0 + 90 * D)); ok(M.hold("pia", "A", "looks_wrong")); assert.equal(P.usable("para"), 0);
  assert.equal(why(P.letGo("pia", "A", "fine")), "second_person"); assert.equal(why(P.letGo("nia", "A", "fine")), "role"); ok(P.letGo("cl", "A", "Checked with the maker")); assert.equal(P.usable("para"), 10);
});

test("what ends soon, what has ended, and a delivery that does not fit its batch", () => {
  const { c, M, P } = place(); ok(M.receive("pia", "para", "A", 10, T0 + 30 * D)); ok(M.receive("pia", "para", "B", 10, T0 + 61 * D));
  assert.deepEqual(P.soon().map((b) => b.batch), ["A"]); // 60 days: 30 is inside, 61 is not
  assert.equal(why(M.receive("pia", "amox", "A", 5, T0 + 30 * D)), "other_pack"); assert.equal(why(M.receive("pia", "para", "A", 5, T0 + 31 * D)), "other_pack"); assert.equal(why(M.receive("pia", "para", "C", 5, T0)), "out_of_date");
  c.t = T0 + 30 * D; assert.deepEqual(P.ended().map((b) => b.batch), ["A"]); assert.equal(P.usable("para"), 10); assert.equal(ok(P.throwAway("pia", "A", "ended")).qty, 10); assert.equal(P.ended().length, 0);
});

test("running low: what is coming is counted, so nothing is ordered twice, and the supplier sees no patient", () => {
  const { M, P, orders } = place(); ok(M.receive("pia", "para", "A", 30, T0 + 90 * D)); ok(P.level("pia", "para", 50, 200)); assert.equal(why(P.level("pia", "para", 50, 50)), "whole_number");
  assert.deepEqual(P.low(), [{ item: "para", usable: 30, min: 50, coming: 0, order: 170 }]); // 200 - 30
  const o = ok(P.order("pia", [{ item: "para", qty: 170 }])); assert.equal(P.low()[0]!.order, 0); assert.deepEqual(orders, [{ ref: "O-A-1", lines: [{ item: "para", qty: 170 }] }]);
  ok(M.receive("pia", "para", "B", 170, T0 + 300 * D)); ok(P.here("pia", o.ref)); ok(P.here("pia", o.ref)); assert.equal(P.coming("para"), 0); assert.deepEqual(P.low(), []);
});

test("a refused order is never waited for, and two tablets never give the same number", () => {
  const { M, P } = place(); ok(M.receive("pia", "para", "A", 30, T0 + 90 * D)); ok(P.level("pia", "para", 50, 200)); const o = ok(P.order("pia", [{ item: "para", qty: 170 }])); assert.equal(P.coming("para"), 170);
  P.agreed = () => [{ item: "para", qty: 100 }]; assert.deepEqual([P.coming("para"), P.low()[0]!.order], [100, 0]);          // 30 + 100 is over 50
  P.agreed = () => []; assert.deepEqual([P.coming("para"), P.low()[0]!.order], [0, 170]);                                    // refused: 200 - 30 is asked again
  assert.equal(ok(P.order("pia", [{ item: "para", qty: 1 }], `${o.ref}-R`)).ref, "O-A-1-R"); assert.equal(ok(P.order("pia", [{ item: "para", qty: 1 }])).ref, "O-A-2");
});

test("about to run out: drafted by the pharmacy, decided by a doctor, checked again as new", () => {
  const { c, M, P, person, rx } = place(), p = person(); ok(M.receive("pia", "amox", "A", 99, T0 + 200 * D)); const id = rx(p, "amox", 30, undefined, 30); ok(P.pack("pia", id, ["A"])); ok(P.handOver("pia", id, true));
  c.t += 22 * D; assert.equal(P.endingSoon(7).length, 0); c.t += D; assert.equal(P.endingSoon(7).length, 1); // 30 - 23 = 7 days left
  assert.equal(why(P.askAgain("nia", id)), "role"); ok(P.askAgain("pia", id)); assert.equal(why(P.askAgain("pia", id)), "already_asked"); assert.equal(P.endingSoon(7).length, 0); assert.equal(why(P.answerAgain("pia", id, true)), "role");
  ok(M.allergy("nia", p, "penicillin")); assert.deepEqual(P.answerAgain("ama", id, true), { ok: false, why: "warning", warnings: ["allergy:penicillin"] }); assert.equal(why(P.answerAgain("ama", id, false)), "reason");
  ok(P.answerAgain("ama", id, true, "Negative test")); assert.equal(P.refills().length, 0); assert.equal(M.rx().length, 2); assert.equal(M.rx()[1]!.days, 30);
});

test("to the door: only with a yes, once, and the parcel says nothing about what is inside", () => {
  const { M, P, sent, person, rx } = place(), p = person(); ok(M.receive("pia", "para", "A", 30, T0 + 90 * D)); const id = rx(p, "para", 10); ok(P.pack("pia", id, ["A"]));
  assert.equal(why(P.toDoor("pia", id, false)), "needs_a_yes"); const r = ok(P.toDoor("pia", id, true)); assert.equal(why(P.toDoor("pia", id, true)), "unknown"); assert.equal(why(P.handOver("pia", id, true)), "unknown");
  assert.equal(sent.length, 1); assert.deepEqual(Object.keys(sent[0]!), ["ref"]); assert.deepEqual(medPrivate(sent[0]), []); assert.deepEqual(medPrivate(LivePharmacy.message("Hope")), []);
  assert.equal(LivePharmacy.state(M.rx()[0]!), "on_the_way"); ok(P.delivered(r.ref)); ok(P.delivered(r.ref)); assert.equal(M.kinds("handed").length, 1);
});

test("two devices with no internet join to one truth", () => {
  const { M, P, person, rx } = place(), p = person(); ok(M.receive("pia", "para", "A", 30, T0 + 90 * D)); const id = rx(p, "para", 10);
  const M2 = new LiveMed("b", TEAM, () => T0 + 50, { list: LIST }), P2 = new LivePharmacy(M2); M2.join(M.log.all()); ok(P2.recall("pol", "A", "notice")); ok(P.pack("pia", id, ["A"]));
  M.join(M2.log.all()); M2.join(M.log.all()); for (const x of [P, P2]) { assert.equal(x.usable("para"), 0); assert.deepEqual(x.recalls(), ["A"]); assert.equal(x.toTell("A").length, 1); assert.equal(why(x.handOver("pia", id, true)), "held"); }
});
