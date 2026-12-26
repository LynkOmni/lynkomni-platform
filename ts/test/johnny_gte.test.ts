/** Johnny's LynkGate tasks GTE-01 to GTE-20 (master blueprint sections 90 and 112), for invented sample sites, on LynkGate alone.
 *  TST-001: every expected figure is worked by hand beside it. Money is in cents; an hour is 3 600 s; Monday is 9 November 2026. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGate } from "../src/gatelive.js";
import type { GtAnswer, GtRes, GtSeen, GtTier } from "../src/gatelive.js";
import { LiveFreeFlow } from "../src/gateflowlive.js";
import { LiveGatePost } from "../src/gatepostlive.js";
import { LiveGatePlace } from "../src/gateplacelive.js";

const H = 3_600, D = 86_400, MON = Date.UTC(2026, 10, 9) / 1000;
const PEOPLE = [{ id: "olu", role: "owner" }, { id: "mia", role: "manager" }, { id: "gus", role: "guard" }, { id: "cat", role: "cashier" }, { id: "con", role: "control" }, { id: "cor", role: "control" }, { id: "acc", role: "accountant" }, { id: "ten", role: "tenant" }, { id: "tom", role: "tenant" }];
function world(plan: GtTier = "Max", offset = 0): { g: LiveGate; at: (h: number) => void; now: () => number } { let t = MON; const now = (): number => t; return { g: new LiveGate(PEOPLE, "sample-key", now, plan, offset), at: (h) => { t = MON + Math.round(h * H); }, now }; }
const ans = (r: GtAnswer | GtRes): GtAnswer => { assert.ok("answer" in r, JSON.stringify(r)); return r as GtAnswer; };
const must = <T extends GtRes>(r: T): T & { id: string } => { assert.ok(r.ok, r.why); return r as T & { id: string }; };
/** Arrive and, where the answer is open, go through. */
const go = (g: LiveGate, lane: string, seen: GtSeen): string => { assert.equal(ans(g.arrive(lane, seen)).answer, "open", JSON.stringify(ans(g.arrive(lane, seen)))); const r = must(g.open(lane)); g.through(r.id, 1); return r.id; };
const PRICE = { free_s: 900, steps: [{ up_to_s: H, price: 200 }, { up_to_s: 3 * H, price: 500 }], block_s: H, block: 100, day_max: 1500 };

test("GTE-01: an office car park lets in only its own, and a person can always go on with a reason", () => {
  const { g, at } = world(), s = must(g.addSite({ name: "Office", kind: "private", currency: "EUR" }, "mia")).id;
  assert.equal(g.addSite({ name: "Office", kind: "private", currency: "EUR" }, "gus").why, "not_allowed");
  const i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["plate", "qr"] }, "mia")).id, o = must(g.addLane({ site: s, name: "Out", dir: "out", types: ["plate", "qr"] }, "mia")).id;
  must(g.addAccount({ name: "Ada", kind: "allowed", plates: ["RAB 120 C"] }, "mia")); must(g.addAccount({ name: "Night shift", kind: "allowed", plates: ["NSH 777"], hours: [{ days: [0, 1, 2, 3, 4], from_min: 1200, to_min: 360 }] }, "mia"));
  assert.equal(g.addAccount({ name: "Again", kind: "allowed", plates: ["rab120c"] }, "mia").why, "already_there");
  at(8); go(g, i, { plate: "rab-120.c" });                                                    // the same plate however it is written
  assert.deepEqual(ans(g.arrive(i, { plate: "RAB 120 C" })).flags, ["passback"], "already inside");
  g.turnBack(i, "gus"); at(17); go(g, o, { plate: "RAB120C" });
  assert.deepEqual([ans(g.arrive(i, { plate: "XYZ 1" })).answer, ans(g.arrive(i, { plate: "XYZ 1" })).why], ["stop", "not_known"]);
  assert.equal(g.open(i, "gus", "let him in").why, "needs_manager"); assert.equal(g.open(i, "mia", "").why, "reason_missing");
  // the camera read an 8 as nothing it knows, but 0 and O are easily mixed: Please check, never opened by itself
  const near = ans(g.arrive(i, { plate: "RAB 12O C" })); assert.deepEqual([near.answer, near.flags], ["check", ["plate_unsure"]]);
  const r = must(g.open(i, "gus", "Ada, seen her badge")); assert.deepEqual([g.passed.at(-1)!.how, g.passed.at(-1)!.by, r.ok], ["person", "gus", true]);
  assert.equal(ans(g.arrive(i, { plate: "NSH 777" })).why, "outside_hours"); at(21); assert.equal(ans(g.arrive(i, { plate: "NSH 777" })).answer, "open");
  at(24 + 5); assert.equal(ans(g.arrive(i, { plate: "NSH 777" })).answer, "open", "Monday's night runs into Tuesday morning"); at(24 + 6); assert.equal(ans(g.arrive(i, { plate: "NSH 777" })).answer, "check");
});

