/** Where a business's places are, for the maps inside LynkCRM and LynkTrace (ts/src/placebook.ts, ts/src/mapworld.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PlaceBook } from "../src/placebook.js";
import { mwTown } from "../src/mapworld.js";
import { TraceView } from "../src/traceview.js";
import { StockView } from "../src/stockview.js";
import { FbView } from "../src/feedview.js";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";

test("a place is where someone put it; only a larger town is found by its name alone", () => {
  const b = new PlaceBook((n) => (n === "Known Customer" ? [1, 2] : null), mwTown);
  assert.equal(b.get("Main shop"), null); assert.deepEqual(b.missing(["Main shop", " main  SHOP ", "Nairobi", ""]), ["Main shop"]);
  assert.equal(b.set("Main shop", null, "ana").why, "fcm_why_place"); assert.equal(b.set("  ", [0, 0], "ana").why, "tc_why_places");
  assert.ok(b.set("Main shop", [-1_286_400, 36_817_200], "ana").ok); assert.deepEqual(b.get("MAIN  shop"), { at: [-1_286_400, 36_817_200], by: "person" });
  assert.deepEqual(b.get("Known Customer"), { at: [1, 2], by: "records" }); assert.equal(b.get("nairobi")!.by, "town"); assert.equal(b.get("Nairobi West"), null, "never a near miss");
  assert.ok(b.set("Nairobi", [5, 5], "ana").ok); assert.deepEqual(b.get("Nairobi")!.at, [5, 5], "a person's own place comes first");
  assert.ok(b.clear("Main shop", "ana")); assert.equal(b.get("Main shop"), null); assert.ok(!JSON.stringify(b.log).includes("36817200"), "the trail never holds a place");
});

test("LynkTrace asks for the places it does not know and never says where a driver is", () => {
  const v = new TraceView({ t: (k, x) => (x ? `${k}${JSON.stringify(x)}` : k), icon: () => "", today: "2027-01-05", currency: () => "USD" });
  v.act("of:tc:sample"); const page = v.draw("tc_shipments"); assert.ok(page.includes('id="tcMap"')); assert.ok(page.includes("tcm_rule")); assert.ok(!page.includes('id="tcMapN"'), "every sample place is known");
  v.input("of:tc:mtyped", "north"); assert.ok(v.act("of:tc:mplaced")); assert.equal(v.note!.ok, false);
});

test("one place book for the office: a place put in once is known to every service", () => {
  const places = new PlaceBook(undefined, mwTown), t = (k: string, x?: Record<string, string | number>): string => (x ? `${k}${JSON.stringify(x)}` : k), stock = new LiveStock(), books = new LiveBooks([]);
  const w = new StockView({ places, t, money: (n) => String(n), icon: () => "", today: "2027-01-05", books: () => books, stock: () => stock });
  w.input("of:wh:f:whcode", "SEA"); w.input("of:wh:f:whname", "Main shop"); w.act("of:wh:addwh"); let page = w.draw("st_warehouses"); assert.ok(page.includes('id="whMapN"')); assert.ok(!page.includes('id="whMap"'), "no map before a place is known");
  w.input("of:wh:mtyped", "-1.2864, 36.8172"); w.act("of:wh:mplaced"); assert.equal(w.note!.ok, true); page = w.draw("st_warehouses"); assert.ok(page.includes('id="whMap"')); assert.ok(!page.includes('id="whMapN"'));
  assert.deepEqual(places.get("main SHOP")!.at, [-1_286_400, 36_817_200], "LynkTrace finds the same shop");
  w.act("of:wh:mspot:m0"); assert.ok(w.draw("st_warehouses").includes("whm_holds"));
});

test("results on the map: only the viewer's part, a small group is a dash, and looking at the map is not another look", () => {
  const v = new FbView({ t: (k, x) => (x ? `${k}${JSON.stringify(x)}` : k), icon: () => "", today: "2027-01-05" }); v.act("of:fb:sample"); v.input("of:fb:f:runit", "c1"); v.draw("fb_results");
  const n = v.X.log.length, shown = (v as unknown as { shown: { marks: { key: string; text: string; name: string }[]; card: (k: string) => string } }).shown;
  assert.deepEqual(shown.marks.map((m) => m.key), ["b1", "b2"]); assert.equal(shown.marks[1]!.text, "–", "three answers are too few"); assert.ok(shown.marks[1]!.name.includes("fb_hidden_")); shown.card("b2"); assert.equal(v.X.log.length, n);
});
