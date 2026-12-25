/** LynkExchange's rate board and the partner's page: every figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveRates } from "../src/xcratelive.js";
import { xbBoardView, xbPages, xbPrice, xbRows } from "../src/xcboard.js";
import type { XbLook } from "../src/xcboard.js";
import { xpHtml } from "../src/xcpartner.js";

const T = 1_800_000_000, dec = (c: string): number => (c === "RWF" || c === "JPY" ? 0 : 2);
const L: XbLook = { t: (k, v) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s) => s.replace(/</g, "&lt;"), icon: () => "", num: (n) => n, money: (n, c) => `${n} ${c}`, clock: (s) => String(s), name: () => "", decimals: dec };
const board = (at = T - 60, until = T + 86_400): LiveRates => { const R = new LiveRates(() => T), o = (n: number, d: number, fee = 0) => ({ rate: [n, d] as const, fee, least: 1, most: 1e9, t: at });
  R.sellers.push({ id: "s", name: "Old <Market>", country: "RW", home: "RWF", licence: "L-1", regulator: "", until, counter: true, sells: { "USD-RWF": o(1431, 100), "RWF-USD": o(100, 1467, 500), "JPY-RWF": o(913, 100), "UGX-RWF": o(388, 100_000) } }); return R; };

test("the board gives nobody less than the wall says: what the shop pays is cut down, what it takes goes up", () => {
  assert.equal(xbPrice([1, 3], 0, 0, 1, false), "0.3333"); assert.equal(xbPrice([1, 3], 0, 0, 1, true), "0.3334");       // 1/3
  assert.equal(xbPrice([200, 3], 0, 0, 1, false), "66.66"); assert.equal(xbPrice([200, 3], 0, 0, 1, true), "66.67");     // 66.666...
  assert.equal(xbPrice([5, 1], 0, 0, 1, true), "5.0000");                                                                   // exact stays exact
});
test("each currency has one line, in units that show real figures, from the seller's own prices", () => {
  // USD: 1431 francs for 100 cents = 1,431 a dollar; selling takes 1467 for 100 cents = 1,467. JPY has no decimals: 9.13 a yen.
  // UGX (2 decimals here): 388/100,000 francs for a hundredth = 0.388 a shilling, so the line is for 100: 38.80
  assert.deepEqual(xbRows(board(), "s", "RWF", dec), [{ cur: "JPY", per: 1, buy: "9.1300", sell: "" }, { cur: "UGX", per: 100, buy: "38.80", sell: "" }, { cur: "USD", per: 1, buy: "1431.00", sell: "1467.00" }]);
});
test("a rate older than an hour or an ended licence is never shown", () => {
  for (const R of [board(T - 3_601), board(T - 60, T)]) { assert.deepEqual(xbRows(R, "s", "RWF", dec), []); assert.ok(xbBoardView(R, "s", "RWF", L, 0, 6).includes("xb_ask")); }
});
test("the wall turns its pages, shows the fee and whose rates they are, and never runs a name as code", () => {
  assert.equal(xbPages(9, 6), 2); assert.equal(xbPages(0, 6), 1); const h = xbBoardView(board(), "s", "RWF", L, 3, 2);   // page 3 of 2 pages is the second one
  assert.ok(h.includes("USD") && !h.includes("UGX")); assert.ok(h.includes("2/2") && h.includes("500 RWF") && h.includes("xb_own(Old &lt;Market>)") && !h.includes("<Market>"));
});
test("the partner's page shows the licence, who supervises it, the limits and what to do, and leaves out what is not known", () => {
  const look = { t: L.t, esc: L.esc, date: (s: number) => `day ${s}`, money: L.money }, p = { name: "Baobab", licence: "L-204", regulator: "", until: T, protects: "" };
  const h = xpHtml(p, { least: 100, most: 5_000, cur: "USD" }, look); for (const w of ["L-204", `day ${T}`, "100 USD – 5000 USD", "xc_kept", "xp_wrong_how(Baobab)", "xp_checked"]) assert.ok(h.includes(w), w); assert.ok(!h.includes("xp_watch"));
  assert.ok(xpHtml({ ...p, regulator: "Sample Bank" }, null, look).includes("xp_watch") && !xpHtml(p, null, look).includes("xp_one"));
});
test("a seller's own prices: all or none, a far price is asked about once, and nothing without a licence", () => {
  const R = board(); R.put({ pair: "USD-RWF", rate: [1450, 100], t: T, source: "Bank" }); const set = (rows: Parameters<LiveRates["setPrices"]>[2], sure = false) => R.setPrices("s", "RWF", rows, 0, "ama", dec, sure), P = (cur: string, per: number, buy: number | null, sell: number | null) => ({ cur, per, buy, sell });
  // 1 dollar for 1,430.5 francs is 14,305,000 ten-thousandths; the market says 1,450 and 15% away is 1,232.50 to 1,667.50
  assert.equal(set([P("USD", 1, 14_305_000, 14_690_000)]).ok, true); assert.deepEqual(xbRows(R, "s", "RWF", dec), [{ cur: "USD", per: 1, buy: "1430.50", sell: "1469.00" }]);
  const w = set([P("USD", 1, 14_305_000, 14_000_000), P("USD", 1, 1, 2), P("RWF", 1, 1, 2), P("JPY", 1, null, null), P("EUR", 5, 1, 2)]); assert.deepEqual(w.wrong.map((x) => x.why), ["below", "twice", "currency", "price", "price"]); assert.equal(xbRows(R, "s", "RWF", dec)[0]!.sell, "1469.00");   // the old prices stay
  assert.deepEqual(set([P("USD", 1, 12_324_000, null)]).wrong, [{ line: 0, why: "far" }]); assert.ok(set([P("USD", 1, 12_326_000, null)]).ok); assert.ok(set([P("USD", 1, 12_324_000, null)], true).ok);
  assert.deepEqual(R.priced.map((x) => [x.by, x.what]), [["ama", "changed"], ["ama", "changed"], ["ama", "changed"]]); assert.equal(R.setPrices("x", "RWF", [], 0, "ama", dec).why, "no_seller");
  R.sellers[0]!.until = T; assert.equal(set([P("USD", 1, 14_305_000, null)]).why, "licence"); assert.equal(R.stillRight("s", "ama").why, "licence"); assert.equal(R.shownUntil("s"), null);
});
test("prices leave the wall after an hour, and a person's own yes brings them back for one more", () => {
  let now = T; const R = new LiveRates(() => now); R.sellers.push({ ...board().sellers[0]!, sells: {}, until: T + 7_000 }); assert.equal(R.stillRight("s", "ama").why, "empty"); R.setPrices("s", "RWF", [{ cur: "USD", per: 1, buy: 14_305_000, sell: null }], 0, "ama", dec);
  assert.equal(R.shownUntil("s"), T + 3_600); now = T + 3_601; assert.equal(R.shownUntil("s"), null); assert.ok(R.stillRight("s", "kofi").ok); assert.equal(R.shownUntil("s"), T + 7_000);   // never longer than the licence
});
