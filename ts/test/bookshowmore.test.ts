/** A film pass, a hall for one group, a cheaper empty show, a season ticket, a place at home and a dinner with a gift (ts/src/bookshow.ts), each figure worked by hand. */
import test from "node:test";
import assert from "node:assert/strict";
import type { BcLook } from "../src/bookcust.js";
import { mpOpen } from "../src/bookhub.js";
import type { ShowPart } from "../src/bookshow.js";

const T0 = Date.parse("2027-03-01T08:00:00Z") / 1000, D = 86400;   // 10:00 in Kigali
/** The service's earlier part, inside its full page (ts/src/offerview.ts). */
const older = (p: unknown): unknown => (p as { part?: unknown }).part ?? p;
function make() {
  let t = T0, net = true, n = 0; const w = (k: string, v: Record<string, string | number> = {}): string => `${k}(${Object.values(v).join()})`, look = { t: w, esc: (s: string) => s, icon: () => "", lang: "en", locale: "en", money: (x: number) => `$${(x / 100).toFixed(2)}`, num: (x: number) => String(x) } as unknown as BcLook;
  const H = mpOpen({ look: () => look, me: "me", by: "op", online: () => net, now: () => t, zone: () => "Africa/Kigali", currency: () => "USD", unit: () => 100, code: () => `C${++n}` }), P = older(H.part("event")) as ShowPart;
  return { H, P, go: (s: number): void => { t = s; }, off: (x: boolean): void => { net = !x; }, buy: (a: string): number => { const r = H.act(a); if (r?.do !== "pay") throw new Error(P.S.why); assert.ok(P.paid(r.order, r.amount, "p")); assert.equal(P.paid(r.order, r.amount, "p"), false); return r.amount; } };
}
test("a film pass: one film a day, given back in time, for its own person only", () => {
  const { H, P, buy, off } = make(); H.start("cinema"); H.act("one:river-900"); H.input("adults", "1"); H.act("seat:E3"); assert.equal(H.act("usefpass"), null); assert.ok(!H.html().includes("usefpass")); H.start("cinema"); H.act("fpass"); assert.equal(buy("buyfpass"), 2000); assert.equal(H.act("buyfpass"), null); assert.equal(H.trips(), "");
  const seat = (show: string, s: string): void => { H.start("cinema"); H.act(`one:${show}`); H.input("adults", "1"); H.act(`seat:${s}`); }; seat("river-900", "E3"); off(true); H.act("usefpass"); off(false); assert.equal(P.S.at, "one"); H.input("popcorn", "1"); assert.ok(!H.html().includes("usefpass")); assert.equal(H.act("usefpass"), null); H.input("popcorn", "0"); H.act("usefpass"); const o = H.order(P.S.id)!; assert.deepEqual([o.state, o.total, o.codes.length], ["booked", 0, 1]);
  seat("mask-1080", "E3"); H.act("usefpass"); assert.equal(P.S.why, "bc_i_fpass_today"); assert.equal(P.S.at, "one"); H.act(`order:${o.id}`); H.act("cancel"); assert.equal(o.state, "cancelled"); seat("mask-1080", "E3"); H.act("usefpass"); assert.equal(H.order(P.S.id)!.title, "The Ninth Mask");
});
test("a private show only while the hall is free, and money back until a day before", () => {
  const { H, P, buy, go } = make(); H.start("cinema"); H.act("private"); H.input("day", "2027-03-02"); H.input("hour", "1080"); assert.ok(H.html().includes("bc_i_private_busy")); assert.equal(H.act("buyprivate"), null); H.input("day", "2027-03-03"); assert.equal(buy("buyprivate"), 15120);   // 60% of 36 x 7.00; the hall has a show at 18:00 on the second
  const id = P.S.id; H.start("cinema"); H.act("private"); H.input("day", "2027-03-03"); H.input("hour", "1080"); assert.ok(H.html().includes("bc_i_private_busy")); H.act(`order:${id}`); go(Date.parse("2027-03-02T16:00:00Z") / 1000); assert.ok(H.html().includes("open:cancel")); go(Date.parse("2027-03-02T16:00:01Z") / 1000); assert.ok(!H.html().includes("open:cancel"));
  go(Date.parse("2027-03-02T16:00:00Z") / 1000); assert.deepEqual(H.act("cancel"), { do: "back", order: id, amount: 15120 });
});
test("two people pay for the same hall, and only the first keeps it", () => {
  const { H, P } = make(); H.start("cinema"); H.act("private"); H.input("day", "2027-03-04"); const a = H.act("buyprivate"); H.start("cinema"); H.act("private"); H.input("day", "2027-03-04"); const b = H.act("buyprivate"); assert.ok(a?.do === "pay" && b?.do === "pay"); assert.ok(P.paid(b.order, b.amount, "b")); assert.equal(P.paid(a.order, a.amount, "a"), false);
});
test("a show that stays empty is cheaper in its last three hours, never under the contract's price", () => {
  const { H } = make(); H.start("cinema"); H.act("one:river-soon"); assert.ok(H.html().includes("bc_i_less($7.00,$5.00)")); H.act("seat:A1"); H.act("seat:A2"); assert.equal((H.act("pay") as { amount: number }).amount, 1000); H.start("cinema"); H.act("one:river-900"); assert.ok(!H.html().includes("bc_i_less"));   // 30% off is 4.90, and the contract asks for 5.00
});
test("a season: a match is sold for its own part, once, and the rest can be given back", () => {
  const { H, P, buy, go } = make(); H.start("event"); H.act("season"); assert.equal(buy("buyseason"), 11000); const id = P.S.id; assert.equal(P.later("sell:0", id), null); H.act("sell:1"); assert.ok(H.html().includes("bc_i_selling")); H.act("keep:1"); assert.equal(P.later("sell:1", id), null); H.act("sell:1"); assert.deepEqual(P.later("sell:1", id), { do: "back", order: id, amount: 2200 }); H.act("keep:1"); assert.equal(P.extra.get(id)!.matches[1]!.state, "sold");
  go(P.extra.get(id)!.matches[0]!.at + 1); H.act("sell:0"); assert.equal(P.extra.get(id)!.matches[0]!.state, "mine"); assert.deepEqual(H.act("cancel"), { do: "back", order: id, amount: 6600 });   // three of five matches of 22.00 are left
});
test("a place at home opens at its hour, and a dinner says what is a gift", () => {
  const { H, P, buy, go } = make(); H.start("event"); H.act("one:concert"); assert.equal(buy("stream"), 900); const o = H.order(P.S.id)!; H.act("watch"); assert.ok(H.html().includes("bc_i_early(")); go(o.at); H.act("watch"); assert.ok(H.html().includes("bc_i_watching")); assert.ok(!H.html().includes("open:cancel")); go(o.at + 4 * 3600); H.act("watch"); assert.ok(H.html().includes("bc_i_over"));
  go(T0 + D); H.start("event"); H.act("one:dinner"); const h = H.html(); assert.ok(h.includes("$100.00") && h.includes("$60.00") && h.includes("$160.00")); assert.equal(buy("pay"), 16000);   // two places at 80.00, each a dinner worth 50.00
});
