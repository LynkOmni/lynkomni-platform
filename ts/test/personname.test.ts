/** How a person shows to anyone else (REAL NAME UPDATE 103; ts/src/personname.ts), on a review and on a gift. */
import test from "node:test";
import assert from "node:assert/strict";
import { personNameHtml } from "../src/personname.js";
import { mcForm, mcReviewHtml, mcSent, mcTap, type McLook, type McOrder } from "../src/marketcare.js";

const t = (k: string, v?: Record<string, string | number>): string => (v ? `${k}:${Object.values(v).join(",")}` : k);
test("the chosen name with the @username under it; the mark and the earlier name only when they are there", () => {
  assert.equal(personNameHtml({ name: "Grace K.", username: "grace.k" }, t), '<span class="who" data-names="off"><strong><bdi>Grace K.</bdi></strong><span class="who-at" dir="ltr">@grace.k</span></span>');
  const all = personNameHtml({ name: "<b>", username: "g.k", checked: true, was: "Grace U." }, t); assert.match(all, /&lt;b&gt;/); assert.match(all, /who_checked/); assert.match(all, /who_was:Grace U\.</);
  assert.doesNotMatch(personNameHtml({ name: "@g.k", username: "g.k" }, t), /who-at/);                                // a refused name shows the username once
});
test("a review carries the name only when its writer ticks it", () => {
  const me = { name: "Grace K.", username: "grace.k" }, o = { t, esc: (s: string) => s, icon: () => "", money: () => "", num: (n: number) => String(n), btn: { primary: "p", secondary: "s" }, online: true } as unknown as McLook;
  const order = (): McOrder => ({ order: "o1", shop: "s", when: "", lines: [{ id: "a", name: "Rice", price: 100, qty: 1 }], step: "received", since: 0, delivery: 0, back: 0, cash: true, rule: null, problem: null, rets: {}, revs: {}, owed: null } as unknown as McOrder);
  const f = mcForm(), p = order(); f.picked = ["a"]; f.stars = 5; assert.match(mcReviewHtml(p, f, 0, o, me), /mk_v_unnamed/); assert.doesNotMatch(mcReviewHtml(p, f, 0, o, me), /Grace/);
  mcSent("review", p, f, me); assert.equal(p.said!["a"]!.by, null);
  const g = mcForm(), q = order(); g.picked = ["a"]; g.stars = 5; assert.ok(mcTap(g, "named", "")); assert.match(mcReviewHtml(q, g, 0, o, me), /Grace K\./); mcSent("review", q, g, me); assert.deepEqual(q.said!["a"]!.by, me);
});