test("GTE-02: visitor passes are checked without the internet, and a changed or used one never opens", () => {
  const { g, at } = world("Free"), s = must(g.addSite({ name: "Estate", kind: "private", currency: "GHS" }, "olu")).id;
  assert.equal(g.addLane({ site: s, name: "In", dir: "in", types: ["plate"] }, "olu").why, "higher_plan", "plates start on Plus");
  const i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["qr", "manual"] }, "olu")).id, o = must(g.addLane({ site: s, name: "Out", dir: "out", types: ["qr", "manual"] }, "olu")).id;
  const v = must(g.invite({ kind: "visitor", site: s, name: "Aunt Efua", from: MON + 10 * H, until: MON + 14 * H }, "ten"));
  assert.equal(g.invite({ kind: "delivery", site: s, name: "Parcel", from: MON, until: MON + 2 * D }, "ten").why, "too_long"); assert.equal(g.invite({ kind: "resident", site: s, name: "Me", from: MON, until: MON + D }, "ten").why, "not_allowed");
  g.online = false;
  at(9); assert.equal(ans(g.arrive(i, { qr: v.qr! })).why, "pass_early"); at(9.5); assert.equal(ans(g.arrive(i, { qr: v.qr! })).answer, "open", "half an hour early is fine");
  assert.equal(ans(g.arrive(i, { qr: v.qr!.replace(String(MON + 14 * H), String(MON + 90 * H)) })).why, "pass_unknown", "a longer time breaks the seal");
  go(g, i, { qr: v.qr! }); const again = ans(g.arrive(i, { qr: v.qr! })); assert.deepEqual([again.answer, again.why, again.flags], ["check", "pass_used", ["passback"]]);
  at(20); go(g, o, { qr: v.qr! });                                                               // late, but someone inside may always leave
  const w = must(g.invite({ kind: "taxi", site: s, name: "Taxi", from: MON + 20 * H, until: MON + 21 * H }, "ten")); assert.equal(g.cancelPass(w.id, "tom").why, "not_allowed"); must(g.cancelPass(w.id, "ten")); assert.equal(ans(g.arrive(i, { qr: w.qr! })).why, "pass_cancelled");
  for (let k = 0; k < 28; k++) must(g.invite({ kind: "visitor", site: s, name: `V${k}`, from: MON + 21 * H, until: MON + 22 * H }, "ten"));     // 2 + 28 = 30 this month
  assert.equal(g.invite({ kind: "visitor", site: s, name: "One more", from: MON + 21 * H, until: MON + 22 * H }, "ten").why, "month_full"); at(24 * 30); must(g.invite({ kind: "visitor", site: s, name: "December", from: MON + 30 * D, until: MON + 31 * D }, "ten"));
});

test("GTE-03: a car park's stays are priced to the cent: free minutes, steps, a shop's gift, a night and a lost ticket", () => {
  const { g, at } = world(); assert.equal(g.addSite({ name: "Bad", kind: "parking", currency: "EUR", parking: { ...PRICE, day_max: 400 } }, "mia").why, "price_day_max");
  const s = must(g.addSite({ name: "Mall", kind: "parking", currency: "EUR", parking: PRICE, exit_s: 900 }, "mia")).id, i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["plate", "qr", "manual"] }, "mia")).id, o = must(g.addLane({ site: s, name: "Out", dir: "out", types: ["plate", "qr", "manual"] }, "mia")).id;
  const T: Record<string, string> = {}; at(9); for (const p of ["A1", "B2", "C3", "D4", "E5"]) { ans(g.arrive(i, { plate: p })); T[p] = must(g.open(i)).ticket!; }
  at(9.25); assert.equal(ans(g.arrive(o, { plate: "A1" })).price, 0, "15 minutes exactly are free"); must(g.open(o));
  at(9.25 + 1 / 3600); assert.equal(ans(g.arrive(o, { plate: "B2" })).due, 200, "one second later the first hour counts");
  g.turnBack(o, "gus"); at(14.5); assert.equal(ans(g.arrive(o, { ticket: T["B2"] })).due, 800, "5.5 h: 500 to 3 h, then 3 started hours of 100");
  must(g.give(T["C3"]!, "shoes", 2 * H)); assert.equal(g.give(T["C3"]!, "shoes", 2 * H).why, "already"); assert.equal(g.owed(T["C3"]!).due, 600, "3.5 h: 500 + 1 x 100");
  g.openDrawer(s, "cat", 0); must(g.payStay(T["C3"]!, "cash", "cat", 600)); at(14.7); assert.equal(ans(g.arrive(o, { plate: "C3" })).answer, "open", "paid, 12 minutes to reach the exit"); must(g.open(o)); assert.equal(g.stays.find((q) => q.id === T["C3"])!.left, MON + 14.7 * H);
  must(g.payStay(T["D4"]!, "cash", "cat", 800)); at(15.1); assert.equal(ans(g.arrive(o, { plate: "D4" })).due, 100, "too slow: 6.1 h is 500 + 4 x 100 = 900, 800 paid");
  at(24 + 11); assert.equal(ans(g.arrive(o, { ticket: T["E5"] })).due, 2_000, "26 h: a day of 1 500 and 2 h of 500"); assert.equal(ans(g.arrive(o, { lost: true })).due, 1_500, "a lost ticket is the day's highest price");
  assert.equal(ans(g.arrive(o, { ticket: T["A1"] })).why, "ticket_used");
});

test("GTE-04: cash counts at once, a provider's payment only when it says so, and the drawer and the day agree", () => {
  const { g, at } = world(), s = must(g.addSite({ name: "Mall", kind: "parking", currency: "EUR", parking: PRICE }, "mia")).id, i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["manual"] }, "mia")).id, o = must(g.addLane({ site: s, name: "Out", dir: "out", types: ["manual", "contactless"] }, "mia")).id;
  at(8); const tk = [0, 1, 2, 3].map(() => { g.arrive(i, {}); return must(g.open(i)).ticket!; }); at(10);
  assert.equal(ans(g.arrive(o, { ticket: tk[0] })).due, 500); assert.equal(g.payHere(o, "cash", "cat", 1_000).why, "no_drawer"); const d = must(g.openDrawer(s, "cat", 5_000)).id;
  assert.equal(g.payHere(o, "cash", "cat", 400).why, "not_enough"); assert.equal(must(g.payHere(o, "cash", "cat", 1_000)).change, 500); must(g.open(o));
  g.arrive(o, { ticket: tk[1] }); const p = must(g.payHere(o, "contactless", "cat")); assert.equal(g.open(o).why, "not_allowed", "still waiting for the provider"); assert.equal(g.payHere(o, "contactless", "cat").why, "already"); assert.equal(g.turnBack(o, "cat").why, "payment_waiting");
  g.answered(p.id, false); const p2 = must(g.payHere(o, "contactless", "cat")); g.answered(p2.id, true); g.answered(p2.id, true); must(g.open(o)); assert.equal(g.stays.find((q) => q.id === tk[1])!.paid, 500, "the same answer twice pays once");
  g.online = false; g.arrive(o, { ticket: tk[2] }); assert.equal(g.payHere(o, "contactless", "cat").why, "needs_internet"); must(g.payHere(o, "cash", "cat", 500)); must(g.open(o));
  g.arrive(o, { ticket: tk[3] }); must(g.open(o, "gus", "Card machine broken")); g.online = true;
  const m = g.income(s, MON, MON + D, "acc"); assert.deepEqual([m.openings, m.charged, m.taken, m.unmatched!.length, m.unmatched![0]!.by, m.unmatched![0]!.reason], [8, 2_000, 1_500, 1, "gus", "Card machine broken"], "4 x 500 charged, 3 taken, one named opening");
  assert.equal(g.income(s, MON, MON + D, "gus").why, "not_allowed"); assert.equal(g.expected(d), 6_000, "5 000 + 2 x 500 in cash"); assert.equal(g.closeDrawer(d, 5_950, "cat").off, -50);
});

