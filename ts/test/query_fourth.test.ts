/** The check's own lengths, language and copy; where a link stands; reviews for the own website; the plan in phases; power. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { qyCheck, qyFacts } from "../src/querycheck.js";
import { qsWorld } from "../src/querysample.js";
import { QueryView } from "../src/queryview.js";

const W = Object.assign({}, ...["query", "fields"].map((p) => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf8")))) as Record<string, string>;
const make = (): { v: QueryView; w: ReturnType<typeof qsWorld> } => { const w = qsWorld(1_798_200_000); return { w, v: new QueryView({ t: (k: string, g?: Record<string, string | number>) => Object.entries(g ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), W[k] ?? k), num: (n: number) => String(n), day: (d: string) => d, money: (n: number) => String(n) } as unknown as ConstructorParameters<typeof QueryView>[0], w) }; };

test("a link knows where on the page it stands, and those of the own text come first", () => {
  const p = qyFacts({ address: "https://a.example/x", status: 200, hops: 0, html: '<body><header><a href="/">Home</a></header><div role="navigation"><a href="/m">M</a></div><main><header><a href="/top">Top</a></header><a href="/t">T</a><a href="#here">H</a><a href="mailto:a@b.example">Mail</a></main><aside><a href="/s">S</a></aside><footer><a href="/f">F</a><a href="/t">T again</a></footer></body>', headers: {}, ms: 1 } as never);
  assert.deepEqual(p.uses!.links!.map(([a, , z]) => [a.replace("https://a.example", ""), z]), [["/top", ""], ["/t", ""], ["/", "menu"], ["/m", "menu"], ["/s", "side"], ["/f", "foot"]]);
});
test("own lengths change what is found, the usual ones stay without them", () => {
  const ids = (len: number, l?: Record<string, number>): string[] => qyCheck({ title_len: len }, "p", [], l).findings.map((f) => f.id);
  assert.deepEqual([ids(50), ids(50, { title_long: 40 }), ids(70), ids(70, { title_long: 80 }), ids(16), ids(16, { title_short: 20 }), ids(20, { title_short: 20 })], [[], ["title_long"], ["title_long"], [], [], ["title_short"], []]);
});
test("language, lengths and the copy are kept, and wrong lengths are refused", () => {
  const { v, w } = make(); v.act("go:site"); v.act("crmoreon"); v.draw(); v.f["crlang"] = "fr"; v.f["crcopy"] = "yes"; v.f["crtitle_long"] = "70"; v.act("scope"); const c = w.live.scope(w.site); assert.deepEqual([c.lang, c.copy, c.limits], ["fr", true, { title_long: 70 }]);
  v.draw(); assert.equal(v.f["crtitle_long"], "70"); for (const bad of ["1", "501", "x", "4,5x"]) { v.f["crtitle_long"] = bad; v.act("scope"); assert.equal(v.note?.text, W["qy_why_limits"], bad); } v.f["crtitle_long"] = "20"; v.f["crtitle_short"] = "30"; v.act("scope"); assert.equal(v.note?.ok, false); assert.deepEqual(w.live.scope(w.site).limits, { title_long: 70 });
  v.f["crtitle_long"] = ""; v.f["crtitle_short"] = "15"; v.act("scope"); assert.deepEqual(w.live.scope(w.site).limits, {});
});
test("reviews for the own website always say how many of all are shown, and run no code", () => {
  const { v } = make(); v.act("go:words"); v.f["reviews"] = ""; v.act("reviewtext"); assert.equal(v.note?.ok, false); v.f["reviews"] = "Good\n<script>x</script>\nFar\nWarm"; v.f["rsn"] = "3"; v.act("reviewtext"); const h = v.draw(); assert.ok(h.includes("Reviews shown: 3 of 4")); assert.ok(!h.includes("<script>x")); assert.ok(h.includes("&amp;lt;script&amp;gt;x"), "escaped once more inside the code");
});
test("the plan reads by itself what is done, and power is worked out from the weight", () => {
  const { v, w } = make(); v.act("go:tools"); let h = v.draw(); const n = (x: string): number => Number(/Done: (\d+) of 14/.exec(x)![1]); const was = n(h); for (const r of [...w.live.rivals(w.site)]) w.live.dropRival("Ama", w.site, r); h = v.draw(); assert.equal(n(h), was - 1);
  v.act("go:site"); h = v.draw(); assert.ok(h.includes("0.48 g of CO2 each time it opens. In 28 days: 193 g")); assert.ok(h.includes("amas-bread.shop")); v.act("go:links"); assert.ok(v.draw().includes("cheap-links.example"));
});
