/** Events and cinema for a guest (ts/src/bookmore.ts, ts/src/bookshow.ts), each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import type { BcLook } from "../src/bookcust.js";
import { mpOpen } from "../src/bookhub.js";
import type { ShowPart } from "../src/bookshow.js";

const T0 = Date.parse("2027-03-01T08:00:00Z") / 1000;
/** The service's earlier part, inside its full page (ts/src/offerview.ts). */
const older = (p: unknown): unknown => (p as { part?: unknown }).part ?? p;
function make() {
  let t = T0, net = true, n = 0; const w = (k: string, v: Record<string, string | number> = {}): string => `${k}(${Object.values(v).join()})`, look = { t: w, esc: (s: string) => s, icon: () => "", lang: "en", locale: "en", money: (x: number) => `$${(x / 100).toFixed(2)}`, num: (x: number) => String(x) } as unknown as BcLook;
  const H = mpOpen({ look: () => look, me: "me", by: "op", online: () => net, now: () => t, zone: () => "Africa/Kigali", currency: () => "USD", unit: () => 100, code: () => `C${++n}` }), P = older(H.part("event")) as ShowPart;
  return { H, P, go: (s: number): void => { t = s; }, off: (x: boolean): void => { net = !x; }, buy: (): string => { const r = H.act("pay"); if (r?.do !== "pay") throw new Error(P.S.why); assert.ok(P.paid(r.order, r.amount, "p")); return r.order; } };
}
test("an event: the price that was seen, one limit for each person, wheelchair places apart and adults only", () => {
  const { H, P, off, buy } = make(); H.start("event"); assert.ok(H.has("cinema") && !H.has("flight")); assert.ok(H.html().includes("bc_e_left(140)")); H.act("one:concert"); assert.ok(H.html().includes("bc_e_chairs(10)")); off(true); assert.equal(H.act("pay"), null); assert.ok(H.html().includes("bc_offline")); off(false);
  H.act("sec:S"); H.input("n", "4"); const a = H.act("pay"); assert.deepEqual(a, { do: "pay", order: P.S.id, amount: 7200 }); assert.ok(H.html().includes("bc_held(10)")); assert.ok(P.paid(P.S.id, 7200, "p1")); assert.equal(P.paid(P.S.id, 7200, "p1"), false); assert.equal(H.order(P.S.id)!.codes.length, 4); assert.ok(H.trips().includes("Harbour Concert"));   // 4 x 18.00
  H.start("event"); H.act("one:concert"); H.input("n", "1"); assert.equal(H.act("pay"), null); assert.equal(P.S.why, "bc_e_w_limit"); H.act("one:late"); H.act("pay"); assert.equal(P.S.why, "bc_e_w_adult"); H.input("adult", "", true); buy(); assert.equal(H.order(P.S.id)!.total, 2400);
  // the first 40 standing places cost 18.00: with 38 taken, two at 18.00 and one at 24.00
  const w = make(); w.H.start("event"); for (let i = 0; i < 19; i++) w.P.E.hold("concert", "S", `x${i}`, { n: 2, key: `x${i}` }); w.H.act("one:concert"); w.H.act("sec:S"); w.H.input("n", "3"); assert.ok(w.H.html().includes("$60.00")); assert.equal((w.H.act("pay") as { amount: number }).amount, 6000);
});
test("a waiting line, and a hold that ends", () => {
  const { H, P, go } = make(); H.start("event"); H.act("one:final"); H.act("join"); assert.ok(H.html().includes("bc_e_line()")); P.line.open(); go(T0 + 1200); const n = P.line.place(77); assert.ok(n >= 1 && n <= 5); assert.ok(H.html().includes(`bc_e_place(${n})`)); P.line.next(5); assert.ok(H.html().includes("bc_full_price"));
  const r = H.act("pay"); if (r?.do !== "pay") throw new Error("no"); go(T0 + 1801); assert.equal(H.act("again"), null); assert.equal(P.S.why, "bc_e_w_over"); assert.equal(P.paid(r.order, r.amount, "late"), false); assert.equal(P.E.free("final", "A"), 40);
});
test("a ticket passed on by a link, for no more than was paid, and an event that falls away", () => {
  const { H, P, buy } = make(); H.start("event"); H.act("one:concert"); const a = buy(), old = H.order(a)!.codes[0]!.code; H.act("open:pass"); H.input("price", "half"); H.act("pass"); assert.ok(H.html().includes("lynkomni.com/booking/ticket#")); H.act("unlink"); assert.equal(P.later("pass", a), null); H.act("pass"); assert.deepEqual(P.later("pass", a), { do: "back", order: a, amount: 3200 }); assert.equal(P.E.byCode(old), null); assert.ok(H.html().includes("bc_back_waits($32.00)")); P.refunded(a); assert.ok(H.html().includes("bc_back_done($32.00)")); assert.equal(H.trips(), "");   // half of 64.00
  H.start("event"); H.act("one:concert"); const b = buy(); P.more.get(b)!.changed = "moved"; H.act("choose:day"); assert.equal(H.order(b)!.state, "booked"); P.more.get(b)!.changed = "off"; assert.deepEqual(H.act("choose:money"), { do: "back", order: b, amount: 6400 });
});
test("a cinema basket: kinds, snacks, a gift card and the tax inside", () => {
  const { H, P } = make(); H.start("cinema"); assert.ok(H.html().includes("bc_m_film(03:20 PM)")); H.act("one:river-900"); H.act("seat:C3"); H.act("seat:C4"); assert.ok(H.html().includes("bc_m_lonely(C2, C3)")); H.act("these:C2-C3"); assert.ok(!H.html().includes("bc_m_lonely")); H.input("adults", "1"); H.input("kids", "1"); H.input("popcorn", "1"); H.input("gift", "", true); H.act("seat:C2"); H.act("seat:C3"); H.act("seat:C2"); H.act("seat:C3");
  P.S.seats = ["C2", "C3"]; assert.ok(H.html().includes("bc_m_tax($0.99)")); const r = H.act("pay"); assert.deepEqual(r, { do: "pay", order: P.S.id, amount: 220 }); assert.equal(P.gift.left(), 0);   // 7.00 + 4.20 + 3.00 = 14.20 less 12.00; 11.20 holds 0.53 at 5% and 3.00 holds 0.46 at 18%
  assert.ok(P.paid(P.S.id, 220, "p")); assert.equal(P.more.get(P.S.id)!.brought, "C2"); assert.equal(P.snacks.stock.get("popcorn"), 39); assert.deepEqual(H.act("cancel"), { do: "back", order: P.S.id, amount: 220 }); assert.equal(P.gift.left(), 1200);
  H.start("cinema"); H.act("one:mask-1080"); H.input("adults", "1"); H.input("kids", "1"); P.S.seats = ["A1", "A2"]; H.input("ages", "11"); assert.ok(H.html().includes("bc_m_too_young(12)") && !H.html().includes("mp:pay")); H.input("ages", "12"); assert.ok(H.html().includes("mp:pay"));
});
test("snacks later, a film that stops, and friends who choose and pay together", () => {
  const { H, P, buy } = make(); H.start("cinema"); H.act("one:river-900"); H.act("seat:A1"); H.act("seat:A2"); const a = buy(); H.act("open:snacks"); H.input("water", "2"); const s = H.act("snacks"); assert.deepEqual(s, { do: "pay", order: a, amount: 500 }); assert.ok(P.paid(a, 500, "p2")); assert.equal(H.order(a)!.paid, 1900); P.more.get(a)!.changed = "stopped"; H.act("choose:again"); assert.equal(P.S.did, "bc_m_again_ok()"); assert.equal(H.order(a)!.state, "booked");   // 14.00 and 3.00 + 2.00
  H.start("cinema"); H.act("friends"); assert.ok(!H.html().includes("mp:together")); H.act("vote:mask"); H.act("vote:river"); H.act("together"); const o = P.friends!.order; assert.equal(H.order(o)!.total, 2800); P.later("together", o); assert.deepEqual(H.act("part"), { do: "pay", order: o, amount: 700 }); assert.ok(P.paid(o, 700, "me")); assert.equal(H.order(o)!.state, "booked"); H.html(); assert.equal(P.S.at, "order"); assert.deepEqual(H.act("cancel"), { do: "back", order: o, amount: 700 });   // each one gets their own part back
});

