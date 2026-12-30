import { test } from "node:test"; import assert from "node:assert/strict";
import { PlansPage, type PpLook } from "../src/planspage.js";
const P = [["lynkacc", 600, 1900, 4900], ["lynkinv", 700, 1900, 4800], ["lynkcrm", 600, 1900, 4900], ["lynkpos", 1500, 3500, 8900], ["lynkqueue", 5500, 11500, 24900]].map(([f, ...c]) => ({ family: f as string, name: f as string, group: "g", tiers: ["free", "plus", "pro", "max"], cents: [0, ...(c as number[])] }));
const L: PpLook = { t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, money: (c) => `$${(c / 100).toFixed(2)}`, locale: "en", online: true, still: true, may: true, today: "2026-11-25", label: (f) => f, tier: (x) => x, mark: () => "", esc: (s) => s };
const make = (): PlansPage => new PlansPage(P, "2026-11-25", [["2026-11-05", "lynkpos", "pro"], ["2026-11-10", "lynkinv", "plus"]], () => true);
test("the price seen before the yes is the price paid, and only the provider's answer changes the plans", () => {
  const p = make(), was = p.clock.charged; p.act("pl:see:lynkqueue:plus", L); const seen = p.ask!.now, month = p.ask!.month; assert.ok(seen > 0);
  assert.equal(p.act("pl:yes", L), "wait"); assert.equal(p.clock.charged, was); assert.equal(p.clock.plans.lynkqueue, undefined);
  p.answer(false); assert.equal(p.ask!.state, "failed"); assert.equal(p.clock.charged, was);
  p.act("pl:yes", L); p.answer(true); assert.equal(p.clock.charged - was, seen); assert.equal(p.clock.look("2026-11-25").price, month); p.answer(true); assert.equal(p.clock.charged - was, seen);
  assert.equal(month, 8275);   // LynkQueue 55.00 and LynkPOS 35.00 at 10% off are 81.00, and LynkInv adds a quarter of 7.00: 1.75; more than 97.00 at 15% off, 82.45
});
test("stopping says until when and the price after it; keeping it puts all back", () => {
  const p = make(); p.act("pl:stop:lynkinv", L); assert.equal(p.ask!.from, "2026-12-10"); assert.equal(p.ask!.month, 3500); p.act("pl:yes", L); assert.equal(p.clock.look("2026-11-25").state, "going_down"); assert.match(p.page(L), /sb_ends/);
  p.act("pl:keep:lynkinv", L); assert.equal(p.clock.look("2026-11-25").state, "on");
});
test("offline and for staff nothing can be changed", () => {
  const p = make(); p.act("pl:see:lynkqueue:plus", { ...L, online: false }); assert.equal(p.ask, null); assert.match(p.page({ ...L, online: false }), /sb_offline/);
  assert.doesNotMatch(p.page({ ...L, may: false }), /\$/);
});
test("a pause costs nothing until the plan is back, and it can be woken before", () => {
  // LynkInv is paid to 10 December; two months of pause: back on 10 February 2027
  const p = make(); p.act("pl:pause:lynkinv:4", L); assert.equal(p.ask, null); p.act("pl:pause:lynkinv:2", L); assert.deepEqual([p.ask!.from, p.ask!.back, p.ask!.month, p.ask!.now], ["2026-12-10", "2027-02-10", 3500, 0]); p.act("pl:yes", L);
  assert.match(p.page(L), /sb_pause_says/); assert.deepEqual(p.clock.look("2026-11-25").paused, ["lynkinv"]); p.act("pl:keep:lynkinv", L); assert.deepEqual(p.clock.look("2026-11-25").paused, []);
  const q = new PlansPage(P, "2026-12-20", [["2026-11-05", "lynkpos", "pro"], ["2026-11-10", "lynkinv", "plus"]], () => true); q.act("pl:pause:lynkinv:1", L); q.act("pl:yes", L); q.clock.run("2027-01-12"); assert.ok(q.clock.asleep["lynkinv"]);
});
test("a swap shows the difference first and keeps the number of plans", () => {
  const p = make(), n = p.clock.look("2026-11-25").count; p.act("pl:open:lynkinv", L); p.act("pl:swapping:lynkinv", L); assert.match(p.page(L), /pl:see:lynkcrm:plus/); p.act("pl:see:lynkcrm:pro", L); assert.deepEqual([p.ask!.act, p.ask!.old], ["swap", "lynkinv"]); const now = p.ask!.now, was = p.clock.charged; assert.ok(now > 0);
  assert.equal(p.act("pl:yes", L), "wait"); p.answer(true); assert.equal(p.clock.charged - was, now); assert.equal(p.clock.plans["lynkinv"], undefined); assert.equal(p.clock.look("2026-11-25").count, n); assert.equal(p.swapping, "");
});
test("companies of the same proven owner: the price of counting together is seen first, and going apart puts all back", () => {
  const p = new PlansPage(P, "2026-11-25", [["2026-11-25", "lynkqueue", "plus"]], () => true, [{ id: "a", name: "Lake Bakery", held: [["2026-11-25", "lynkqueue", "plus"]], proven: true }, { id: "b", name: "Hill Tailors", held: [], proven: false }]);
  assert.equal(p.clock.look("2026-11-25").price, 5500); p.act("pl:co:a", L); const html = p.page(L); assert.match(html, /sb_co_join_says.*110\.00.*99\.00/); assert.equal(p.clock.look("2026-11-25").price, 5500);   // 2 x 55.00 less 10%
  p.act("pl:coyes:a", L); assert.equal(p.clock.look("2026-11-25").price, 9900); assert.match(p.page(L), /Lake Bakery/); assert.doesNotMatch(p.page(L), /data-act="pl:stop:a\|/);
  p.act("pl:co:b", L); p.act("pl:coyes:b", L); assert.deepEqual([...p.inside], ["a"]);   // no proof, no counting
  p.act("pl:co:a", L); assert.match(p.page(L), /sb_co_leave_says/); p.act("pl:coyes:a", L); assert.equal(p.clock.look("2026-11-25").price, 5500); assert.equal(p.clock.look("2026-11-25").count, 1);
});
test("the bill by branch adds up, a second person's yes comes before the payment, and a code opens the bill for an accountant only", () => {
  const p = new PlansPage(P, "2026-11-25", [["2026-11-25", "lynkqueue", "plus"], ["2026-11-25", "lynkinv", "plus"]], () => true, [], { branches: ["North", "South", "East"], clients: [{ name: "Lake Bakery", count: 2, price: 1620, saved: 180, next: "2026-12-03" }] });
  const total = p.clock.look("2026-11-25").price; assert.equal(total, 5675);   // 55.00 + 7.00 at 10% off are 55.80; LynkInv adds a quarter of its price at least: 55.00 + 1.75
  p.input("pl:pays:lynkinv", "South"); assert.equal(p.byBranch().reduce((a, b) => a + b.pay, 0), total); p.input("pl:pays:lynkqueue", "South"); assert.deepEqual(p.byBranch().map((x) => x.pay), [0, total, 0]);
  p.input("pl:second", "50"); p.act("pl:see:lynkpos:max", L); assert.equal(p.act("pl:yes", L), "wait"); assert.equal(p.ask!.state, "second"); assert.match(p.page(L), /sb_second_wait/); assert.equal(p.act("pl:yes", L), "draw"); p.answer(true); assert.ok(p.clock.plans["lynkpos"]);
  p.act("pl:code", L); assert.match(p.code!.text, /^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/); const eye = { ...L, may: false }; assert.doesNotMatch(p.page(eye), /sb_month/); p.input("pl:typed", "WRONG"); p.act("pl:check", eye); assert.match(p.page(eye), /sb_code_no/);
  p.input("pl:typed", p.code!.text); p.act("pl:check", eye); assert.match(p.page(eye), /sb_month/); assert.doesNotMatch(p.page(eye), /pl:stop|pl:yes/);
});
test("a change planned for a day costs at most what was shown, counts the changes planned before it and can be taken back", () => {
  const p = new PlansPage(P, "2026-11-25", [["2026-11-25", "lynkqueue", "plus"]], () => true); p.act("pl:see:lynkinv:plus", L); p.act("pl:later", L); assert.match(p.page(L), /sb_later_day/);
  p.input("pl:day", "2026-11-25"); p.act("pl:onday", L); assert.match(p.page(L), /sb_later_bad/); assert.equal(p.planned.length, 0);
  p.input("pl:day", "2026-12-25"); assert.equal(p.onDay("2026-12-25"), 175); p.act("pl:onday", L);   // both start a month that day: 55.00 + a quarter of 7.00; 56.75 less 55.00
  assert.deepEqual(p.planned.map((x) => [x.on, x.most]), [["2026-12-25", 175]]); assert.equal(p.clock.plans["lynkinv"], undefined); assert.match(p.page(L), /sb_later_list/);
  p.act("pl:stop:lynkqueue", L); p.act("pl:later", L); p.input("pl:day", "2026-12-01"); p.act("pl:onday", L); assert.deepEqual(p.planned.map((x) => x.q.act), ["drop", "buy"]); assert.equal(p.clock.plans["lynkqueue"]!.on, true);
  p.act("pl:undo:2", L); p.act("pl:undo:1", L); assert.equal(p.planned.length, 0);
});

test("somebody of the team asks for a plan without seeing a price; the owner sees what it really adds, and nothing is bought by asking", () => {
  const p = make(), S = { ...L, may: false, me: "ama.k" }; let h = p.page(S); assert.ok(h.includes('data-act="pl:want"')); assert.ok(!/\$|\d{3}/.test(h.replace(/<[^>]*>/g, "")), "no price for the team"); p.input("pl:wish", "lynkqueue"); p.act("pl:want", S); p.act("pl:want", S); assert.equal(p.wants.length, 1); assert.ok(p.page(S).includes("sb_wanted")); assert.equal(p.clock.plans["lynkqueue"], undefined);
  h = p.page(L); assert.ok(h.includes("sb_want_team") && h.includes("@ama.k")); p.act("pl:unwant:lynkqueue", S); assert.equal(p.wants.length, 1, "only the owner answers"); p.act("pl:unwant:lynkqueue", L); assert.equal(p.wants.length, 0); assert.ok(!p.page(L).includes("sb_want_team"));
});