test("GTE-05: a hotel fills up, one car slips through, and valet cars go back only for their own ticket", () => {
  const { g, at } = world(), s = must(g.addSite({ name: "Hotel", kind: "parking", currency: "AED", parking: PRICE, spaces: 3 }, "mia")).id, i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["plate"] }, "mia")).id, o = must(g.addLane({ site: s, name: "Out", dir: "out", types: ["plate"] }, "mia")).id, h = new LiveGatePlace(g);
  at(12); const one = go(g, i, { plate: "H1" }); assert.equal(g.spacesLeft(s), 2); g.arrive(i, { plate: "H2" }); const two = must(g.open(i)).id; must(g.through(two, 2));
  assert.deepEqual([g.passed.find((p) => p.id === two)!.flags, g.spacesLeft(s), g.sign(i)], [["tailgate"], 0, "full"], "two cars on one opening: 1 + 2 = 3 inside"); assert.equal(g.through(one, 1).why, "already");
  assert.equal(ans(g.arrive(i, { plate: "H4" })).why, "full"); at(12.1); go(g, o, { plate: "H1" }); assert.deepEqual([g.spacesLeft(s), g.sign(o)], [1, "welcome"]);
  const ph = ["f", "b", "l", "r"]; assert.equal(h.park({ site: s, code: "K7", spot: "1", before: ["f"] }, "gus").why, "photos"); const v = must(h.park({ site: s, code: "K7", spot: "1", before: ph }, "gus")).id; assert.equal(h.park({ site: s, code: "K8", spot: "1", before: ph }, "gus").why, "already"); must(h.park({ site: s, code: "K8", spot: "2", before: ph }, "gus"));
  assert.equal(h.bring("K8").ahead, 0); at(12.2); assert.equal(h.bring("K7").ahead, 1); assert.equal(h.handBack("K7", "gus").why, "not_brought"); must(h.brought(v, ph, "gus")); assert.equal(h.handBack("K9", "gus").why, "ticket_unknown"); must(h.handBack("K7", "gus")); assert.equal(h.handBack("K7", "gus").why, "ticket_unknown", "a car is given once");
});

const TOLL = { classes: { motorbike: 50, car: 100, bus: 250, truck_5: 400 }, weight: [{ up_to_g: 3_500_000, price: 0 }, { up_to_g: 12_000_000, price: 250 }, { up_to_g: null, price: 900 }], times: [{ days: [0, 1, 2, 3, 4], from_min: 420, to_min: 540, bp: 15_000 }] };
test("GTE-06: a toll plaza prices the class, the weight and the rush hour, and an ambulance pays nothing", () => {
  const { g, at } = world("Pro"), s = must(g.addSite({ name: "Bridge", kind: "toll", currency: "NGN", toll: TOLL, max_grams: 40_000_000 }, "mia")).id, l = must(g.addLane({ site: s, name: "Lane 1", dir: "in", types: ["tag", "plate", "manual"] }, "mia")).id;
  const price = (x: GtSeen): number => ans(g.arrive(l, x)).price;
  at(6.99); assert.equal(price({ cls: "car" }), 100); at(7); assert.deepEqual([price({ cls: "car" }), price({ cls: "motorbike" })], [150, 75]); assert.equal(price({ cls: "truck_5", grams: 12_000_001 }), 1_950, "(400 + 900) x 1.5"); assert.equal(price({ cls: "truck_5", grams: 12_000_000 }), 975, "(400 + 250) x 1.5");
  at(9); assert.equal(price({ cls: "bus", grams: 3_500_000 }), 250); at(5 * 24 + 8); assert.equal(price({ cls: "car" }), 100, "Saturday has no rush hour");
  const heavy = ans(g.arrive(l, { cls: "truck_5", grams: 40_000_001, goods: true })); assert.deepEqual([heavy.answer, heavy.flags], ["check", ["overweight", "dangerous_goods"]]);
  assert.equal(ans(g.arrive(l, { cls: "tank" })).why, "class_unknown"); assert.equal(g.addAccount({ name: "Ambulance", kind: "exempt", tags: ["T-911"] }, "mia").why, "reason_missing"); must(g.addAccount({ name: "Ambulance", kind: "exempt", tags: ["T-911"], exempt_why: "emergency service" }, "mia"));
  go(g, l, { tag: "T911", cls: "truck_5" }); assert.deepEqual([g.passed[0]!.how, g.passed[0]!.price], ["exempt", 0], "free, and still counted");
  g.openDrawer(s, "cat", 0); at(24 * 7 + 8); g.arrive(l, { cls: "car" }); must(g.payHere(l, "cash", "cat", 200)); must(g.open(l)); const m = g.income(s, MON, MON + 8 * D, "acc"); assert.deepEqual([m.by_how, m.taken, m.unmatched], [{ exempt: 1, paid: 1 }, 150, []]);
  assert.equal(world("Plus").g.addSite({ name: "Bridge", kind: "toll", currency: "NGN", toll: TOLL }, "mia").why, "higher_plan");
});

