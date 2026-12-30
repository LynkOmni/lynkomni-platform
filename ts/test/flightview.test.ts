/** The flight list's filters for both ways, the cities swapped, and a link to one flight (ts/src/flightview.ts) on the sample suppliers. */
import test from "node:test";
import assert from "node:assert/strict";
import { bkAt } from "../src/booklive.js";
import { fpOpen } from "../src/flightpage.js";
import type { FlightView } from "../src/flightview.js";

const now = bkAt("2027-01-01", 600, "Africa/Nairobi");
const page = (): FlightView => fpOpen({ look: () => ({ t: (k: string, v?: Record<string, string | number>) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), icon: () => "", lang: "en", locale: "en", money: (x: number) => `$${x / 100}`, num: (x: number) => String(x) }), wide: () => true, online: () => true, today: () => "2027-01-01", issue: () => undefined, countries: () => [], phone: () => "", email: () => "", again: () => null, answer: () => undefined, doors: { now: () => now, partner_pay: true, fee: () => 500 } } as never, () => "USD", () => 100);
const rows = (V: FlightView): number => (V.html().match(/data-act="fv:offer:/g) ?? []).length;
const found = (): FlightView => { const V = page(); for (const [f, v] of [["from", "LHR"], ["to", "NBO"], ["out", "2027-01-13"], ["back", "2027-01-22"], ["adults", "2"]] as const) V.input(f, v); V.act("turn"); assert.deepEqual([V.S.from, V.S.to], ["NBO", "LHR"]); V.act("find"); return V; };

test("several airlines, stops at most and the parts of the day of both ways, each with its count", () => {
  const V = found(); assert.equal(rows(V), 4); V.input("stops", "0"); assert.equal(rows(V), 2); V.input("stops", "1"); assert.equal(rows(V), 4);
  V.input("airs", "Sample Air"); assert.equal(rows(V), 1); V.input("airs", "Sample Crane"); assert.equal(rows(V), 2); V.input("airs", "Sample Air"); assert.equal(rows(V), 1);
  // Sample Crane leaves at 19:00 there and at 22:20 back
  V.input("leaves", "0evening"); assert.equal(rows(V), 1); V.input("leaves", "1morning"); assert.equal(rows(V), 0); assert.match(V.html(), /bc_f_none/); V.input("leaves", "1evening"); assert.equal(rows(V), 1); V.input("lands", "1morning"); assert.equal(rows(V), 1); V.act("clear"); assert.equal(rows(V), 4);
  assert.match(V.html(), /bc_f_each\{&#34;amount&#34;:&#34;\$1113.52&#34;\}/); assert.match(V.html(), /bc_f_by\{&#34;name&#34;:&#34;Sample Wings&#34;\}/);
});
test("a link opens the same flight with today's prices and holds nothing about a person", () => {
  const V = found(); V.act("offer:s3/NBOLHR/2027-01-13/2027-01-22"); V.act("tell"); const link = /class="fv-link"[^>]*>([^<]+)</.exec(V.html())![1]!.replace(/&#38;/g, "&"); assert.match(link, /^https:\/\/booking\.lynkomni\.com\/\?from=NBO&to=LHR&out=2027-01-13&back=2027-01-22&people=2-0-0&bags=0&cabin=economy&flight=sample-crane-71_sample-crane-72$/);
  const W = page(); assert.equal(W.opened(new URL(link).searchParams), true); assert.deepEqual([W.S.at, W.S.offer, W.S.adults], ["offer", "s3/NBOLHR/2027-01-13/2027-01-22", 2]);
  const gone = page(); assert.equal(gone.opened(new URLSearchParams("from=NBO&to=LHR&out=2027-01-13&flight=none-1&people=900-x-90&bags=-4&cabin=<b>")), true); assert.deepEqual([gone.S.at, gone.S.babies <= gone.S.adults, gone.S.bags, gone.S.cabin], ["list", true, 0, "economy"]);
  for (const q of ["from=NBO&to=NBO&out=2027-01-13", "from=NBO&to=XXX&out=2027-01-13", "from=NBO&to=LHR&out=2026-01-13", "from=NBO&to=LHR&out=2027-13-45"]) assert.equal(page().opened(new URLSearchParams(q)), false, q);
});
