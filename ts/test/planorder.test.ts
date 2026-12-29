/** An event order as pasted (ts/src/planorder.ts): people, tables and things are read; times, dates, telephone numbers and money are not taken for people. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { poHas, poRead } from "../src/planorder.js";
import type { PoWords } from "../src/planorder.js";
const W: PoWords = { kinds: [["wedding", "Wedding"], ["conference", "Conference"], ["birthday", "Birthday"]], guests: ["Guests", "People"], tables: "Tables", wheel: "Wheelchair", things: [["stage", "Stage"], ["dance", "Dance floor"], ["bar", "Bar"], ["ob:piano", "Piano"], ["ob:fan", "Fan"], ["ob:tent", "Tent"]] };
test("a whole order", () => {
  const r = poRead("EVENT ORDER No. 88123\nWedding of A and B, Barcelona Hall\nDate: 14/08/2027, 16:30 to 23:00\nPhone +250 788 123 456\nGuests: 180\nTables: 18 round tables of 10\n3 wheelchair places\nDance floor in the middle, grand piano, open bar until 11 pm\nDeposit $2,500.00, balance 9 400 EUR", W)!;
  assert.deepEqual(r, { kind: "wedding", n: 180, per: 10, wheel: 3, things: ["dance", "bar", "ob:piano"] });
});
test("a sentence, as before", () => {
  assert.deepEqual(poRead("Wedding for 200, tables of 8", W), { kind: "wedding", n: 200, per: 8, wheel: 0, things: [] }); assert.deepEqual(poRead("birthday 40", W), { kind: "birthday", n: 40, per: 0, wheel: 0, things: [] }); assert.equal(poRead("Conference for 1,200 people", W)!.n, 1200); const t = poRead("Wedding: 12 tables of 10", W)!; assert.deepEqual([t.n, t.per], [120, 10]); const c = poRead("Wedding, 20 tables, 160 guests", W)!; assert.deepEqual([c.n, c.per], [160, 8]);
});
test("no kind or no number is no draft", () => { assert.equal(poRead("200 people", W), null); assert.equal(poRead("Wedding on 14/08/2027 at 16:30", W), null); assert.equal(poRead("", W), null); });
test("a short word counts only when it stands alone, a long one with its endings", () => { assert.ok(!poHas("barcelona", "bar")); assert.ok(!poHas("an infant", "fan")); assert.ok(poHas("two bars", "bar")); assert.ok(poHas("mit 80 gästen", "gäste") && poHas("tanzflächen", "tanzfläche")); assert.ok(poHas("ダンスフロアと舞台", "舞台")); });