test("GTE-07: a prepaid tag keeps working without the internet, but only so far", () => {
  const { g, at } = world(), s = must(g.addSite({ name: "Bridge", kind: "toll", currency: "KES", toll: { classes: { car: 120 } }, offline_passages: 2 }, "mia")).id, l = must(g.addLane({ site: s, name: "L", dir: "in", types: ["tag", "manual"] }, "mia")).id, a = must(g.addAccount({ name: "Wanjiru", kind: "prepaid", tags: ["TAG1"], low: 300, discount_bp: 1_000 }, "mia")).id;
  at(8); assert.deepEqual([ans(g.arrive(l, { tag: "TAG1" })).answer, ans(g.arrive(l, { tag: "TAG1" })).why], ["pay", "balance_low"]);
  const p = must(g.topUp(a, "mobile_money", 500, "wanjiru")); assert.equal(g.account(a)!.balance, 0, "nothing until the provider answers"); g.answered(p.id, true); g.answered(p.id, true); assert.equal(g.account(a)!.balance, 500);
  go(g, l, { tag: "TAG1" }); assert.equal(g.account(a)!.balance, 392, "120 less 10 % is 108"); assert.deepEqual(g.low(), []);
  g.online = false; go(g, l, { tag: "TAG1" }); go(g, l, { tag: "TAG1" }); assert.equal(g.account(a)!.balance, 176, "392 - 2 x 108"); assert.deepEqual(g.low(), [a]);
  assert.equal(ans(g.arrive(l, { tag: "TAG1" })).why, "offline_limit"); assert.equal(g.topUp(a, "wallet", 100, "wanjiru").why, "needs_internet"); g.openDrawer(s, "cat", 0); must(g.payHere(l, "cash", "cat", 108)); must(g.open(l)); assert.equal(g.account(a)!.balance, 176, "cash paid, the balance untouched");
  g.online = true; assert.equal(g.sent(), 2); go(g, l, { tag: "TAG1" }); assert.equal(g.account(a)!.balance, 68); assert.equal(ans(g.arrive(l, { tag: "TAG1" })).answer, "pay", "68 is less than 108");
});

test("GTE-08: on a closed road the price follows the distance, and a missing way in is never guessed", () => {
  const { g, at } = world(), toll = { classes: { car: 50 }, per_km: { car: 7 } }, s = must(g.addSite({ name: "A1", kind: "road", currency: "ZAR", toll }, "mia")).id;
  const lane = (n: string, dir: "in" | "out", at_m: number): string => must(g.addLane({ site: s, name: n, dir, types: ["plate", "manual"], at_m }, "mia")).id, i0 = lane("0", "in", 0), i40 = lane("40", "in", 40_300), o125 = lane("125", "out", 125_750), o10 = lane("10", "out", 10_000);
  at(8); go(g, i0, { plate: "CA1" }); go(g, i40, { plate: "CA2" }); at(9.5);
  assert.deepEqual([ans(g.arrive(o125, { plate: "CA1" })).metres, ans(g.arrive(o125, { plate: "CA1" })).price], [125_750, 930], "50 + 7 x 125.75 = 930.25"); assert.equal(ans(g.arrive(o125, { plate: "CA2" })).price, 648, "50 + 7 x 85.45 = 648.15"); assert.equal(ans(g.arrive(o10, { plate: "CA2" })).price, 262, "backwards: 30.3 km, 262.1");
  const none = ans(g.arrive(o125, { plate: "CA9" })); assert.deepEqual([none.answer, none.why, none.price], ["check", "no_way_in", 0]);
  g.site(s)!.missing_metres = 125_750; const set = ans(g.arrive(o125, { plate: "CA9" })); assert.deepEqual([set.answer, set.price, set.marked], ["pay", 930, true], "the operator's own rule, and marked");
  const x = must(g.addAccount({ name: "Haulage", kind: "postpaid", plates: ["CA7"], discount_bp: 2_500 }, "mia")).id; go(g, i0, { plate: "CA7" }); at(10.5); go(g, o125, { plate: "CA7" }); assert.deepEqual(g.bill(x, MON, MON + D).total, 698, "930.25 x 0.75 = 697.6875");
});

const ROAD = [{ id: "p1", at_m: 0 }, { id: "p2", at_m: 12_000 }, { id: "p3", at_m: 30_000 }, { id: "p4", at_m: 41_500 }], RULES = { single_m: 12_000, pay_days: 14, remind_days: 7, late_fee: 500 };
function road(): { f: LiveFreeFlow; at: (h: number) => void } { let t = MON; return { f: new LiveFreeFlow(ROAD, { classes: { car: 0, van: 0 }, per_km: { car: 10, van: 20 } }, RULES, "sample-key", PEOPLE, () => t), at: (h) => { t = MON + Math.round(h * H); } }; }
test("GTE-09: reads at speed, late, twice and with one missing still make one trip each way", () => {
  const { f, at } = road(); at(12); const T = MON + 8 * H, r = (id: string, point: string, m: number, x: object): GtRes => f.read({ id, point, t: T + m * 60, sure: 99, ...x });
  must(f.addAccount({ plates: ["DE 1"], tags: ["TAGX"], home: "north-roads" }));
  r("4", "p4", 25, { plate: "DE 1" }); r("1", "p1", 0, { tag: "TAGX" }); r("2", "p2", 7, { plate: "de-1" }); r("2", "p2", 7, { plate: "de-1" }); r("2b", "p2", 7.1, { tag: "TAGX" });       // p3 never read it; the tag and the plate are one vehicle
  r("5", "p4", 100, { plate: "DE 1" }); r("6", "p1", 130, { plate: "DE 1" });
  const t = f.trips(); assert.equal(t.length, 2); assert.deepEqual([t[0]!.from, t[0]!.to, t[0]!.metres, t[0]!.missed, t[0]!.price], ["p1", "p4", 41_500, ["p3"], 415]); assert.deepEqual([t[1]!.from, t[1]!.to, t[1]!.metres, t[1]!.missed], ["p4", "p1", 41_500, ["p2", "p3"]]);
  r("7", "p3", 40, { plate: "VAN 2", cls: "van" }); const one = f.trips().find((x) => x.reads.includes("7"))!; assert.deepEqual([one.metres, one.marked, one.price], [12_000, true, 240], "read once: the operator's set distance, marked");
  assert.equal(f.billTrips().length, 3); assert.equal(f.billTrips().length, 0, "each trip is billed once"); assert.deepEqual(f.operators(MON, MON + D), [{ home: "north-roads", trips: 2, amount: 830 }]);
  assert.equal(f.read({ id: "z", point: "p9", t: T }).why, "no_point"); r("late", "p3", 18, { plate: "DE 1" }); assert.deepEqual([f.trips()[0]!.missed, f.changed()], [[], []], "a late read fills the gap and changes no price");
});

