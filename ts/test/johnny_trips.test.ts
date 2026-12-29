// Buses, trains and ferries on the full page of LynkBooking (section 8), there and back in one order. Every expected figure is worked by hand beside it. Names and prices are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bkDate, bkDay } from "../src/booklive.js";
import type { BcLook } from "../src/bookcust.js";
import { RidePart } from "../src/bookride.js";
import type { MpAsked } from "../src/bookmore.js";
import { LinePart } from "../src/tripview.js";

const T0 = Date.parse("2027-03-01T09:00:00Z") / 1000; let now = T0, c = 0;                    // a Monday
const look = (): BcLook => ({ t: (k: string, v?: Record<string, string | number>) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s: string) => s, icon: () => "", locale: "en", lang: "en", num: (n: number) => String(n), money: (n: number) => `$${n / 100}` } as unknown as BcLook);
const world = (): { P: LinePart; R: RidePart; codes: Map<string, string> } => {
  now = T0; const codes = new Map<string, string>(), h = { look, me: "me", by: "desk", online: () => true, now: () => now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `CODE${String(++c).padStart(4, "0")}` }, R = new RidePart({ ...h, digest: (s: string) => `#${s}`, codes });
  R.line("bus", "Green Hills Coach", "Hill Road", [["Central", 0, 0], ["Market", 35, 2], ["Hillview", 150, 9]], [420, 840], 12); R.line("bus", "Green Hills Coach", "Hill Road", [["Hillview", 0, 0], ["Market", 115, 7], ["Central", 150, 9]], [480, 930], 12); R.line("bus", "Border Coach", "Fast Road", [["Central", 0, 0], ["Hillview", 110, 14]], [600], 12);
  const P = new LinePart({ ...h, lines: () => R }); P.start("bus", bkDay(bkDate(now, "UTC"), 5)); Object.assign(R.S, { from: "Central", to: "Hillview", adults: 2 }); return { P, R, codes };
};
const first = (P: LinePart, R: RidePart, firm = "Green Hills Coach"): void => { P.act(`one:${R.found().find((x) => R.L.route(x.trip).company === firm)!.trip.id}`); };
const settle = (P: LinePart, r: MpAsked): string => { assert.equal(r?.do, "pay"); if (r?.do !== "pay") return ""; assert.equal(P.paid(r.order, r.amount, `p-${r.order}-${r.amount}`), true); return r.order; };
const both = (P: LinePart, R: RidePart): void => { P.input("back", bkDay(R.S.day, 3), false); first(P, R); first(P, R); };
const O = (P: LinePart) => (P as unknown as { O: { get(id: string): { refs: string[]; next: { now: number; ask: number; was: number; free: boolean } | null; owed: number; state: string; base: { tag: string; amount: number }[] } | undefined; cancelling(id: string): { fee: number; back: number } | null; total(o: unknown): number } }).O;

