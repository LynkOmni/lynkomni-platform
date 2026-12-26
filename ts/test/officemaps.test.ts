import assert from "node:assert/strict";
import test from "node:test";
import { LiveAskMap } from "../src/askmap.js";
import { LiveInvoices } from "../src/invlive.js";
import type { LocPlace } from "../src/location.js";
import { mtHeat, mtShown } from "../src/maptools.js";
import { mrOrder, mrRound, mrWay } from "../src/maproad.js";
import { mwLand, mwTown } from "../src/mapworld.js";
import { slReport } from "../src/salesareas.js";
import type { SlSale } from "../src/salesareas.js";

const T: Record<string, LocPlace> = { A: [0, 0], B: [0, 1_000_000], C: [0, 2_000_000] }, town = (at: LocPlace): { name: string; at: LocPlace } | null => { const k = Object.keys(T).find((x) => T[x]!.join() === at.join()); return k ? { name: k, at } : null; };
const many = (place: string, n: number, net: number, from = 0): SlSale[] => Array.from({ length: n }, (_, i) => ({ customer: `${place}${i + from}`, place, net }));

test("sales by area add up exactly, and an area with fewer than five customers is only in Other areas", () => {
  const r = slReport([...many("A", 6, 100), ...many("B", 5, 50), ...many("C", 2, 30), { customer: "Lost", place: "nowhere", net: 7 }], (n) => T[n] ?? null, town, 5);
  // 6 x 100 + 5 x 50 + 2 x 30 + 7 = 917. C (2) and the lost one make 3, so B, the next smallest, joins them: 8 customers, 250 + 60 + 7 = 317.
  assert.equal(r.total, 917); assert.deepEqual(r.areas.map((a) => [a.name, a.customers, a.net]), [["A", 6, 600]]);
  assert.deepEqual([r.other!.customers, r.other!.net], [8, 317]); assert.equal(r.areas[0]!.net + r.other!.net, r.total); assert.deepEqual(r.unplaced, ["nowhere"]);
  assert.equal(r.areas[0]!.share! + r.other!.share!, 10_000);                       // 600 / 917 = 65.43 %, 317 / 917 = 34.57 %
});
test("one customer with many invoices is one customer, and too few customers show nothing", () => {
  const r = slReport(Array.from({ length: 9 }, () => ({ customer: "Same", place: "A", net: 10 })), (n) => T[n] ?? null, town, 5);
  assert.equal(r.customers, 1); assert.ok(r.few); assert.deepEqual([r.total, r.areas, r.other, r.heat], [0, [], null, []]);
});
test("a heat square is dark by what was sold, and still never shown for fewer than five", () => {
  const h = mtHeat([[0, 0], [0, 0], [100_000, 100_000]], 4_000, [5, 5, 4], [100, 100, 9_000]), s = mtShown(h); assert.equal(s.left_out, 1); assert.deepEqual(s.squares.map((x) => x.dark), [5]);
  const two = mtShown(mtHeat([[0, 0], [100_000, 100_000]], 4_000, [9, 5], [100, 500])).squares.map((x) => x.dark); assert.deepEqual(two, [1, 5]);     // 9 customers bought less than 5 others: 100 x 5 / 500 = 1
  assert.deepEqual(mtShown(mtHeat([[0, 0]], 4_000, [5], [0])).squares.map((x) => x.dark), [1]);
});
test("a round keeps its first stop and does not zigzag; where there is no road it says a straight line", () => {
  assert.deepEqual(mrOrder([[0, 0], [0, 3], [0, 1], [0, 2]].map((p) => [p[0]! * 1e6, p[1]! * 1e6])), [0, 2, 3, 1]);
  const sea = mrWay(mwLand(), [0, -30_000_000], [1_000_000, -30_000_000], 0); assert.equal(sea.road, false); assert.equal(sea.s, null); assert.ok(Math.abs(sea.m - 110_574) < 100);     // one degree north at the equator
  const at = [mwTown("Kigali")!, mwTown("Kampala")!], r = mrRound(mwLand(), at, 1_800_000_000); assert.ok(r.legs[0]!.road && r.s! > 0); assert.ok(r.m > 370_000 && r.m < 650_000, String(r.m));      // about 380 km straight, about 510 by road
  assert.equal(mrWay(mwLand(), at[0]!, at[0]!, 0).m, 0);
});
test("a street with a new name: a person says yes, the next invoice changes, the issued one never", () => {
  const L = new LiveInvoices([{ id: "u-owner", role: "owner" }], () => "2026-12-26"), add = (name: string, address: string): string => L.addCustomer({ name, currency: "USD", address }).id!, a = add("One", "12 Market Street, Nairobi"), b = add("Two", "3 Marketing Street"), c = add("Three", "4 market street"), line = [{ text: "x", qty: 1000, unit: 100, tax_bp: 0 }], bill = (id: string): string | undefined => { const d = L.draft({ customer: id, lines: line }, "u-owner").id!; L.issue(d, "u-owner"); return L.invoices.at(-1)!.address; };
  assert.equal(bill(a), "12 Market Street, Nairobi"); assert.deepEqual(L.streetRenamed(" Market  Street", "Freedom Street"), { ok: true, id: "2" });
  assert.deepEqual(L.newAddress.map((x) => x.customer), [a, c]); assert.equal(L.customer(a)!.address, "12 Market Street, Nairobi");
  assert.ok(L.takeAddress(a, true).ok); assert.ok(L.takeAddress(c, false).ok); assert.equal(L.takeAddress(c, true).ok, false);
  assert.equal(bill(a), "12 Freedom Street, Nairobi"); assert.equal(L.invoices[0]!.address, "12 Market Street, Nairobi"); assert.equal(L.customer(c)!.address, "4 market street"); assert.equal(L.customer(b)!.address, "3 Marketing Street");
  assert.equal(L.streetRenamed("Nowhere", "Else").why, "ipl_why_none"); assert.equal(L.streetRenamed("A", "a").why, "ipl_why_street"); assert.equal(L.setAddress(a, " ").why, "ipl_why_address");
  L.setAddress(b, "KG $1 Ave"); L.streetRenamed("KG $1 Ave", "KG $& Ave"); assert.equal(L.newAddress[0]!.now, "KG $& Ave");      // signs in a name are only signs
});
test("LynkAssist answers from places it knows, drafts, and only a person saves", () => {
  const kig = mwTown("Kigali")!, own = [{ name: "Main shop", at: kig }, { name: "Remera store", at: [kig[0] + 27_000, kig[1]] as LocPlace }, { name: "Far depot", at: [kig[0] + 900_000, kig[1]] as LocPlace }], X = new LiveAskMap(mwLand, () => own, mwTown);
  const a = X.ask("Which stores are within 10 km of Main shop?", "en", 1_800_000_000); assert.ok(a.kind === "area"); assert.equal(a.m, 10_000); assert.deepEqual(a.inside.map((x) => x.name), ["Remera store"]); assert.ok(Math.abs(a.inside[0]!.m - 2_985) < 10);      // 0.027 degrees north, 110.6 km each
  const fr = X.ask("Quels magasins à moins de 10 km de Main shop ?", "fr", 1_800_000_000); assert.ok(fr.kind === "area" && fr.inside.length === 1);
  const p = X.ask("Visit Main shop, Far depot and Remera store", "en", 1_800_000_000); assert.ok(p.kind === "plan"); assert.deepEqual(p.stops.map((x) => x.name), ["Main shop", "Remera store", "Far depot"]);
  assert.equal(X.saved.length, 0); assert.equal(X.save(p, " ", "u-owner", "2026-12-26").ok, false); assert.ok(X.save(p, "Monday", "u-owner", "2026-12-26").ok); assert.equal(X.save(a, "monday", "u-owner", "2026-12-26").ok, false); assert.deepEqual(X.saved[0]!.places.length, 3);
  assert.equal(X.ask("hello there", "en", 0).kind, "none"); assert.equal(X.ask("Main shop", "en", 0).kind, "one"); assert.equal(X.save(X.ask("hello", "en", 0), "x", "u-owner", "d").ok, false);
});