test("GTE-10: an unclear plate waits for a person, nobody is billed on a guess, and a late fee follows a reminder", () => {
  const { f, at } = road(); at(9); const T = MON + 8 * H; f.read({ id: "a", point: "p1", t: T, plate: "GH 80", sure: 99 }); f.read({ id: "b", point: "p3", t: T + 1_200, plate: "GH 8O", sure: 60, picture: "pic-7" }); f.read({ id: "c", point: "p2", t: T + 300, picture: "pic-8" });
  at(12); assert.deepEqual(f.waiting().map((r) => r.id), ["b", "c"]); assert.deepEqual(f.billTrips(), [], "pictures from its time are still waiting"); assert.equal(f.look("b", "GH 80", "acc").why, "not_allowed"); must(f.look("b", "GH 80", "con")); must(f.look("c", null, "con")); assert.equal(f.look("c", "GH 80", "con").why, "not_waiting");
  assert.equal(f.billTrips().length, 1); const b = f.bills[0]!; assert.deepEqual([b.amount, b.due - b.made], [300, 14 * D], "30 km x 10");
  at(12 + 24 * 6); f.tick(); assert.equal(b.state, "due"); at(12 + 24 * 7); f.tick(); assert.deepEqual([b.state, f.told.length], ["reminded", 1]); at(11 + 24 * 14); f.tick(); assert.equal(b.fee, 0); at(12 + 24 * 14); f.tick(); f.tick(); assert.deepEqual([b.state, b.fee, f.told.length], ["late", 500, 2]);
  assert.equal(f.paid(b.id, 300).why, "amount"); must(f.paid(b.id, 800)); must(f.paid(b.id, 800)); assert.equal(f.cancel(b.id, "sorry", "mia").why, "paid_already");
  // the system slept for a month: the reminder still comes first, with its full week before any fee
  at(24 * 16); must(f.read({ id: "d", point: "p1", t: T + 15 * D, plate: "GH 81", sure: 99 })); f.billTrips(); const c = f.bills[1]!; at(24 * 60); f.tick(); assert.deepEqual([c.state, c.fee], ["reminded", 0]); at(24 * 67 - 1); f.tick(); assert.equal(c.fee, 0); at(24 * 67); f.tick(); assert.equal(c.fee, 500);
});

test("GTE-11: a child leaves school only with an adult the parent listed for that day", () => {
  const { g, at } = world(), h = new LiveGatePlace(g); h.guardians = { c1: ["mum", "dad"], c2: ["mum"] }; at(15);
  must(h.mayCollect("c1", "mum", "mum", null)); must(h.mayCollect("c1", "dad", "dad", null)); must(h.mayCollect("c1", "mum", "aunt", ["2026-11-10"])); assert.equal(h.mayCollect("c2", "dad", "dad", null).why, "not_yours"); assert.equal(h.mayCollect("c1", "aunt", "friend", null).why, "not_yours", "someone listed cannot list others");
  assert.equal(h.collect("c1", "aunt", "gus").why, "please_check", "only Tuesday"); assert.equal(h.collect("c1", "dad", "acc").why, "not_allowed"); must(h.collect("c1", "dad", "gus")); assert.equal(h.collect("c1", "mum", "gus").why, "already", "the child has left");
  at(24 + 15); must(h.collect("c1", "aunt", "gus")); must(h.noLonger("c1", "dad", "dad")); at(48 + 15); assert.equal(h.collect("c1", "dad", "gus").why, "please_check"); assert.equal(h.noLonger("c1", "dad", "mum").why, "not_there", "one parent never removes the other's choice");
  assert.deepEqual([h.collected.length, h.refused.length], [2, 2]); assert.ok(!JSON.stringify(h.refused).includes("dad"), "a refusal names nobody");
});

test("GTE-12: a copied tag, a tag on another car and a car the owner looks for are Please check, not accusations", () => {
  const { g, at } = world(), km = (a: string, b: string): number => (a === b ? 0 : 60_000); g.apart = km; const mk = (n: string): string => must(g.addSite({ name: n, kind: "toll", currency: "EUR", toll: { classes: { car: 100 } } }, "mia")).id, s1 = mk("North"), s2 = mk("South");
  const l1 = must(g.addLane({ site: s1, name: "1", dir: "in", types: ["tag", "plate"] }, "mia")).id, l2 = must(g.addLane({ site: s2, name: "2", dir: "in", types: ["tag", "plate"] }, "mia")).id; must(g.addAccount({ name: "Lea", kind: "postpaid", tags: ["T5"], plates: ["LEA 5"] }, "mia"));
  at(8); go(g, l1, { tag: "T5", plate: "LEA 5" }); at(8.25); const c = ans(g.arrive(l2, { tag: "T5", plate: "LEA 5" })); assert.deepEqual([c.answer, c.flags], ["check", ["cloned_tag"]], "60 km in 15 minutes is 240 km/h"); at(8.3); assert.deepEqual(ans(g.arrive(l2, { tag: "T5", plate: "LEA 5" })).flags, [], "18 minutes is 200 km/h, still possible");
  assert.deepEqual(ans(g.arrive(l2, { tag: "T5", plate: "ZZZ 9" })).flags, ["tag_plate_differ"]);
  assert.equal(g.lookOut({ plate: "ZZZ 9", note: "unpaid 3 times" }, "gus").why, "not_allowed"); must(g.lookOut({ plate: "ZZZ 9", note: "unpaid 3 times" }, "mia")); const w = ans(g.arrive(l2, { plate: "zzz9" })); assert.deepEqual([w.answer, w.flags], ["check", ["watch_list"]]); must(g.open(l2, "gus", "New owner, papers seen"));
  must(g.lookOut({ plate: "BAN 1", note: "court order", stop: true }, "olu")); assert.equal(ans(g.arrive(l2, { plate: "BAN1" })).answer, "stop"); assert.equal(g.open(l2, "gus", "says it is wrong").why, "needs_manager"); must(g.open(l2, "mia", "order was lifted"));
});

