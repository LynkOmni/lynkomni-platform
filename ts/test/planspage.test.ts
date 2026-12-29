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
