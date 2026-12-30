/** Bids, how often, and letting a platform learn, on the page (ADS piece 4). Worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AdBidPage, adBidNone } from "../src/adbidview.js";
import type { AdBidRun } from "../src/adbidview.js";

let now = 1_000_000;
const page = new AdBidPage({ cents: (v) => (/^\d+(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : -1), platforms: () => ["lynkomni", "meta", "tiktok"], goal: () => "sales", lands: () => ["CM"], name: (k) => k, now: () => now, of: (k) => k.split(".")[0]! });
const L = { t: (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s: string) => s, locale: "en", money: (n: number) => `$${(n / 100).toFixed(2)}`, btn: { primary: "p", secondary: "s" } } as any;
const run = (more: Partial<AdBidRun> = {}): AdBidRun => ({ id: "a", goal: "sales", ask: { bid: null, often: null }, total: 10_000, live: ["meta", "tiktok"], results: { meta: 12, tiktok: 0 }, at: { meta: [now - 3 * 86_400, 0], tiktok: [now - 3600, 0] }, wait: null, who: () => ({ countries: ["CM"] }), ...more });

test("what is typed becomes the bid: money in cents, money back in per cent", () => {
  assert.deepEqual(page.ask({ ...adBidNone(), how: "each", n: "1.50" }), { bid: { how: "each", n: 150 } }); assert.deepEqual(page.ask({ ...adBidNone(), how: "back", n: "4" }), { bid: { how: "back", n: 400 } });
  assert.deepEqual(page.ask({ ...adBidNone(), days: "7", times: "٢" }), { often: { times: 2, days: 7 } }); assert.deepEqual(page.ask(adBidNone()), {});
  assert.deepEqual(AdBidPage.typed({ bid: { how: "top", n: 99 }, often: { times: 2, days: 1 } }), { how: "top", n: "0.99", days: "1", times: "2" });
  assert.deepEqual(page.wrong(L.t, L.money, { ...adBidNone(), how: "each", n: "101" }, 10_000).map((x) => x.field), ["adoBidN"]); assert.deepEqual(page.wrong(L.t, L.money, { ...adBidNone(), days: "7", times: "21" }, 10_000).map((x) => x.field), ["adoBidTimes"]);
});
test("the platforms that cannot keep to it are named", () => {
  const s = { ...adBidNone(), how: "top", n: "1" }; assert.equal(page.note(L, s), '<p class="sv-note">adp_ch_no{"name":"LynkOmni and tiktok"}</p>'); assert.equal(page.note(L, adBidNone()), "");
});
test("learning: 50 at Meta in seven days, 12 there, so 38 to go; a change waits until a day after the last start", () => {
  const r = run(); assert.equal(page.learning(L, r, "meta"), 'adp_bd_learning{"n":"38"}'); assert.equal(page.learning(L, { ...r, results: { meta: 50 } }, "meta"), "");
  assert.equal(page.when(r), now); const young = run({ at: { meta: [now - 3600, 0], tiktok: [now, 0] } }); assert.equal(page.when(young), now + 23 * 3600);
  assert.equal(page.waits(young, { bid: { how: "each", n: 200 } }), 0); assert.equal(page.waits({ ...young, ask: { bid: { how: "each", n: 100 } } }, { bid: { how: "each", n: 200 } }), now + 23 * 3600);
  assert.deepEqual(page.stops(r, { bid: { how: "top", n: 90 } }), ["tiktok"]);
});
