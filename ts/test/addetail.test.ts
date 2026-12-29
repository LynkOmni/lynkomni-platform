/** What a platform says about an ad, and bidding for profit, on the page (ADS piece 7). Worked by hand; the shared cases come from core/ad_detail.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as D from "../src/addetail.js";
import { AdDetailPage } from "../src/addetailview.js";
import type { AdDetailRun } from "../src/addetailview.js";
import { AdBidPage } from "../src/adbidview.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-detail.v1.json`, "utf8")) as Record<string, any[]>;
test("the page and the cloud agree on every shared case", () => {
  for (const [a, out] of V["parts"]!) assert.deepEqual(D.adParts(a[0], a[1], a[2], a[3]), out); for (const [v, out] of V["video"]!) assert.deepEqual(D.adVideo(v), out); for (const [a, out] of V["judged"]!) assert.deepEqual(D.adJudged(a[0], a[1], a[2]), out);
  for (const [a, out] of V["days"]!) assert.equal(D.adDaysOk(a[0], a[1], a[2]), out); for (const [a, out] of V["counted"]!) assert.deepEqual(D.adCounted(a[0], a[1], a[2]), out); for (const [o, m] of V["margin"]!) assert.deepEqual(D.adMargin(o), m);
  for (const [a, out] of V["aim"]!) assert.equal(D.adAim(a[0], a[1], a[2], a[3]), out); for (const [a, out] of V["moves"]!) assert.equal(D.adMoves(a[0], a[1]), out);
});
const L = { t: (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s: string) => s, locale: "en", money: (c: number) => `$${(c / 100).toFixed(2)}`, btn: { primary: "p", secondary: "s" } } as any;
test("other days count from today, a wrong number is named, and older days keep theirs", () => {
  const logs: string[] = [], p = new AdDetailPage({ of: (k) => k.split(".")[0]!, name: (k) => k, may: () => true, online: () => true, today: () => 100, log: (x) => { logs.push(x); } });
  const r: AdDetailRun = { id: "c", keys: ["meta", "google", "lynkomni"], said: { meta: { gender: { women: [3_000, 20], men: [6_000, 3] } } }, spent: () => 10_000, results: () => 40, counts: {}, live: true };
  assert.match(p.html(L, r), /1–4/); assert.doesNotMatch(p.html(L, r), /lynkomni/); p.act(r, "o_dt_at", "google"); p.input("o_dt_click", "91"); p.act(r, "o_dt_save", ""); assert.match(p.html(L, r), /adp_dt_e/); p.input("o_dt_click", "7"); p.act(r, "o_dt_save", ""); assert.deepEqual(r.counts["google"], [[100, 30, 1], [100, 7, 1]]);
  p.act(r, "o_dt_alike", ""); assert.deepEqual(p.days(r, "meta"), [7, 1]); assert.equal(r.counts["meta"], undefined); assert.equal(logs.length, 1); assert.match(p.countedHtml(L, [r], 90, 100), /adp_dt_click: 30 · adp_dt_view: 1.*adp_dt_click: 7 · adp_dt_view: 1/);
});
test("half of $16.00 is $8.00; only sales and bookings can bid for profit", () => {
  let left: [number, number] | null = [32_000, 20]; const b = new AdBidPage({ cents: (v) => Math.round(Number(v) * 100), platforms: () => ["meta"], goal: () => "sales", lands: () => ["RW"], name: (k) => k, now: () => 0, of: (k) => k, left: () => left });
  const s = { how: "profit", n: "50", days: "", times: "3" }, h = b.html(L, s); assert.match(h, /adp_dp_left\{"n":"\$16.00"\}/); assert.match(h, /adp_dp_may\{"n":"\$8.00"\}/); assert.deepEqual(b.ask(s), { bid: { how: "profit", n: 50 } }); assert.deepEqual(AdBidPage.typed({ bid: { how: "profit", n: 50 } }), s);
  assert.equal(b.wrong(L.t, L.money, { ...s, n: "101" }, 9_999)[0]!.text, 'adp_bd_e_times{"a":1,"b":100}'); left = null; assert.match(b.html(L, s), /adp_dp_few\{"n":"10"\}/); left = [-5, 12]; assert.match(b.html(L, s), /adp_w_no_profit/);
});
