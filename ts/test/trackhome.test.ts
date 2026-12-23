/** The Track home (blueprint 72.3): the port agrees with core/track_home.py, and what the list says on screen is right. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Tracking } from "../src/tracking.js";
import { REGISTER } from "../src/tracking.generated.js";
import { homeItem, homeNeed, trackHome, trackHomeHtml, type HomeItem, type HomeLook } from "../src/trackhome.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/track-home.v1.json`, "utf8")) as { cases: { items: HomeItem[]; now: number; kind: string | null; out: unknown }[] };
test("every case of the reference gives the same list", () => {
  for (const c of V.cases) assert.deepEqual(trackHome(c.items, c.now, c.kind), c.out);
});

const NOW = 1797900000;
const engine = (): Tracking => {
  const k = new Tracking(REGISTER), ev = (type: string, payload: Record<string, unknown>, ago: number): void => { k.apply({ type, payload, at: NOW - ago }, "shop"); };
  ev("OrderSentToKitchen", { order_id: "collect", lines: [{ line_no: 0 }] }, 900); ev("KitchenItemReady", { order_id: "collect", line_no: 0 }, 300);
  ev("OrderSentToKitchen", { order_id: "rider", lines: [{ line_no: 0 }] }, 900); ev("KitchenItemReady", { order_id: "rider", line_no: 0 }, 300);
  ev("DeliveryRequested", { delivery_id: "d", order_id: "rider" }, 200);
  return k;
};
test("an order ready to collect waits for the person; one a rider brings does not", () => {
  const k = engine();
  assert.deepEqual(homeNeed(homeItem(k, "order", "collect", "a", NOW)!), { act: "collect", page: "/collect" });
  assert.equal(homeNeed(homeItem(k, "order", "rider", "b", NOW)!), null);
});
test("a delivery inside its order is never listed twice", () => {
  const k = engine(), items = [homeItem(k, "order", "rider", "b", NOW)!, homeItem(k, "delivery", "d", "c", NOW)!];
  assert.deepEqual(trackHome(items, NOW).groups.in_progress.map((r) => r.ref), ["b"]);
});
test("an order's arrival is its delivery's, and late is said in words", () => {
  const k = engine();
  k.apply({ type: "DeliveryAccepted", payload: { delivery_id: "d", eta: new Date((NOW - 60) * 1000).toISOString() }, at: NOW - 100 }, "shop");
  const i = homeItem(k, "order", "rider", "b", NOW)!;
  assert.equal(i.eta, NOW - 60); assert.equal(i.late, true);
  assert.equal(trackHome([i], NOW).groups.in_progress[0]!.late, true);
});
test("no record key shows, a button never leads nowhere, and an empty list says so", () => {
  const k = engine(), rec: Record<string, string> = { a: "collect", b: "rider" };
  const look = (can: boolean): HomeLook => ({ t: (x) => x, esc: (x) => x, icon: () => "", time: () => "", chip: () => "", title: (r) => `Order ${r}`, view: (r) => k.view("order", rec[r]!, "customer", NOW), btn: { primary: "p", secondary: "s" }, can: () => can, offline: false });
  const list = trackHome(["a", "b"].map((r) => homeItem(k, "order", rec[r]!, r, NOW)!), NOW);
  const html = trackHomeHtml(list, look(true), "a");
  assert.ok(html.includes("track:need:a") && html.indexOf("needs_you") < html.indexOf("in_progress"));
  assert.ok(!/rider|DLV|d-record/.test(html.replace(/trk_\w+/g, "")), "the record's own key never shows");
  assert.ok(!trackHomeHtml(list, look(false)).includes("track:need:"));
  assert.ok(trackHomeHtml(trackHome([], NOW), look(true)).includes("trk_none"));
});