test("GTE-13: a city zone charges once a local day, in its hours, by how clean the car is", () => {
  const { g, at } = world("Max", 2 * H), s = must(g.addSite({ name: "Centre", kind: "zone", currency: "SEK", zone: [{ days: [0, 1, 2, 3, 4], from_min: 420, to_min: 1_080 }], toll: { classes: { car: 1_000, van: 1_500 }, emission: { zero: 0, low: 8_000, standard: 10_000, high: 13_000, unknown: 13_000 } } }, "mia")).id;
  const i = must(g.addLane({ site: s, name: "in", dir: "in", types: ["plate"] }, "mia")).id, p = (plate: string, emission?: string, cls = "car"): number => ans(g.arrive(i, emission ? { plate, emission, cls } : { plate, cls })).price;
  at(4.9); assert.equal(p("S1", "standard"), 0, "06:54 in the city"); at(5); assert.deepEqual([p("S1", "standard"), p("S2", "low"), p("S3", "zero"), p("S4"), p("S5", "high", "van")], [1_000, 800, 0, 1_300, 1_950]);
  const pay = (h: number): void => { at(h); g.arrive(i, { plate: "S1", emission: "standard" }); const r = must(g.open(i, "gus", "billed later by plate")); g.through(r.id, 1); };
  pay(5); at(12); assert.equal(p("S1", "standard"), 0, "the same day"); at(16); assert.equal(p("S6", "standard"), 0, "18:00 is over"); at(24 + 5); assert.equal(p("S1", "standard"), 1_000, "a new day"); at(24 * 5 + 10); assert.equal(p("S1", "standard"), 0, "Saturday");
  assert.equal(world("Pro").g.addSite({ name: "Centre", kind: "zone", currency: "SEK", zone: [{ days: [0], from_min: 0, to_min: 60 }], toll: { classes: {} } }, "mia").why, "higher_plan");
});

test("GTE-14: a lane is never open both ways: closed, empty, a second person, the lights, and only then open", () => {
  const { g, at } = world(), s = must(g.addSite({ name: "Tunnel", kind: "private", currency: "EUR" }, "mia")).id, l = must(g.addLane({ site: s, name: "M", dir: "in", types: ["qr"], turns: true }, "mia")).id, n = must(g.addLane({ site: s, name: "N", dir: "in", types: ["qr"] }, "mia")).id;
  at(6); const v = must(g.invite({ kind: "visitor", site: s, name: "V", from: MON, until: MON + D }, "mia")); g.arrive(l, { qr: v.qr! }); assert.equal(g.turnLane(l, "con").why, "somebody"); const p = must(g.open(l)).id; assert.equal(g.turnLane(l, "con").why, "still_passing"); must(g.through(p, 1));
  assert.equal(g.turnLane(n, "con").why, "does_not_turn"); assert.equal(g.turnLane(l, "gus").why, "not_allowed"); must(g.turnLane(l, "con")); assert.deepEqual([g.sign(l), g.other(l), g.turnConfirm(l, "cor").why, g.turnDone(l, true).why], ["closed", n, "order", "order"]); assert.equal((g.arrive(l, { qr: v.qr! }) as GtRes).why, "lane_closed");
  assert.equal(g.turnEmpty(l, true, false).why, "not_empty"); must(g.turnEmpty(l, true, true)); assert.equal(g.turnConfirm(l, "con").why, "needs_second"); at(6.2); assert.equal(g.turnConfirm(l, "cor").why, "look_again", "12 minutes later the look is too old"); assert.equal(g.turnDone(l, true).why, "order");
  must(g.turnEmpty(l, true, true)); must(g.turnConfirm(l, "cor")); assert.equal(g.turnDone(l, false).why, "lights"); assert.equal(g.isOpen(l), false, "the lights failed: still closed"); must(g.turnDone(l, true)); assert.deepEqual([g.lane(l)!.dir, g.isOpen(l)], ["out", true]);
  must(g.shut(n, MON + 8 * H, MON + 9 * H, "Repairs", "con")); assert.equal(g.isOpen(n), true); at(8); assert.equal(g.isOpen(n), false); assert.equal(g.other(n), null, "the other lane goes the other way now"); at(9); assert.equal(g.isOpen(n), true);
});

test("GTE-15: in an emergency every lane opens without a PIN, and sealed codes work when nothing else does", () => {
  const { g, at } = world(), s = must(g.addSite({ name: "Hospital", kind: "parking", currency: "EUR", parking: PRICE, second: true }, "mia")).id, i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["manual"] }, "mia")).id, o = must(g.addLane({ site: s, name: "Out", dir: "out", types: ["manual"], turns: true }, "mia")).id;
  must(g.turnLane(o, "con")); at(1); assert.deepEqual(g.urgent([i], "ambulance"), [i]); assert.deepEqual([g.sign(i), g.log.at(-1)], ["go", { t: MON + H, what: "emergency", by: null, ref: `${i}:ambulance` }]); assert.equal(g.endUrgent(i, "gus").why, "needs_manager"); must(g.endUrgent(i, "mia")); assert.equal(g.sign(i), "welcome");
  assert.equal(g.urgent("all", "fire_alarm").length, 2); assert.deepEqual([g.sign(i), g.sign(o)], ["go", "go"], "even the lane that was turning"); assert.equal(g.turnLane(o, "con").why, "emergency"); must(g.endUrgent(i, "olu")); must(g.endUrgent(o, "olu"));
  assert.equal(g.remote(i, "con", "Doctor on call").why, "needs_second"); assert.equal(g.remote(i, "con", "Doctor on call", "con").why, "needs_second"); assert.equal(g.remote(i, "con", "", "cor").why, "reason_missing"); must(g.remote(i, "con", "Doctor on call", "cor")); g.online = false; assert.equal(g.remote(i, "con", "Doctor on call", "cor").why, "needs_internet");
  let k = 0; const rnd = (b: number): number => k++ % b; assert.equal(g.makeGlass(2, "mia", rnd).why, "needs_owner"); const c = must({ id: "x", ...g.makeGlass(2, "olu", rnd) }).codes!; assert.equal(c[0]!.length, 10); assert.ok(!JSON.stringify(g.glass).includes(c[0]!), "only a fingerprint is kept"); must(g.useGlass(c[0]!, i, "Power and network out")); assert.equal(g.useGlass(c[0]!, i, "Again please").why, "already"); assert.equal(g.useGlass("WRONG", i, "Please open").why, "code"); assert.equal(g.told.length, 1, "the owner is told");
});

