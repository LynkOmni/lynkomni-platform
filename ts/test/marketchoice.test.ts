import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chCard, chChartProblem, chExchange, chFit, chInOrder, chMeasured, chProblem, chRows } from "../src/marketchoice.js";
import { mkCounts, mkFind } from "../src/market.js";
import type { MkListing } from "../src/market.js";
import { cwhChooseHtml, cwhGuideHtml, cwhSwapHtml, cwhSwaps } from "../src/marketchoiceview.js";
import { ChoiceDesk } from "../src/marketchoicedesk.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).item_choices, G = V.group;
const by = (id: string) => G.find((x: { id: string }) => x.id === id);

test("choices, charts, fit and exchange agree with the cloud", () => {
  for (const c of V.rows) assert.deepEqual(chRows(G, by(c.here)), c.out, c.here);
  for (const c of V.card) assert.deepEqual(chCard(G.filter((x: { id: string }) => c.ids.includes(x.id))), c.out);
  for (const c of V.order) assert.deepEqual(chInOrder(c.in), c.out);
  for (const c of V.problems) assert.deepEqual(chProblem(c.kinds, c.picks), c.out);
  for (const c of V.charts) assert.deepEqual(chChartProblem(c.chart, ["M", "L"]), c.out);
  for (const c of V.measured) assert.equal(chMeasured(c.mm, c.unit), c.out);
  for (const c of V.fit) assert.equal(chFit(c.counts), c.out);
  for (const c of V.exchange) assert.equal(chExchange(by("a"), c.paid, by(c.to), c.qty_milli, c.free), c.out, c.to);
});
test("the finding shows an item with choices once, as its best match", () => {
  assert.deepEqual(mkFind(G, "", { currency: "KES" }, "price_low").ids, ["d"]); assert.deepEqual(mkFind(G, "", { currency: "KES" }, "price_high").ids, ["e"]); assert.equal(mkCounts(G)["fashion"], 1);
});
test("an exchange offers only what costs no more and is in stock, the closest price first, and says what comes back", () => {
  const o = { t: (k: string, v?: Record<string, string | number>) => (v ? `${k}(${Object.values(v).join(",")})` : k), esc: (s: string) => s, icon: () => "", num: (n: number) => String(n), money: (n: number) => `${n}`, lang: "en", btn: { primary: "p", secondary: "s" } };
  const x = (id: string, price: number, more: object = {}): MkListing => ({ id, shop: "s", name: id, title: "Shirt", group: "g", pick: { size: id }, category: "fashion", price, currency: "KES", live: true, in_stock: true, listed: 1, ...more }) as MkListing;
  const all = [x("S", 900), x("M", 1000), x("L", 1100), x("XL", 1000, { in_stock: false })], swaps = cwhSwaps("M", 1000, 2, all);
  assert.deepEqual(swaps.map((y) => y.id), ["S"]); assert.match(cwhSwapHtml(all[1], 1000, 2, swaps, "S", o), /mko_less\(200\)/); assert.equal(cwhSwapHtml(x("one", 5, { group: undefined }), 5, 1, [], "", o), "");
  const h = cwhChooseHtml(all[1]!, all, o); assert.match(h, /data-state="out"[^>]*data-act="mk:item:XL"/); assert.match(h, /aria-pressed="true" data-act="mk:item:M"/);
  assert.match(cwhGuideHtml({ measures: ["chest"], rows: { M: [1020], S: [960] } }, "in", "M", o), /<tr class="on"><th scope="row"><bdi data-names="off">M<\/bdi><\/th><td>40.2<\/td>/);
});
test("the shop's table: each problem on its own row, whole minor units, and a guide only for its own sizes", () => {
  const d = new ChoiceDesk([], "KES"), o = { t: (k: string) => k, esc: (s: string) => s, num: (n: number) => String(n), lang: "en", money: (n: number) => `${n}`, parse: (s: string) => (/^\d+$/.test(s) ? Number(s) * 100 : null), decimals: 2, online: true };
  const type = (r: number, k: string, v: string): void => d.input(`mko:${r}:${k}`, v);
  d.act("open:new", o); d.input("title", "Shirt"); type(0, "size", "M"); type(0, "price", "10"); type(0, "stock", "3"); type(1, "size", "m"); type(1, "price", "10");
  assert.equal(d.act("save", o), null); assert.match(d.html(o), /mkd_o_e_twice/); type(1, "size", "L"); type(1, "price", "ten"); assert.equal(d.act("save", o), null); assert.match(d.html(o), /mkd_o_e_price/); type(1, "price", "12"); type(1, "code", "4006381333932"); assert.equal(d.act("save", o), null); assert.match(d.html(o), /mkd_o_e_code/); type(1, "code", "");
  d.act("measure:chest", o); d.input("mkg:0:size", "XL"); d.input("mkg:0:chest", "102"); assert.equal(d.act("save", o), null); d.input("mkg:0:size", "M"); d.act("unit:in", o); assert.match(d.html(o), /40\.2/); d.act("unit:cm", o); d.input("mkg:0:chest", "102.5");
  assert.equal(d.act("save", { ...o, online: false }), null);
  assert.deepEqual(d.act("save", o), { what: "choices", item: { id: "new", title: "Shirt", kinds: ["size"], chart: { measures: ["chest"], rows: { M: [1025] } }, rows: [{ id: "", pick: { size: "M" }, price: 1000, stock: 3, code: "" }, { id: "", pick: { size: "L" }, price: 1200, stock: null, code: "" }] } });
});