test("friends choose their own places on the hall's layout; the best place is beside them, and all are held together", () => {
  const { H, P } = make(); H.start("cinema"); H.act("friends"); H.act("vote:river"); let h = H.html(); assert.equal((h.match(/class="pp-friend"/g) ?? []).length, 2); const T = P.friends!.T!, ama = T.picks.get("ama")!;
  H.act(`pk:place:${ama}`); assert.equal(T.picks.get("me"), undefined); assert.ok(H.html().includes("pp_k_friend")); H.act("pk:best"); const mine = T.picks.get("me")!; assert.ok(mine && mine !== ama); assert.equal(mine.split("-")[0], ama.split("-")[0]);
  H.act("together"); const o = H.order(P.friends!.order)!; assert.equal(o.what.split(", ").length, 4); assert.equal(o.total, 2800);
});
test("the hall takes away a guest's places: others at the same price or the money back, once, and the same code", () => {
  const { H, P } = make(); H.start("event"); P.sample("show_gone"); const o = H.order(P.S.id)!, was = o.codes.map((c) => c.code), x = H.html(); assert.ok(x.includes("bc_g_gone(") && x.includes("bc_g_how(2)") && !x.includes("choose:seats") && !x.includes("$28")); const lost = [...P.E.tickets.values()].filter((t) => t.state === "lost"); assert.equal(lost.length, 2);
  assert.equal(P.E.scan(was[0]!, "garden").why, "no_place"); H.act("choose:seats"); assert.equal(P.S.why, "bc_e_w_limit"); H.act("pk:best"); assert.ok(H.html().includes("choose:seats")); H.act("choose:seats"); assert.ok(H.html().includes("bc_g_new(")); assert.deepEqual(o.codes.map((c) => c.code), was); assert.ok(lost.every((t) => t.state === "sold" && t.paid === 2800 && o.codes.some((c) => c.name === t.seat)));
  assert.equal(P.E.scan(was[0]!, "garden").ok, true);
  const w = make(); w.H.start("event"); assert.deepEqual(w.P.sample("show_gone_back"), { do: "back", order: w.P.S.id, amount: 5600 }); assert.equal(w.P.E.events.get("garden")!.sections.reduce((n, s) => n + w.P.E.taken("garden", s.id), 0), 0);
});
test("food to the guest's own place: paid now or when it comes, it follows a moved guest, and what cannot be brought comes back", () => {
  const { H, P } = make(); H.start("event"); P.sample("show_food"); const o = H.order(P.S.id)!; H.input("popcorn", "1"); H.input("water", "2"); assert.ok(H.html().includes("bc_g_food")); assert.deepEqual(H.act("snacks"), { do: "pay", order: o.id, amount: 500 }); assert.ok(P.paid(o.id, 500, "f1"));   // 3.00 and 2 x 1.00
  assert.equal(P.food[0]!.place, "West Wing E5"); assert.ok(H.html().includes("bc_m_brought(West Wing E5)")); H.act("open:snacks"); H.input("popcorn", "0"); H.input("water", "1"); H.act("snackscash"); assert.equal(o.paid, 6100); assert.ok(H.html().includes("bc_g_f_take($1.00)")); assert.equal(P.snacks.stock.get("water"), 57);
  P.brings("f1", "making"); assert.ok(H.html().includes("bc_g_f_making")); P.brings("f1", "given"); P.brings("f2", "back"); assert.ok(H.html().includes("bc_g_f_none") && H.html().includes("bc_g_f_given")); assert.equal(P.snacks.stock.get("water"), 58);
});