test("TRP-01 there and back for two are one order, one price and four codes", () => {
  const { P, R, codes } = world(); both(P, R); assert.equal(P.S.at, "one"); assert.deepEqual(P.S.legs.map((x) => `${x.from}-${x.to}`), ["Central-Hillview", "Hillview-Central"]); const r = P.act("pay"); assert.equal(r?.do === "pay" && r.amount, 3_600, "2 people x $9 x 2 ways"); const id = settle(P, r), o = O(P).get(id)!; assert.equal(o.refs.length, 2); assert.equal(o.refs.every((x) => R.L.orders.get(x)!.state === "confirmed"), true); assert.equal(codes.size, 4); assert.equal(R.trips(), "", "the line's own list does not say it twice");
});
test("TRP-02 when the way back is gone, the way there is let go too", () => {
  const { P, R } = world(); both(P, R); const t = P.S.legs[1]!.trip, busy = R.L.hold(t, 0, 2, Array.from({ length: 11 }, (_, i) => ({ who: `x${i}`, age: 30, ...(i < 3 ? { woman: true } : {}) })), { customer: "x", key: "x", source: "own_link" }); assert.ok(busy.ok, busy.why); assert.equal(P.act("pay"), null); assert.notEqual(P.S.why, ""); assert.equal([...R.L.orders.values()].filter((o) => o.customer === "me" && o.state === "held").length, 0);
});
test("TRP-03 three kinds of ticket: what each costs and what comes back", () => {
  const cost = { low: 1_620, usual: 1_800, free: 2_070 } as const;   // 18.00 less 10 %, as it is, and 15 % more
  const kept = { low: 1_620, usual: 540, free: 0 } as const;         // an hour before it leaves: all, 30 %, nothing
  for (const k of ["low", "usual", "free"] as const) { const { P, R } = world(); first(P, R); P.input("kind", k, false); const r = P.act("pay"); assert.equal(r?.do === "pay" && r.amount, cost[k]); const id = settle(P, r); now = R.L.at(P.S.legs[0]!.trip, 0) - 3_600; assert.deepEqual([O(P).cancelling(id)!.fee, O(P).cancelling(id)!.back], [kept[k], cost[k] - kept[k]], k); }
});
test("TRP-04 another trip on the way back: the price first, new codes, and the way there stays", () => {
  const { P, R, codes } = world(); both(P, R); const id = settle(P, P.act("pay")), o = O(P).get(id)!, was = new Map(codes), out = R.live(o.refs[0]!).map((t) => t.id); P.act("open:time"); P.input("t.leg", "1", false); const later = [...P.html().matchAll(/mp:totrip:([^"]+)"/g)].map((m) => m[1]!); assert.equal(later.length, 1); P.act(`totrip:${later[0]}`); P.act("see:time"); assert.deepEqual([o.next!.was, o.next!.now, o.next!.ask, o.next!.free], [3_600, 3_600, 0, true]); P.act("yes:3600"); assert.equal(R.live(o.refs[1]!)[0]!.trip, later[0]); assert.deepEqual(R.live(o.refs[0]!).map((t) => t.id), out); assert.ok(R.live(o.refs[1]!).every((t) => codes.has(t.id) && !was.has(t.id)));
});
test("TRP-05 a way back that leaves before one arrives is refused", () => {
  const { P, R } = world(); P.input("back", R.S.day, false); P.act(`one:${R.found().filter((x) => R.L.route(x.trip).company === "Green Hills Coach")[1]!.trip.id}`); first(P, R); P.act("pay"); assert.equal(P.S.why, "bc_ln_too_early");
});
test("TRP-06 luggage bought with the ticket is tagged by the line on both ways and paid once", () => {
  const { P, R } = world(); both(P, R); P.input("x.big_bag", "1", false); const r = P.act("pay"); assert.equal(r?.do === "pay" && r.amount, 3_600 + 1_200, "one large bag, $6 each way"); const id = settle(P, r), o = O(P).get(id)!; R.O.follow(); assert.equal([...R.O.bags.values()].filter((b) => b.kind === "big").length, 2); for (const x of o.refs) { const y = R.L.orders.get(x)!; assert.equal(R.L.due(y) - R.L.paidIn(y) <= 0, true); }
  P.act("open:more"); P.input("tx.big_bag", "0", false); P.act("see:more"); assert.equal(P.S.why, "bc_ln_bag_less"); P.input("tx.big_bag", "2", false); P.act("see:more"); assert.equal(o.next!.ask, 1_200);
});
test("TRP-07 the list: the fastest, the cheapest, the company and the time of day", () => {
  const { P, R } = world(); const list = (): string[] => [...P.html().matchAll(/mp:one:([^"]+)"/g)].map((m) => R.L.route(R.L.trips.get(m[1]!)!).company); assert.deepEqual(list(), ["Green Hills Coach", "Border Coach", "Green Hills Coach"]); P.input("sort", "fast", false); assert.equal(list()[0], "Border Coach"); P.input("sort", "price", false); assert.equal(list().at(-1), "Border Coach"); P.input("f.part", "afternoon", false); assert.equal(list().length, 1); P.input("f.part", "", false); P.input("fact.wifi", "", true); assert.equal(list().includes("Border Coach"), false);
});
test("TRP-08 cancelling gives both ways free again and money back once", () => {
  const { P, R } = world(); both(P, R); const id = settle(P, P.act("pay")), o = O(P).get(id)!, free = (i: number): number => { const t = R.L.tickets.get(R.L.orders.get(o.refs[i]!)!.tickets[0]!)!; return R.L.free(t.trip, t.from, t.to).length; }, was = [free(0), free(1)]; assert.deepEqual(P.act("cancel:3600"), { do: "back", order: id, amount: 3_600 }); assert.deepEqual([free(0) - was[0]!, free(1) - was[1]!], [2, 2]); P.refunded(id); assert.equal(o.owed, 0); assert.equal(o.refs.every((x) => R.owes(x) === 0), true);
});
