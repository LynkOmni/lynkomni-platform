/** LynkGate's operator desk (ts/src/gatedesklive.ts). Every figure is worked by hand beside it; money is in cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { saverDoor } from "../src/saverdoor.js";
import { LiveSaver, stStart } from "../src/savertool.js";
import { LiveGate } from "../src/gatelive.js";
import type { GtRes } from "../src/gatelive.js";
import { LiveGateDesk } from "../src/gatedesklive.js";
import { LiveGatePlace } from "../src/gateplacelive.js";

const H = 3_600, D = 86_400, NOV = Date.UTC(2026, 10, 1) / 1000, DEC = Date.UTC(2026, 11, 1) / 1000, JAN = Date.UTC(2027, 0, 1) / 1000;
const PEOPLE = [{ id: "olu", role: "owner" }, { id: "mia", role: "manager" }, { id: "cat", role: "cashier" }, { id: "gus", role: "guard" }, { id: "acc", role: "accountant" }];
const must = <T extends GtRes>(r: T): T & { id: string } => { assert.ok(r.ok, r.why); return r as T & { id: string }; };
function world(people = PEOPLE) {
  let t = NOV + 9 * H; const g = new LiveGate(people, "k", () => t), h = new LiveGatePlace(g), d = new LiveGateDesk(g, h), boss = people[0]!.id;
  const site = must(g.addSite({ name: "City Car Park", kind: "parking", currency: "USD", parking: { free_s: 0, steps: [{ up_to_s: H, price: 200 }], block_s: H, block: 100, day_max: 1500 } }, boss)).id;
  const lin = must(g.addLane({ site, name: "1", dir: "in", types: ["plate", "qr", "manual"] }, boss)).id, out = must(g.addLane({ site, name: "2", dir: "out", types: ["plate", "qr", "manual"] }, boss)).id;
  return { g, h, d, site, lin, out, at: (x: number) => { t = x; }, add: (x: number) => { t += x; } };
}

test("a pass is made only once it is paid, and opens the gate for as long as it says", () => {
  const w = world(), i = must(w.d.addItem({ site: w.site, kind: "pass", name: "Week pass", days: 7, entries: null, price: 2_000 }, "mia")).id;
  assert.equal(w.d.addItem({ site: w.site, kind: "pass", name: "x", days: 7, entries: null, price: 2_000 }, "cat").why, "not_allowed");
  assert.equal(w.d.addItem({ site: w.site, kind: "pass", name: "x", days: 367, entries: null, price: 2_000 }, "mia").why, "too_long");
  assert.equal(w.d.addItem({ site: w.site, kind: "pass", name: "x", days: 1, entries: null, price: 19.5 }, "mia").why, "not_whole");
  assert.equal(w.d.sell(i, { name: "Ama" }, "cash", "cat", 2_000).why, "no_drawer"); must(w.g.openDrawer(w.site, "cat", 1_000));
  assert.equal(w.d.sell(i, { name: " " }, "cash", "cat", 2_000).why, "name_missing"); assert.equal(w.d.sell(i, { name: "Ama" }, "cash", "cat", 1_999).why, "not_enough"); assert.equal(w.g.passes.length, 0);
  const s = must(w.d.sell(i, { name: "Ama", plate: "LK 204 A" }, "cash", "cat", 5_000)); assert.equal(s.change, 3_000); const sale = w.d.sales[0]!; assert.equal(sale.state, "sold");
  const qr = w.g.passQr(sale.pass!)!, go = w.g.arrive(w.lin, { qr }); assert.ok("answer" in go && go.answer === "open"); w.add(7 * D + 1); const late = w.g.arrive(w.lin, { qr }); assert.ok("answer" in late && late.answer !== "open");
  must(w.d.offer(i, false, "mia")); assert.equal(w.d.sell(i, { name: "Ben" }, "cash", "cat", 2_000).why, "no_item");
});

test("a card sale waits for its provider; paid with nothing to hand over is money due back", () => {
  const w = world(), i = must(w.d.addItem({ site: w.site, kind: "pass", name: "Day pass", days: 1, entries: null, price: 500 }, "olu")).id;
  const a = must(w.d.sell(i, { name: "Ama" }, "contactless", "cat")); assert.equal(w.d.sales[0]!.state, "waiting"); assert.equal(w.g.passes.length, 0);
  must(w.d.answered(w.d.sales[0]!.pay, true)); must(w.d.answered(w.d.sales[0]!.pay, true)); assert.equal(w.g.passes.length, 1); assert.equal(w.d.sales[0]!.state, "sold");
  must(w.d.sell(i, { name: "Ben" }, "contactless", "cat")); must(w.d.answered(w.d.sales[1]!.pay, false)); assert.equal(w.d.sales[1]!.state, "failed"); assert.equal(w.g.passes.length, 1);
  w.g.online = false; assert.equal(w.d.sell(i, { name: "Cy" }, "contactless", "cat").why, "needs_internet"); w.g.online = true;
  // a permit whose offer ran out while the card was being asked: 48 hours pass, then the provider says yes
  const area = must(w.h.addArea({ site: w.site, name: "A", permits: 1, days: 30, price: 3_000 }, "olu")).id, p = must(w.h.ask(area, "Dee", "LK 1 D")).id; must(w.h.ask(area, "Eli", "LK 2 E"));
  assert.equal(w.d.permit(w.h.permits[1]!.id, "contactless", "cat").why, "not_yet"); must(w.d.permit(p, "contactless", "cat")); assert.equal(w.d.permit(p, "contactless", "cat").why, "already");
  w.add(48 * H + 1); must(w.d.answered(w.d.sales[2]!.pay, true)); assert.equal(w.d.sales[2]!.state, "refund_due"); must(w.d.giveBack(w.d.sales[2]!.id, "The offer had ended", "mia")); assert.equal(w.d.sales[2]!.state, "going_back"); must(w.d.sentBack(w.d.sales[2]!.id)); assert.equal(w.d.sales[2]!.state, "given_back");
  must(w.d.permit(w.h.permits[1]!.id, "contactless", "cat")); must(w.d.answered(w.d.sales[3]!.pay, true)); assert.equal(w.h.permits[1]!.state, "held"); assert.equal(a.ok, true);
});

test("money goes back only by a manager who did not sell it, out of their own drawer, and never for a used pass", () => {
  const w = world(), i = must(w.d.addItem({ site: w.site, kind: "pass", name: "Day pass", days: 1, entries: null, price: 500 }, "olu")).id; must(w.g.openDrawer(w.site, "mia", 1_000)); must(w.g.openDrawer(w.site, "cat", 0));
  must(w.d.sell(i, { name: "Ama" }, "cash", "cat", 500)); must(w.d.sell(i, { name: "Ben" }, "cash", "mia", 500)); must(w.d.sell(i, { name: "Cy" }, "cash", "cat", 500)); const [a, b, c] = w.d.sales as [typeof w.d.sales[0], typeof w.d.sales[0], typeof w.d.sales[0]];
  assert.equal(w.d.giveBack(a!.id, "Ill", "cat").why, "needs_manager"); assert.equal(w.d.giveBack(b!.id, "Ill", "mia").why, "needs_second"); assert.equal(w.d.giveBack(a!.id, " ", "mia").why, "reason_missing"); assert.equal(w.d.giveBack(a!.id, "Ill", "olu").why, "no_drawer");
  must(w.d.giveBack(a!.id, "Ill", "mia")); assert.equal(w.d.giveBack(a!.id, "Ill", "mia").why, "already"); assert.equal(w.g.passes[0]!.cancelled, true);
  assert.equal(w.g.expected(w.g.drawers[0]!.id), 1_000); // 1 000 + 500 sold - 500 given back
  w.g.arrive(w.lin, { qr: w.g.passQr(c!.pass!)! }); must(w.g.open(w.lin)); assert.equal(w.d.giveBack(c!.id, "Ill", "mia").why, "used");
  const solo = world([{ id: "olu", role: "owner" }]), j = must(solo.d.addItem({ site: solo.site, kind: "pass", name: "Day pass", days: 1, entries: null, price: 500 }, "olu")).id; must(solo.g.openDrawer(solo.site, "olu", 0)); must(solo.d.sell(j, { name: "Ama" }, "cash", "olu", 500)); must(solo.d.giveBack(solo.d.sales[0]!.id, "Ill", "olu"));
});

test("valet is paid once for one car, by its own ticket", () => {
  const w = world(), i = must(w.d.addItem({ site: w.site, kind: "valet", name: "Valet", days: 0, entries: null, price: 800 }, "olu")).id; must(w.g.openDrawer(w.site, "cat", 0));
  assert.equal(w.d.sell(i, { name: "", ticket: "41" }, "cash", "cat", 800).why, "ticket_unknown"); must(w.h.park({ site: w.site, code: "41", spot: "B4", before: ["1", "2", "3", "4"] }, "gus"));
  assert.equal(w.d.sell(i, { name: "", ticket: "" }, "cash", "cat", 800).why, "ticket_unknown"); must(w.d.sell(i, { name: "", ticket: "41" }, "cash", "cat", 800)); assert.equal(w.d.sell(i, { name: "", ticket: "41" }, "cash", "cat", 800).why, "already");
});

test("a month is shared once, to the last cent, by two people, and money given back later belongs to the month it went back in", () => {
  const w = world(), i = must(w.d.addItem({ site: w.site, kind: "pass", name: "Month pass", days: 30, entries: null, price: 5_001 }, "olu")).id; must(w.g.openDrawer(w.site, "cat", 0)); must(w.g.openDrawer(w.site, "mia", 20_000));
  // November: one car parked an hour (200) and one month pass (5 001)
  w.g.arrive(w.lin, { plate: "LK 1 A" }); const st = must(w.g.open(w.lin, "cat")); w.g.through(st.id, 1); w.add(H); w.g.arrive(w.out, { plate: "LK 1 A" }); must(w.g.payHere(w.out, "cash", "cat", 200)); const left = must(w.g.open(w.out, "cat")); w.g.through(left.id, 1); must(w.d.sell(i, { name: "Ama" }, "cash", "cat", 5_001));
  assert.equal(w.d.prepare(w.site, NOV, DEC, "acc").why, "shares"); assert.equal(w.d.setShares(w.site, [{ who: "Landlord", bp: 6_000 }, { who: "Operator", bp: 3_999 }], "olu").why, "shares"); must(w.d.setShares(w.site, [{ who: "Landlord", bp: 6_667 }, { who: "Operator", bp: 3_333 }], "olu"));
  assert.equal(w.d.prepare(w.site, NOV, DEC, "acc").why, "not_over"); w.at(DEC + H); assert.equal(w.d.prepare(w.site, NOV, DEC, "cat").why, "not_allowed"); const nov = must(w.d.prepare(w.site, NOV, DEC, "acc")).id, m = w.d.months[0]!;
  assert.deepEqual([m.gates, m.sales, m.back, m.total], [200, 5_001, 0, 5_201]);                       // 200 + 5 001
  assert.deepEqual(m.parts.map((p) => p.amount), [3_468, 1_733]);                                      // 5 201 x 0.6667 = 3 467.5067 and x 0.3333 = 1 733.4933: the spare cent goes to the bigger part left over
  assert.equal(w.d.prepare(w.site, NOV, DEC, "acc").why, "already"); assert.equal(w.d.approve(nov, "acc").why, "needs_manager"); must(w.d.approve(nov, "mia")); assert.equal(w.d.approve(nov, "olu").why, "already");
  // December: nothing came in, the pass (never used) and the parking charge went back: -5 201, carried on
  must(w.d.giveBack(w.d.sales[0]!.id, "Never came", "mia")); const x = must(w.g.dispute(left.id, "Ama", "I paid twice")).id; must(w.g.settle(x, true, "Seen on the list", "mia")); w.at(JAN + H); must(w.d.prepare(w.site, DEC, JAN, "acc")); const dec = w.d.months[1]!;
  assert.deepEqual([dec.gates, dec.sales, dec.back, dec.total, dec.carry], [0, 0, 5_201, -5_201, -5_201]); assert.deepEqual(dec.parts.map((p) => p.amount), [0, 0]); assert.equal(m.total, 5_201);
  must(w.d.approve(dec.id, "olu")); const FEB = Date.UTC(2027, 1, 1) / 1000; must(w.d.sell(i, { name: "Ben" }, "cash", "cat", 5_001)); must(w.d.sell(i, { name: "Cy" }, "cash", "cat", 5_001)); w.at(FEB); must(w.d.prepare(w.site, JAN, FEB, "acc")); assert.equal(w.d.months[2]!.total, 4_801); // 10 002 - 5 201
});

test("LynkSaver on several permits of one firm at one site", () => {
  // five areas at 100.00 with 5 = 5%: the first four cost 100.00 each; five together 475.00, so the fifth costs 75.00
  const w = world(), A = "lynkgate.permits", V = new LiveSaver({ country: "", tier: "pro", practice: true, role: () => "owner", ceiling: 2500 }), D1 = "2026-11-01"; V.keep(D1, "o", stStart(A, "r1", "Fleet")); V.effect(D1, "o", "r1", []); assert.equal(V.switchOn(D1, "o", "r1", V.fullRate(A)), ""); const told: number[][] = []; w.h.saver = saverDoor(() => V, A, (f) => { told.push([f.rest.length, f.pays]); });
  const paid = [1, 2, 3, 4, 5].map((n) => { const a = must(w.h.addArea({ site: w.site, name: `${n}`, permits: 1, days: 30, price: 10_000 }, "olu")).id, p = must(w.h.ask(a, "Fleet Ltd", `LK ${n} F`)).id, x = w.h.permitPrice(p).price; if (n === 5) assert.equal(w.h.take(p, 10_000, "olu").why, "amount"); must(w.h.take(p, x, "olu")); return x; });
  assert.deepEqual(paid, [10_000, 10_000, 10_000, 10_000, 7_500]); assert.deepEqual(told.at(-1), [4, 7_500]); assert.equal(told.length, 5);
});
