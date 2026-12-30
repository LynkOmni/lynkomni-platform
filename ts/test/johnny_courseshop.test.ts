/** Johnny's LynkAcademy tasks for finding and buying a course (leader's options, piece 1). Every figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CourseShopView, csFind, csNone, csSample } from "../src/courseshop.js";
import type { CsLook } from "../src/courseshop.js";
const DAY = "2027-03-01", unit = (n: number): number => n * 100, same = (s: string): string => s;
const look = (answers: ((paid: boolean) => void)[]): CsLook => ({ t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, icon: () => "", lang: () => "en", num: String, money: (n, c) => `${c} ${n}`, today: () => DAY, online: () => true, ready: () => true, pay: (step, v) => `[${step} ${v.amount} ${v.what}]`, ask: (_o, a) => void answers.push(a), redraw: () => undefined, draw: (n) => n - 1, learn: () => "", note: () => undefined });

test("ACA-21: a buyer finds a course, and nobody can pay for the first place", () => {
  const s = csSample(DAY, "USD", unit), { L, all, ids } = s, find = (q: string, f = csNone(), sort = "best"): string[] => csFind(L, all, q, f, sort, same, (x) => x).map((c) => c.offer);
  assert.deepEqual(find("cs_x_fire").slice(0, 1), [ids.fire], "a word of the title comes before the same word further down");
  assert.deepEqual(find("", csNone(), "price_low"), [ids.code, ids.fire, ids.care]);           // 0, 12.00, 18.00
  assert.deepEqual(find("", { ...csNone(), stars: 4 }), [ids.care]);                            // (5+5+4+5+4+5) / 6 = 28 / 6 = 4.6; the others have none
  assert.deepEqual(find("", { ...csNone(), long: "middle" }), [ids.care]);                      // 40 + 50 = 90 minutes; the others 15 and 25
  assert.deepEqual(find("", { ...csNone(), free: true, level: "start" }), [ids.code]); L.stop("lake", ids.code); assert.deepEqual(find("", { ...csNone(), free: true }), [], "a stopped course is never found");
});

test("ACA-22: a code, a team of three and money back, to the cent", () => {
  const { L, ids } = csSample(DAY, "USD", unit), f = ids.fire;
  assert.deepEqual(L.total(f, 3, "spring10", DAY), { full: 3600, off: 360, pay: 3240 });        // 3 x 12.00 = 36.00; 10% of 12.00 = 1.20 each, 3.60; 32.40
  assert.deepEqual(L.codeFor(f, "AUTUMN", DAY), { why: "over" }); assert.deepEqual(L.codeFor(f, "NOPE", DAY), { why: "unknown" });
  assert.equal(L.buy("ana", f, 3600, DAY, { kind: "seats", places: 3, code: "SPRING10" }).why, "price_changed", "never another amount than the one shown");
  const id = L.buy("ana", f, 3240, DAY, { kind: "seats", places: 3, code: "SPRING10" }).id!; assert.equal(L.answer(id, true, "p1", DAY), "paid"); assert.equal(L.codes[0]!.left, 49);
  assert.equal(L.answer(id, true, "p1", DAY), "paid"); assert.equal(L.codes[0]!.left, 49, "the same answer twice counts once");
  for (const who of ["Ben", "Cy", "Ben"]) assert.ok(L.giveSeat("ana", id, who, DAY).ok); assert.equal(L.order(id)!.opened.length, 2);
  assert.equal(L.back(id, DAY), 1080, "Ben and Cy opened theirs; one of three places is left: 32.40 / 3"); assert.equal(L.back(id, "2027-03-16"), 0, "15 days later the 14 days are over");
  assert.equal(L.addCode("ana", f, "MINE", 1000, DAY, 5, DAY).why, "offer"); assert.equal(L.addCode("kitchen", f, "LONG", 1000, "2027-07-01", 5, DAY).why, "limits", "122 days is more than 90");
});

test("ACA-23: a present opens once, for one person, and a lost code is replaced", () => {
  const answers: ((paid: boolean) => void)[] = [], s = csSample(DAY, "USD", unit), V = new CourseShopView(s.L, s.all, "ana", look(answers)), f = s.ids.fire;
  V.go({ at: "buy", id: f }); V.act("cs:kind:gift"); V.act(`cs:topay:${f}`); assert.match(V.html(), /\[review USD 1200/); V.act("pay:send"); assert.match(V.html(), /\[waiting/); assert.doesNotMatch(V.html(), /cs-big/, "no code before the partner says paid");
  answers[0]!(true); const code = />([A-Z0-9-]{9})</.exec(V.html())![1]!; V.act("pay:close"); const order = s.L.orders[0]!; assert.equal(JSON.stringify(order).includes(code.replace("-", "")), false, "the order keeps only its print");
  V.act(`cs:newcode:${order.id}`); const fresh = />([A-Z0-9-]{9})</.exec(V.html())![1]!; const B = new CourseShopView(s.L, s.all, "ben", look([])); B.gift = fresh.toLowerCase(); B.act("cs:usecode"); assert.match(B.html(), /cs_open_now/);
  const C = new CourseShopView(s.L, s.all, "cy", look([])); C.gift = fresh; C.act("cs:usecode"); assert.match(C.html(), /cs_e_used/); assert.equal(s.L.back(order.id, DAY), 0, "an opened present is no longer the buyer's to give back");
});

test("ACA-24: only a learner reviews, a report counts once, and a refused payment opens nothing", () => {
  const answers: ((paid: boolean) => void)[] = [], s = csSample(DAY, "USD", unit), V = new CourseShopView(s.L, s.all, "ana", look(answers)), f = s.ids.fire;
  V.go({ at: "buy", id: f }); V.act(`cs:topay:${f}`); V.act("pay:send"); answers[0]!(false); assert.match(V.html(), /\[failed/); assert.equal(s.seen.size, 0); V.act("pay:again"); V.act("pay:send"); answers[1]!(true); assert.match(V.html(), /\[done/); assert.equal(s.L.orders.filter((o) => o.state === "paid").length, 1);
  V.go({ at: "review", id: f }); V.act("cs:star:5"); V.act(`cs:rate:${f}`); assert.match(V.html(), /cs_review_rule/); assert.equal(s.L.ratings.filter((r) => r.offer === f).length, 0); s.seen.set("ana|cs_x_fire", 3334);
  V.input("text", "Call me 0788 123 456"); V.act(`cs:rate:${f}`); assert.match(V.html(), /mk_no_contact/); V.input("text", "Clear."); V.act(`cs:rate:${f}`); assert.equal(s.L.ratings.filter((r) => r.offer === f).length, 1);
  for (let i = 0; i < 2; i++) { V.go({ at: "report", id: f }); V.act("cs:why:harmful"); V.act(`cs:tell:${f}`); } assert.equal(s.L.reports.length, 1); assert.equal(V.html().includes("ana"), false);
});