test("GTE-16: season permits go in the order people asked, and an offer nobody answers moves on", () => {
  const { g, at } = world(), h = new LiveGatePlace(g), s = must(g.addSite({ name: "Station", kind: "private", currency: "CHF" }, "mia")).id, i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["plate"] }, "mia")).id, a = must(h.addArea({ site: s, name: "Deck 1", permits: 2, days: 30, price: 9_000 }, "mia")).id;
  const ask = (w: string): GtRes & { place?: number; id: string } => must(h.ask(a, w, `CH ${w}`)), p1 = ask("ann"), p2 = ask("ben"), p3 = ask("cyn"), p4 = ask("dov"), p5 = ask("eve"); assert.deepEqual([p1.place, p2.place, p3.place, p4.place, p5.place], [0, 0, 1, 2, 3]); assert.equal(h.ask(a, "ann", "CH x").why, "already");
  assert.equal(h.take(p1.id, 8_000, "mia").why, "amount"); must(h.take(p1.id, 9_000, "mia")); must(h.take(p2.id, 9_000, "mia")); assert.equal(h.take(p3.id, 9_000, "mia").why, "not_yet"); assert.equal(ans(g.arrive(i, { plate: "CH ann" })).answer, "open"); assert.equal(ans(g.arrive(i, { plate: "CH cyn" })).answer, "stop");
  at(24); must(h.stop(p2.id, "ben")); assert.equal(ans(g.arrive(i, { plate: "CH ben" })).answer, "stop"); assert.equal(h.permits[2]!.state, "offered"); assert.equal(h.place(p5.id), 2); at(24 * 3 - 0.01); h.tick(); assert.equal(h.permits[2]!.state, "offered"); at(24 * 3); h.tick(); assert.deepEqual(h.permits.map((p) => p.state), ["held", "ended", "passed_on", "offered", "waiting"]); assert.equal(h.take(p3.id, 9_000, "mia").why, "offer_over");
  must(h.take(p4.id, 9_000, "mia")); at(24 * 30); h.tick(); assert.deepEqual([h.permits[0]!.state, h.permits[4]!.state], ["ended", "offered"], "Ann's 30 days are over, Eve is next"); assert.equal(ans(g.arrive(i, { plate: "CH ann" })).answer, "stop"); assert.equal(ask("ann").place, 1, "asking again starts at the end");
});

test("GTE-17: tenants manage only their own people, and the income is shared to the last cent", () => {
  const { g, at } = world("Pro"), h = new LiveGatePlace(g), s = must(g.addSite({ name: "Tower", kind: "private", currency: "USD" }, "mia")).id, i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["plate", "qr"] }, "mia")).id;
  must(h.addTenant({ site: s, name: "Law firm", people: ["ten"], vehicles: 2, visitors_day: 1 }, "mia")); must(h.addTenant({ site: s, name: "Dentist", people: ["tom"], vehicles: 1, visitors_day: 5 }, "mia")); assert.equal(h.tenantVehicle("Bo", "B 1", "gus").why, "not_allowed");
  const a = must(h.tenantVehicle("Bo", "B 1", "ten")).id; must(h.tenantVehicle("Cy", "B 2", "ten")); assert.equal(h.tenantVehicle("Di", "B 3", "ten").why, "tenant_full"); assert.equal(h.tenantVehicle("Bo", "b1", "tom").why, "already_there"); assert.equal(h.tenantRemove(a, "tom").why, "not_yours"); assert.equal(ans(g.arrive(i, { plate: "B1" })).answer, "open"); must(h.tenantRemove(a, "ten")); assert.equal(ans(g.arrive(i, { plate: "B1" })).answer, "stop"); must(h.tenantVehicle("Di", "B 3", "ten"));
  const v = must(h.tenantVisitor("Client", MON + 9 * H, MON + 10 * H, "ten")); assert.equal(h.tenantVisitor("Client 2", MON + 11 * H, MON + 12 * H, "ten").why, "tenant_full"); must(h.tenantVisitor("Client 2", MON + 33 * H, MON + 34 * H, "ten")); at(9); assert.equal(ans(g.arrive(i, { qr: v.qr! })).answer, "open"); assert.deepEqual([h.ofTenant("ten").visitors.length, h.ofTenant("tom")], [2, { vehicles: [], visitors: [] }]);
  assert.deepEqual(g.share(100_001, [{ who: "landlord", bp: 6_667 }, { who: "operator", bp: 3_333 }]), [{ who: "landlord", amount: 66_671 }, { who: "operator", amount: 33_330 }], "66 670.6667 and 33 330.3333"); assert.throws(() => g.share(100, [{ who: "x", bp: 9_999 }]));
});

test("GTE-18: a fleet's month is one bill, and a wrong charge is put right by someone else", () => {
  const { g, at } = world(), s = must(g.addSite({ name: "Bridge", kind: "toll", currency: "EUR", toll: { classes: { van: 330, car: 200 } } }, "mia")).id, l = must(g.addLane({ site: s, name: "L", dir: "in", types: ["tag", "manual"] }, "mia")).id;
  const f = must(g.addAccount({ name: "Vans", kind: "postpaid", tags: ["V1", "V2"], cls: "van", discount_bp: 500, per_day: 3 }, "mia")).id, w = must(g.addAccount({ name: "Sam", kind: "prepaid", tags: ["S1"] }, "mia")).id; g.openDrawer(s, "cat", 0); must(g.topUp(w, "cash", 1_000, "cat"));
  const ids: string[] = []; for (const [h, t] of [[8, "V1"], [9, "V2"], [10, "V1"]] as const) { at(h); ids.push(go(g, l, { tag: t })); } at(11); assert.equal(ans(g.arrive(l, { tag: "V1" })).why, "day_limit"); g.turnBack(l, "gus"); at(33); ids.push(go(g, l, { tag: "V2" }));
  assert.deepEqual([g.bill(f, MON, MON + 30 * D).lines.map((x) => x.price), g.bill(f, MON, MON + 30 * D).total], [[314, 314, 314, 314], 1_256], "330 x 0.95 = 313.5, rounded once a passage");
  const d = must(g.dispute(ids[1]!, "vans", "V2 was in the garage")).id; assert.equal(g.dispute(ids[1]!, "vans", "again").why, "already"); assert.equal(g.settle(d, true, "photo shows another van", "gus").why, "needs_manager"); must(g.settle(d, true, "photo shows another van", "mia")); assert.equal(g.bill(f, MON, MON + 30 * D).total, 942);
  const p = go(g, l, { tag: "S1" }); assert.equal(g.account(w)!.balance, 800); const e = must(g.dispute(p, "sam", "charged twice")).id; must(g.settle(e, false, "one passage only", "mia")); assert.equal(g.account(w)!.balance, 800); at(33.5); const q = go(g, l, { tag: "S1" }), x = must(g.dispute(q, "sam", "not me")).id; must(g.settle(x, true, "tag was copied", "olu")); assert.equal(g.account(w)!.balance, 800, "600 + 200 given back");
  const m = g.income(s, MON, MON + 30 * D, "acc"); assert.deepEqual([m.openings, m.charged, m.to_bill, m.taken, m.given_back], [6, 1_656, 1_256, 400, 200]); at(24 * 80); assert.equal(g.dispute(ids[0]!, "vans", "late").why, "too_late");
});

