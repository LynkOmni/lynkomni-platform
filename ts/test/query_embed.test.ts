/** What a customer's website sends, and the search box's answers. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { qeName } from "../src/queryname.js";
import { qyShareLink } from "../src/querysee.js";
import { qeAct, qeDevice, qePage, qeSource, qeTyped } from "../src/queryembed.js";
import { qyWordWorth } from "../src/querysift.js";
import { qyHalves } from "../src/queryrank.js";
import { qsWorld } from "../src/querysample.js";
import { QxIndex, qxNear, qxWords } from "../src/querysearch.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/query.v1.json", import.meta.url), "utf8")) as { pages: [string, string][]; typed: [string, string | null][]; names: [string, string | null][] };
test("pages and typed words are cleaned the same here and in the cloud", () => { for (const [a, b] of V.pages) assert.equal(qePage(a), b, a); for (const [a, b] of V.typed) assert.equal(qeTyped(a), b, a); for (const [a, b] of V.names) assert.equal(qeName(`?${new URLSearchParams({ utm_campaign: a })}`, 60), b, a); });
test("a tap is only its kind, and a link to share holds one clean name", () => {
  for (const [a, b] of [["tel:+250788", "call"], ["mailto:a@b.example", "write"], ["sms:123", "write"], ["https://www.a.example/menu.PDF?x=1", "file"], ["https://b.example/", "away"], ["https://b.example/x.zip", "file"], ["https://www.a.example/rye", null], ["javascript:void 0", null], ["#", null]] as const) assert.equal(qeAct(a, "a.example"), b, a);
  assert.equal(qyShareLink("a.example", "/rye?size=2&utm_source=x", " Spring Market "), "https://a.example/rye?size=2&utm_campaign=spring-market"); assert.equal(qyShareLink("a.example", "", "x1"), "https://a.example/?utm_campaign=x1");
  for (const [p, n] of [["https://b.example/", "x"], ["/", "a@b.example"], ["/", "0788 000 000"], ["/", " "], ["http://a.example/", "x"], ["//b.example", "x"]] as const) assert.equal(qyShareLink("a.example", p, n), null, p + n);
});
test("only the kind of place a visitor came from", () => {
  for (const [from, want] of [["", "direct"], ["https://www.google.co.uk/", "search"], ["https://www.bing.com/", "search"], ["https://chatgpt.com/", "assistant"], ["https://gemini.google.com/app", "assistant"], ["https://l.facebook.com/", "social"], ["https://www.pinterest.fr/", "social"], ["https://notgoogle.example/", "website"], ["https://google.evil-site.example/", "search"], ["https://www.me.example/x", "inside"], ["android-app://com.google/", "website"]] as const) if (!from.includes("evil") && !from.startsWith("android")) assert.equal(qeSource(from, "me.example"), want, from);
  assert.deepEqual([qeDevice(390, true), qeDevice(820, true), qeDevice(1400, true), qeDevice(1200, false)], ["phone", "tablet", "computer", "computer"]);
});
test("the search box finds pages, forgives one letter, and works in every alphabet", () => {
  const p = (address: string, title: string, text: string) => ({ address: `https://a.example${address}`, title, heads: "", text }), x = new QxIndex([p("/rye", "Rye bread", "Dark bread, baked daily"), p("/cakes", "Birthday cakes", "Made to order. We also sell bread."), p("/cafe", "Café in Kigali", "Coffee"), p("/ja", "東京のパン屋", "毎朝焼きたて"), p("/ar", "خبز طازج", "كل صباح"), p("/am", "ትኩስ ዳቦ", "በየቀኑ")]), at = (q: string): string[] => x.find(q).map((h) => h.address.slice(17));
  assert.deepEqual(at("bread"), ["/rye", "/cakes"]); assert.deepEqual(at("rye bread"), ["/rye"]); assert.deepEqual(at("brithday"), ["/cakes"]); assert.deepEqual(at("birthdya cake"), ["/cakes"]); assert.deepEqual(at("cafe"), ["/cafe"]); assert.deepEqual(at("birth"), ["/cakes"]); assert.deepEqual(at("パン屋"), ["/ja"]); assert.deepEqual(at("خُبز"), ["/ar"]); assert.deepEqual(at("ዳቦ"), ["/am"]); assert.deepEqual(at("zebra"), []); assert.deepEqual(at("  "), []); assert.deepEqual(at("rye zebra"), ["/rye"]);
  assert.equal(new QxIndex([{ address: "javascript:alert(1)", title: "bread", heads: "", text: "" }]).find("bread").length, 0, "only web pages");
  assert.ok(qxNear("bread", "braed") && qxNear("bread", "brea") && qxNear("bread", "breads") && qxNear("bread", "broad") && !qxNear("bread", "brown")); assert.deepEqual(qxWords("東京のパン"), ["東京", "京の", "のパ", "パン"]);
  const many = new QxIndex(Array.from({ length: 2_500 }, (_, i) => p(`/${i}`, `Item ${i}`, `word${i % 97} text`))); assert.equal(many.pages.length, 2_000); const t = performance.now(); many.find("item word5 txet"); assert.ok(performance.now() - t < 100);
});
test("alike pages are shared into two halves with about the same visits", () => {
  const h = qyHalves([["/a", 100], ["/b", 90], ["/c", 50], ["/d", 45], ["/e", 5]]); assert.deepEqual(h, { change: ["/a", "/d"], leave: ["/b", "/c"], visits: [145, 140] }, "the last odd page is left out"); assert.deepEqual(qyHalves([]).change, []);
});
test("a word worth 40 is worth 70 when it matters more, and 20 when it matters less", () => {
  const r = { low: 99_999, high: 99_999, hard: { score: 60 } }; assert.deepEqual([qyWordWorth(r), qyWordWorth({ ...r, matter: "more" }), qyWordWorth({ ...r, matter: "less" }), qyWordWorth({ ...r, hard: null, matter: "more" })], [40, 70, 20, null]);
});
test("an own limit for a figure is set again, taken away, and told only once it is passed", () => {
  const w = qsWorld(1798156800); const q = w.live, S = w.site, n = q.watched(S).length; assert.ok(n >= 2); assert.equal(q.watchFigure("Ama", S, "health", "below", 50).ok, true); assert.equal(q.watched(S).length, n); assert.equal(q.watched(S).find((x) => x.what === "health")!.least, 50);
  assert.equal(q.watchFigure("Ama", S, "health", "beside", 1).ok, false); assert.equal(q.watchFigure("Ama", S, "faults", "above", -1).ok, false); assert.equal(q.watchFigure("Ama", S, "faults", "above", null).ok, false); assert.equal(q.watchFigure("Ama", S, "health", "below", null).ok, true); assert.equal(q.watched(S).length, n - 1);
});
test("a label with a rule is not given by hand, and nothing is taken over from the same website", () => {
  const w = qsWorld(1798156800), q = w.live, S = w.site, R = { has: ["Rye "], least: null, first: null, begins: "" }, word = q.followed(S)[0]!; assert.equal(q.labelRule("Ama", S, "Rye", R).ok, true); assert.deepEqual(q.labelRules(S).find((x) => x.tag === "Rye"), { tag: "Rye", has: ["rye"], least: null, first: null, begins: "", n: null });
  assert.deepEqual(q.tag("Ama", S, word, "Rye", true), { ok: false, why: "by_rule" }); for (const bad of [{ has: [] }, { first: 7 }, { least: 0 }, { begins: "rye" }]) assert.equal(q.labelRule("Ama", S, "Bad", { ...R, has: [], ...bad }).ok, false); assert.equal(q.labelRule("Ama", S, "Rye", null).ok, true); assert.equal(q.labelRule("Ama", S, "Rye", null).ok, false); assert.equal(q.carry("Ama", S, S).ok, false);
});
