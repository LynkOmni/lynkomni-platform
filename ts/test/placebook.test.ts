/** Where a business's places are, for the maps inside LynkCRM and LynkTrace (ts/src/placebook.ts, ts/src/mapworld.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PlaceBook } from "../src/placebook.js";
import { mwTown } from "../src/mapworld.js";
import { TraceView } from "../src/traceview.js";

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
  v.act("of:tc:sample"); const page = v.draw("tc_shipments"); assert.ok(page.includes('id="tcMap"')); assert.ok(page.includes("tcm_rule")); assert.ok(!page.includes('id="tcPn"'), "every sample place is known");
  v.input("of:tc:f:pp", "north"); assert.ok(v.act("of:tc:placed")); assert.equal(v.note!.ok, false);
});