test("GTE-19: a port's trucks keep their booked times, and two weights say what was left behind", () => {
  const { g, at } = world(), h = new LiveGatePlace(g), s = must(g.addSite({ name: "Port", kind: "private", currency: "USD", max_grams: 44_000_000 }, "mia")).id; h.doors = { [s]: 2 }; const bk = (from: number, to: number, plate: string): GtRes => h.book({ site: s, from: MON + from * H, until: MON + to * H, plate, firm: "Haulage" });
  must(bk(8, 9, "TR 1")); must(bk(8.5, 9.5, "TR 2")); assert.equal(bk(8.75, 10, "TR 3").why, "doors_full"); must(bk(9, 10, "TR 3")); assert.equal(bk(7, 11, "TR 4").why, "doors_full", "a long time that crosses a full one"); must(bk(9.5, 10.5, "TR 4"));
  at(7.4); const early = h.truckIn(s, "tr-1", 38_240_000); assert.deepEqual([early.ok, early.when], [true, "early"]); at(9.4); const t2 = h.truckIn(s, "TR 2", 14_000_000); assert.equal(t2.when, "in_time"); at(10.01); const t3 = h.truckIn(s, "TR 3", 20_000_000); assert.equal(t3.when, "late", "61 minutes after nine"); assert.equal(h.truckIn(s, "TR 9", 1).why, "not_booked");
  assert.deepEqual(h.truckOut(early.id!, 13_990_000), { ok: true, id: early.id, moved_g: 24_250_000, way: "delivered" }); assert.deepEqual([h.truckOut(t2.id!, 31_500_000).way, h.slots[1]!.empty_g], ["collected", 31_500_000]); assert.equal(h.truckOut(early.id!, 1).why, "not_inside"); assert.equal(h.truckOut(t3.id!, 20_000_000).way, "nothing"); assert.equal(h.truckOut(t3.id!, 0.5).why, "not_inside");
});

test("GTE-20: an airport's busy week: 6 000 cars, every cent accounted for, and no plate kept anywhere", () => {
  const { g, at } = world(), s = must(g.addSite({ name: "Airport", kind: "parking", currency: "EUR", parking: PRICE, spaces: 5_000 }, "mia")).id, i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["plate"] }, "mia")).id, o = must(g.addLane({ site: s, name: "Out", dir: "out", types: ["plate", "manual"] }, "mia")).id; g.openDrawer(s, "cat", 10_000);
  // 50 cars come each hour for 120 hours; the car with number k stays (k mod 4): 10 minutes free, 1 h, 3 h or 5 h. Prices 0, 200, 500, 700.
  const stay = [1 / 6, 1, 3, 5], out: [number, string][] = []; let want = 0; const t0 = Date.now();
  for (let h = 0; h < 126; h++) {
    const leaving = out.filter(([x]) => x < h + 1).sort((a, b) => a[0] - b[0]); out.splice(0, out.length, ...out.filter(([x]) => x >= h + 1));
    const events: [number, string, "in" | "out"][] = leaving.map(([x, p]) => [x, p, "out"]); if (h < 120) for (let c = 0; c < 50; c++) { const k = h * 50 + c, x = h + c / 100, y = x + stay[k % 4]!; events.push([x, `AIR ${k}`, "in"]); if (y < h + 1) events.push([y, `AIR ${k}`, "out"]); else out.push([y, `AIR ${k}`]); want += [0, 200, 500, 700][k % 4]!; }
    for (const [x, p, d] of events.sort((a, b) => a[0] - b[0])) { at(x); const a = ans(g.arrive(d === "in" ? i : o, { plate: p })); if (a.due) must(g.payHere(o, "cash", "cat", a.due)); must(g.open(d === "in" ? i : o)); }
  }
  const m = g.income(s, MON, MON + 7 * D, "acc"); assert.equal(want, 2_100_000, "1 500 x (0 + 200 + 500 + 700)"); assert.deepEqual([m.openings, m.charged, m.taken, m.unmatched!.length, g.count(s)], [12_000, 2_100_000, 2_100_000, 0, 0]); assert.equal(g.expected(g.drawers[0]!.id), 2_110_000);
  assert.ok(!JSON.stringify([g.stays, g.passed, g.log, g.pays, g.accounts]).includes("AIR"), "no plate in any record"); assert.ok(Date.now() - t0 < 60_000);
});

test("LynkGuard's gate post is asked before a vehicle leaves, and never copied", () => {
  let t = MON + 8 * H; const g = new LiveGate(PEOPLE, "k", () => t), s = must(g.addSite({ name: "Depot", kind: "private", currency: "EUR" }, "mia")).id, i = must(g.addLane({ site: s, name: "In", dir: "in", types: ["plate"] }, "mia")).id, o = must(g.addLane({ site: s, name: "Out", dir: "out", types: ["plate"] }, "mia")).id, a = must(g.addAccount({ name: "Truck 1", kind: "allowed", plates: ["TR 1"] }, "mia")).id;
  const post = new LiveGatePost([{ id: "mia", role: "manager" }, { id: "gus", role: "guard" }, { id: "dee", role: "driver" }], ["truck-1"], () => t); g.leaving = (id) => (id === a && !post.passOf("truck-1") ? "no_pass" : null);
  go(g, i, { plate: "TR 1" }); t += H; assert.deepEqual([ans(g.arrive(o, { plate: "TR 1" })).answer, ans(g.arrive(o, { plate: "TR 1" })).why], ["check", "guard_says_wait"]); must(post.give({ unit: "truck-1", driver: "dee", from: t, until: t + H, by: "mia" })); assert.equal(ans(g.arrive(o, { plate: "TR 1" })).answer, "open");
});
