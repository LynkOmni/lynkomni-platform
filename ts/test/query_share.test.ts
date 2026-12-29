/** Who gets a word's visits, a rival's best pages, pages about a topic, any name in AI answers, and a city for old figures. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { qyFindTable, qyReadTable } from "../src/queryfile.js";
import { qsWorld } from "../src/querysample.js";
import { qyBestPages, qyWordShares } from "../src/querysift.js";
import { QueryView } from "../src/queryview.js";

const W = JSON.parse(readFileSync(new URL("../../../web/query/strings.en.json", import.meta.url), "utf8")) as Record<string, string>;
const make = (): { v: QueryView; w: ReturnType<typeof qsWorld> } => { const w = qsWorld(1_798_200_000); return { w, v: new QueryView({ t: (k, g) => Object.entries(g ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), W[k] ?? k), num: (n) => n.toLocaleString("en"), money: (n) => `$${n / 100}`, day: (d) => d, month: (m) => `M${m}`, land: (x) => x, tongue: (x) => x }, w) }; };
test("shares of a word's visits by the own words' clicks on such places, and nothing where too few stand", () => {
  // places 1 to 3: own words clicked 10 % and 20 %; places 4 to 10: 2 % and 4 %; 1,000 searches. 100-200, 20-40: of 360 together 300 and 60
  const own = [{ place_x10: 10, click_bp: 2000 }, { place_x10: 30, click_bp: 1000 }, { place_x10: 40, click_bp: 200 }, { place_x10: 100, click_bp: 400 }, { place_x10: 150, click_bp: 900 }], S = { low: 1000, high: 1000 };
  assert.deepEqual(qyWordShares([{ who: "b", place: 5 }, { who: "a", place: 1 }], S, own, [3, 10, 20, 50]), [{ who: "a", place: 1, low: 100, high: 200, share_bp: 8333 }, { who: "b", place: 5, low: 20, high: 40, share_bp: 1667 }]);
  const few = qyWordShares([{ who: "a", place: 1 }, { who: "c", place: 12 }], S, own, [3, 10, 20, 50]); assert.deepEqual([few[1]!.low, few[0]!.share_bp], [null, null], "one unknown, so no share at all"); assert.equal(qyWordShares([{ who: "a", place: 1 }], null, own, [3, 10])[0]!.low, null);
  // places 1 and 2 share one group of own words, so their figures are the same: no percentage is made up; with own words on each place they part
  assert.deepEqual(qyWordShares([{ who: "a", place: 1 }, { who: "b", place: 2 }], S, own, [3, 10]).map((x) => x.share_bp), [null, null]);
  assert.deepEqual(qyWordShares([{ who: "a", place: 1 }, { who: "b", place: 2 }], S, [3000, 3000].map((click_bp) => ({ place_x10: 10, click_bp })).concat([1000, 1000].map((click_bp) => ({ place_x10: 20, click_bp }))), [3, 10]).map((x) => x.share_bp), [7500, 2500]);
});
test("a rival's list gives its words, places and best pages, only of its own website", () => {
  const r = qyReadTable(qyFindTable("Keyword,Position,Search Volume,URL\nrye bread,1,900,https://good-oven.example/rye\nrye loaf,3,100,https://good-oven.example/rye\nspam,2,5000,https://elsewhere.example/x")!); assert.deepEqual(r.found.get("rye bread"), { place: 1, page: "https://good-oven.example/rye" });
  assert.deepEqual(qyBestPages([["rye bread", 900, 1, "/rye"], ["rye loaf", 100, 3, "/rye"], ["cake", 950, 2, "/cake"], ["x", 9999]]), [{ page: "/rye", words: 2, searches: 1000, best: "rye bread" }, { page: "/cake", words: 1, searches: 950, best: "cake" }]);
  const { v, w } = make(); v.act("go:setup"); v.f["rows"] = "Keyword,Position,Search Volume,URL\nrye bread,1,900,https://good-oven.example/rye\nspam,2,5000,https://elsewhere.example/x"; v.act("rows"); v.f["wordsof"] = "good-oven.example"; v.act("bring");
  assert.deepEqual(w.live.rivalWords(w.site).get("good-oven.example"), [["rye bread", 900, 1, "/rye"], ["spam", 5000, 2]]); v.act("go:links"); v.act("onerival:good-oven.example"); assert.ok(v.draw().includes(W["qy_bp"]!));
});
test("pages about a topic, names in AI answers and a city stand on the screen and in the file", () => {
  const { v, w } = make(); v.act("go:words"); v.f["atword"] = "rye"; v.act("sum"); assert.ok(v.draw().includes("food-map.example/rye")); assert.ok(v.doc("en", "ltr")!.sections.some((s) => s.heading === `${W["qy_at"]}: rye`));
  v.act("go:answers"); assert.ok(v.draw().includes("In 21 of 48 answers") && v.draw().includes("In 22 of 48 answers")); v.act("go:ranks"); assert.ok(v.draw().includes(W["qy_vw_sub"]!)); assert.ok(!/NaN|undefined/.test(v.draw()));
  v.act("go:setup"); Object.assign(v.f, { hstool: "Bing", hskind: "place", hsland: "RW", hscity: "Kigali", hsrows: "Keyword,Position\nrye bread,3" }); v.act("history"); assert.equal(w.live.history(w.site).find((h) => h.tool === "Bing")!.rows[0]!.country, "RW:Kigali"); v.act("go:ranks"); assert.ok(v.draw().includes("Kigali, RW: 3"));
});
test("a rival's ads from the public record, and the name it is looked for by", () => {
  const { v, w } = make(), y = w.rivals.find((x) => x.rival === "good-oven.example")!; v.act("go:links"); v.act("onerival:good-oven.example"); let h = v.draw(); assert.ok(h.includes("Good Oven Ltd")); assert.match(h, /Shown 12,?000 to 20,?000 times/); assert.ok(h.includes("good-oven/3"));
  v.f["raname"] = "a@b.example"; v.act("advertiser"); assert.equal(v.note?.ok, false); v.f["raname"] = " Good  Oven  Rwanda "; v.act("advertiser"); assert.equal(y.ads!.name, "Good Oven Rwanda"); assert.deepEqual(w.live.changes.at(-1)!.data, { site: w.site, rival: "good-oven.example", name: "Good Oven Rwanda" }); h = v.draw(); assert.ok(h.includes(W["qy_ra_wait"]!));
  v.act("advertiser"); assert.equal(y.ads, null); v.act("advertiser"); assert.equal(v.note?.text, W["qy_why_fields"]); v.act("who:Keza"); v.act("go:links");
});
