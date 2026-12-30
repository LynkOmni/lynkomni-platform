import { test } from "node:test"; import assert from "node:assert/strict";
import { readFileSync } from "node:fs"; import { LiveSaver, stStart, type StKept, type StLine } from "../src/savertool.js"; import type { SvTier } from "../src/saver.js";
const ROLE = (p: string): string => ({ ana: "owner", ben: "manager", cy: "cashier" })[p] ?? "";
const make = (tier: SvTier = "pro", x: Partial<ConstructorParameters<typeof LiveSaver>[0]> = {}): LiveSaver => new LiveSaver({ country: "RW", tier, practice: true, role: ROLE, ceiling: 2500, ...x });
const l = (id: string, price: number, more: Partial<StLine> = {}): StLine => ({ id, price, ...more });
const three = [l("a", 2000), l("b", 2000), l("c", 2000)];
const on = (e: LiveSaver, patch = {}, day = "2027-01-01"): string => { const id = e.newId(); assert.deepEqual(e.keep(day, "ana", { ...stStart("lynkpos.sale", id, "Take more"), steps: [[2, 500], [3, 1000]], ...patch }), []); e.effect(day, "ana", id, [three]); assert.equal(e.switchOn(day, "ana", id, e.fullRate("lynkpos.sale")), ""); return id; };
test("the locked examples: three at 20 cost 54, the cut on Pro is 0.36, one back refunds 16", () => {
  const e = make(); on(e); const s = e.sell("s1", "2027-02-15", "", three); assert.deepEqual([s.pay, s.cut, s.saved], [5400, 36, 600]);
  assert.deepEqual(e.giveBack("s1", three.slice(0, 2)), { refund: 1600, pay: 3800, cut: 19 });   // two at 5% off are 38.00; 1% of the 19.00 beyond the dearest
  assert.equal(e.giveBack("s1", []).refund, 3800);
});
test("the first 30 days are free of the cut", () => { const e = make(); on(e); assert.equal(e.quote("2027-01-30", "", three).cut, 0); assert.equal(e.quote("2027-01-31", "", three).cut, 36); });
test("nothing starts by itself: the effect and the cut are seen first, a cashier may not, a change switches off", () => {
  const e = make(), r = { ...stStart("lynkpos.sale", "r9", "More"), steps: [[2, 500]] as const }; assert.deepEqual(e.keep("2027-01-01", "cy", r), ["not_allowed"]); assert.deepEqual(e.keep("2027-01-01", "ana", r), []);
  assert.equal(e.quote("2027-01-01", "", three).pay, 6000); assert.equal(e.switchOn("2027-01-01", "ana", "r9", 100), "see_effect"); e.effect("2027-01-01", "ana", "r9", [three]);
  assert.equal(e.switchOn("2027-01-01", "ana", "r9", 0), "see_cut"); assert.equal(e.switchOn("2027-01-01", "cy", "r9", 100), "not_allowed"); assert.equal(e.switchOn("2027-01-01", "ben", "r9", 100), "");
  e.keep("2027-01-02", "ana", { ...r, steps: [[2, 800]] }); assert.equal(e.rules[0]!.on, false); assert.equal(e.quote("2027-01-02", "", three).why[0]!.reason, "not_on");
});
test("a country the lawyer has not checked stays off for real customers", () => { const e = make("pro", { practice: false }); e.keep("2027-01-01", "ana", stStart("lynkpos.sale", "r1", "x")); e.effect("2027-01-01", "ana", "r1", [three]); assert.equal(e.switchOn("2027-01-01", "ana", "r1", 100), "law"); });
test("test 17: the profit guard holds at a busy till, offline, with the cut already inside", () => {
  const e = make("free"); on(e, { steps: [[2, 3000], [3, 5000]] }); let seed = 7; const rnd = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 4000; i++) { const lines = Array.from({ length: 1 + rnd(7) }, (_, j) => { const price = 50 + rnd(9000); return l(`i${j}`, price, { cost: Math.floor((price * (20 + rnd(80))) / 100) }); });
    const s = e.sell(`s${i}`, "2027-03-01", "", lines, { device: `t${i % 5}`, cash: true }), cost = lines.reduce((a, x) => a + x.cost!, 0); assert.ok(s.pay - s.cut >= cost, `sale ${i}`); assert.ok(s.pay <= s.normal); assert.equal(e.quote("2027-03-01", "", lines).lines.reduce((a, b) => a + b, 0), s.pay); }
  assert.ok(e.month("2027-03").cutBill > 0); assert.equal(e.month("2027-03").cutOnline, 0);
});
test("the ten criteria", () => {
  const e = make(); on(e, { ceilDay: 1000, branches: ["one"], from: "2027-02-01", to: "2027-02-28" }); const q = (lines: StLine[], day = "2027-02-10", b = "one") => e.quote(day, b, lines), why = (x: ReturnType<typeof q>) => x.why[0]?.reason;
  assert.equal(why(q([three[0]!])), "first_step"); assert.equal(why(q([three[0]!, l("free", 0)])), "first_step");                         // two or more things, really paid
  assert.equal(why(q([three[0]!, l("m", 2000, { goods: "medicines" })])), "first_step"); assert.equal(why(q([three[0]!, l("p", 2000, { partner: true })])), "first_step");   // the law, the seller's own price
  assert.equal(why(q([l("a", 2000), l("a", 2000)])), "first_step");                                                                       // twice the same item is one thing
  assert.equal(why(q(three.map((x) => ({ ...x, min: x.price })))), "lowest_price"); assert.equal(q([l("a", 2000, { deal: 4000 }), l("b", 2000)]).pay, 1200 + 1900);   // the bigger one stays, never both
  assert.equal(why(q(three, "2027-03-01")), "dates"); assert.equal(why(q(three, "2027-02-10", "two")), "branch");
  e.sell("d1", "2027-02-10", "one", three); assert.equal(why(q(three)), "ceiling_day"); assert.equal(q(three).pay, 6000); assert.equal(q(three, "2027-02-11").pay, 5400);
});
test("tiers: rules, branches and trials", () => {
  const f = make("free"); on(f); assert.deepEqual(f.keep("2027-01-01", "ana", stStart("lynkpos.sale", "r7", "x")), ["plan_rules"]); assert.equal(f.mayTry(), false);
  const p = make("plus"); assert.deepEqual(p.keep("2027-01-01", "ana", { ...stStart("lynkpos.sale", "r1", "x"), branches: ["one"] }), ["plan_branches"]); assert.equal(make("pro").mayTry(), true);
});
test("the trial on past sales changes nothing and shows the profit", () => {
  const e = make(); e.keep("2027-01-01", "ana", { ...stStart("lynkpos.sale", "r1", "x"), steps: [[2, 500], [3, 1000]], guard: false });
  const r = e.effect("2027-01-01", "ana", "r1", [three.map((x) => ({ ...x, cost: 1000 })), [l("a", 2000, { cost: 1000 })], three.map((x) => ({ ...x, cost: 1900 }))])!;
  assert.deepEqual(r, { sales: 3, touched: 2, normal: 14000, given: 1200, cut: 72, profitBefore: 3000 + 1000 + 300, profitAfter: 2364 + 1000 - 336, costKnown: true, below: 1 }); assert.equal(e.sales.length, 0);
});
test("offline tills meet later: each sale once, never refused, and the ceiling's overrun is shown", () => {
  const a = make(); const id = on(a, { ceilDay: 700 }); const b = make(); b.rules = structuredClone(a.rules); b.first = a.first; a.sell("x1", "2027-02-01", "", three); const s = b.sell("x2", "2027-02-01", "", three);
  assert.equal(a.join(s), true); assert.equal(a.join(s), false); assert.deepEqual(a.over("2027-02-01"), [{ rule: id, day: 500, month: 0 }]);
});
test("after 60 days without more big baskets it asks, and never stops by itself", () => {
  const e = make(); const id = on(e); const before = Array.from({ length: 5 }, (_, i) => ({ day: `2026-12-1${i}`, things: 3 })); for (let i = 0; i < 4; i++) e.sell(`w${i}`, `2027-02-0${i + 1}`, "", three);
  assert.equal(e.worth(id, "2027-02-20", before), null); assert.deepEqual(e.worth(id, "2027-03-02", before), { given: 2400, before: 5, after: 4, ask: true }); assert.equal(e.rules[0]!.on, true); assert.equal(e.worth(id, "2027-03-02", before.slice(0, 2))!.ask, false);
});
test("the cloud and the device give the same price, share and reasons for the same basket", () => {
  const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/saver-tool.v1.json", import.meta.url).pathname, "utf8")) as { cases: Record<string, any>[] }; assert.ok(V.cases.length >= 400);   // eslint-disable-line
  for (const [n, c] of V.cases.entries()) {
    const e = new LiveSaver({ country: "XX", tier: c["tier"], practice: true, role: ROLE, ceiling: c["ceiling"], coin: c["coin"] }); e.first = c["first"];
    e.rules = (c["rules"] as Record<string, any>[]).map((r) => ({ ...r, ceilDay: r["ceil_day"], ceilMonth: r["ceil_month"], since: "", agreed: 0, seen: "", by_whom: "" }) as unknown as StKept);
    const q = e.quote(c["day"], "", c["lines"] as StLine[]), x = c["expect"]; assert.deepEqual({ rule: q.rule?.id ?? null, pay: q.pay, normal: q.normal, saved: q.saved, percent: q.percent, count: q.count, rate: q.rate, cut: q.cut, lines: q.lines, why: q.why, next: q.next }, x, `case ${n}`);
  }
});
