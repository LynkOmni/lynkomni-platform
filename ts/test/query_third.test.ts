import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { qyRules } from "../src/queryrun.js";
import { qyBuilt, qyParts } from "../src/queryweb.js";
import { qyPagePlan } from "../src/querycontent.js";
import { qsWorld } from "../src/querysample.js";
import { QueryView } from "../src/queryview.js";
const read = (n: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${n}/strings.en.json`, import.meta.url), "utf8")) as Record<string, string>, W = { ...read("fields"), ...read("query") };
const make = (): { v: QueryView; w: ReturnType<typeof qsWorld> } => { const w = qsWorld(1_798_200_000); return { w, v: new QueryView({ t: (k, g) => Object.entries(g ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), W[k] ?? `MISSING:${k}`), num: (n) => n.toLocaleString("en"), money: (n) => `$${n / 100}`, day: (d) => d, month: (m) => `M${m}`, land: (x) => x, tongue: (x) => x }, w) }; };
test("one thing between two marks: first as people read it, then in the code", () => {
  const h = '<html><head><meta name="x" content="Author: Ama;"></head><body><p>Price: <b>3,500</b>  RWF</p></body></html>', rule = (id: number, words: string) => ({ id, part: "", how: "take", words });
  assert.deepEqual(qyRules(h, undefined, "/rye", [rule(1, "price: … RWF"), rule(2, "Author: … ;"), rule(3, "Size: … cm")]), { taken: [[1, "3,500"], [2, "Ama"]], asked: [1, 2, 3], broken: [3] });
});
test("what a page is built with, only from its own code", () => {
  const of = (x: string): string[] => qyBuilt(qyParts(`<html><head>${x}</head><body></body></html>`));
  assert.deepEqual(of('<meta name="generator" content="WordPress 6.4.2"><script src="/wp-content/plugins/woocommerce/a.js"></script>'), ["WordPress", "WooCommerce"]);
  assert.deepEqual(of('<script src="https://cdn.shopify.com/x.js"></script>'), ["Shopify"]); assert.deepEqual(of("<title>We love WordPress</title>"), []);
});
test("sizes of the pages found: the middle half, and nothing from fewer than three", () => {
  const p = (words: number, pics?: number): { address: string; lang: string; headings: string[]; words: number; pics?: number } => ({ address: `https://x${words}.example/`, lang: "en", headings: ["A", "B"], words, ...(pics === undefined ? {} : { pics }) }), plan = (l: ReturnType<typeof p>[]) => qyPagePlan({ word: "rye", lang: "en", own_language: true, results: l, facts: [], also: [] });
  // pictures 2, 4, 6, 20: the second and the fourth of four, places 1 and 3
  const x = plan([p(100, 2), p(200, 20), p(300, 6), p(400, 4)]); assert.ok(x.state === "draft"); assert.deepEqual(x.sizes, [["heads", 2, 2], ["pics", 4, 20]]);
  const y = plan([p(100, 2), p(200, 20), p(300)]); assert.ok(y.state === "draft"); assert.deepEqual(y.sizes, [["heads", 2, 2]]);
});
test("on the screens", () => {
  const { v, w } = make(); v.act("go:site"); let h = v.draw(); for (const k of ["qy_tyo", "qy_tr", "qy_rl_take"]) assert.ok(h.includes(W[k]!), k); assert.match(h, /delivry/); assert.match(h, /Taken from 9 of 31 pages/);
  v.act("slip:delivry"); assert.ok(!/<b>[^<]*delivry[^<]*<\/b><span>Did you/.test(v.draw())); assert.equal(w.live.asides(w.site)[0]!.id, "word:delivry");
  v.f["rlhow"] = "take"; v.f["rla"] = "Baked by"; v.f["rlb"] = ""; v.act("rule"); assert.equal(v.note!.ok, false); v.f["rlb"] = "on"; v.act("rule"); assert.equal(w.live.rules(w.site).at(-1)!.words, "Baked by … on");
  v.act("go:tools"); assert.ok(v.draw().includes(W["qy_bes"]!)); v.act("beside"); h = v.draw(); assert.match(h, /bread-school/); assert.match(h, /Order bread for tomorrow/); assert.doesNotMatch(h, /MISSING:|undefined|NaN/);
  v.act("go:answers"); v.f["rvat"] = "no address"; v.act("revask"); assert.equal(v.note!.ok, false); v.f["rvat"] = "reviews.example/ama"; v.act("revask"); assert.match(v.draw(), /Thank you for choosing [^<]*https:\/\/reviews\.example\/ama/);
  v.who = "Lina"; assert.doesNotMatch(v.draw(), /data-qy="revask"/);
});
