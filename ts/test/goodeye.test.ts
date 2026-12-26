/** The camera above the scale, on drawn goods in changing light: it suggests, it says when it does not know, and it keeps no picture. */
import { test } from "node:test"; import assert from "node:assert/strict";
import { LiveSelf } from "../src/selflive.js"; import { LiveTill } from "../src/tilllive.js"; import { tcShop } from "../src/tillcart.js";
import { LiveGoodEye, geAway, geDrawn, geLook, type GeDrawn } from "../src/goodeye.js";
const KINDS: GeDrawn[] = ["apples", "bananas", "tomatoes", "limes", "aubergines"], taught = (): LiveGoodEye => { const E = new LiveGoodEye(); for (const k of KINDS) for (let i = 1; i <= 6; i++) assert.ok(E.teach(k, geDrawn(k, i)).ok); return E; };

test("new looks in other light and other places find the right goods", () => {
  const E = taught(); let first = 0, shown = 0; for (const k of KINDS) for (let i = 100; i < 140; i++) { const g = E.guess(geDrawn(k, i))!; if (g[0]?.sku === k) first++; if (g.some((x) => x.sku === k)) shown++; }
  assert.ok(first >= 190, `${first} of 200 right at once`); assert.equal(shown, 200); const m = E.measured()!; assert.equal(m.of, 30); assert.ok(m.first >= 28 && m.shown === 30, JSON.stringify(m));
});
test("an empty plate, goods nobody taught, and too few looks", () => {
  const E = taught(); assert.equal(E.guess(geDrawn("nothing", 5)), null); assert.deepEqual(E.teach("apples", geDrawn("nothing", 1)), { ok: false, why: "nothing", looks: 6 }); E.forget("aubergines"); for (let i = 50; i < 70; i++) assert.deepEqual(E.guess(geDrawn("aubergines", i)), [], "not known here is said, not guessed");
  const F = new LiveGoodEye(); F.teach("limes", geDrawn("limes", 1)); F.teach("limes", geDrawn("limes", 2)); assert.deepEqual(F.guess(geDrawn("limes", 3)), []); assert.equal(F.measured(), null); for (let i = 3; i < 30; i++) F.teach("limes", geDrawn("limes", i)); assert.equal(F.known[0]!.looks.length, 12);
});
test("what is kept is 21 whole numbers, never a picture", () => { const l = geLook(geDrawn("apples", 3))!; assert.equal(l.length, 21); assert.ok(l.every((x) => Number.isInteger(x) && x >= 0 && x <= 1000), String(l)); assert.equal(geAway(l, l), 0); });
test("the shopper chooses and the scale gives the weight: 640 g at 18.00 a kilogram is 11.52, once", () => {
  const items = [{ id: "ap", name: "Apples", price: 1800, category: "food", scale: "2345" }, { id: "br", name: "Bread", price: 1000, category: "food", barcode: "6001234500055" }], S = new LiveSelf(new LiveTill(tcShop({ items: items as never, people: [], offers: [], currency: "EUR" }), "K1", () => 1_000), () => 1_000, () => 9_999); S.begin();
  assert.deepEqual(S.loose(), ["ap"]); assert.deepEqual(S.take("ap"), { ok: false, why: "tl_why_amount" }); S.plate = 640; assert.deepEqual(S.take("br"), { ok: false, why: "tl_why_code" }); assert.ok(S.take("ap").ok); assert.equal(S.till.total(S.sale!).total, 1_152); assert.equal(S.plate, null); assert.deepEqual(S.take("ap"), { ok: false, why: "tl_why_amount" }, "the same weight is never sold twice");
});
