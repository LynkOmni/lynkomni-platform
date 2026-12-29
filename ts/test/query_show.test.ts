/** A report in the business's own look, and the link that always shows the newest one. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUERY_REG } from "../src/query.generated.js";
import { LiveQuery } from "../src/querylive.js";
import { qsWorld } from "../src/querysample.js";
import { QueryView } from "../src/queryview.js";
import { toPrintHtml } from "../src/outputs.js";

const W = JSON.parse(readFileSync(new URL("../../../web/query/strings.en.json", import.meta.url), "utf8")) as Record<string, string>;
const make = (): { v: QueryView; w: ReturnType<typeof qsWorld> } => { const w = qsWorld(1_798_200_000); return { w, v: new QueryView({ t: (k, g) => Object.entries(g ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), W[k] ?? k), num: (n) => n.toLocaleString("en"), money: (n) => `$${n / 100}`, day: (d) => d, lang: () => "fr", month: (m) => `M${m}`, land: (x) => x, tongue: (x) => x }, w) }; };
test("a report carries the logo and colour on the screen and on paper, and neither when there is none", () => {
  const { v, w } = make(); v.act("go:report"); const h = v.draw(); assert.match(h, /class="qv-logo"><span class="ph-pic"[^>]*data-src="data:image\/png;base64,/); assert.match(h, /--qv-l:#[0-9A-F]{6};--qv-d:#[0-9A-F]{6}/);
  const p = toPrintHtml(v.doc("en", "ltr")!); assert.match(p, /<svg class="mark" role="img"/); assert.match(p, /border-block-start: 4pt solid #/);
  w.look = { logo: "https://elsewhere.example/a.png", colour: null }; const n = v.draw(); assert.ok(!n.includes("qv-logo") && !n.includes("elsewhere") && !n.includes("--qv-l")); assert.ok(!toPrintHtml(v.doc("en", "ltr")!).includes("<svg"));
});
test("a link is made and ended by who may, never offline, and its code shows once", () => {
  const { v, w } = make(), q = w.live; v.act("go:report"); assert.ok(v.draw().includes(W["qy_nl_do"]!)); v.f["rpfor"] = "Hill Hotel"; v.act("shownew"); let h = v.draw(); assert.ok(h.includes(`https://shop.amas-bread.example/${QUERY_REG.shows.address.replace(/^[^/]+\//, "")}sample-code`)); assert.equal(w.shows!.length, 2);
  v.act("part:health"); h = v.draw(); assert.ok(!h.includes("sample-code"), "gone with the next step"); const id = w.shows![1]!.id; v.act("go:report"); v.act(`showend:${id}`); assert.equal(w.shows!.length, 1); assert.deepEqual(q.changes.at(-1)!.kind, "show_out"); assert.deepEqual(q.changes.at(-1)!.data, { id });
  q.online = false; assert.deepEqual(q.show("Ama", w.site, { name: "", note: "", parts: ["health"], lang: "en" }), { ok: false, why: "offline" }); q.online = true; assert.equal(q.show("Ama", w.site, { name: "", note: "", parts: [], lang: "en" }).ok, false);
  const asked: unknown[] = [], l = new LiveQuery("Ama", "max", () => 1, { show: (s, x) => { asked.push([s, x]); return ""; } }); assert.deepEqual(l.show("Ama", "a.example", { name: "n", note: "", parts: ["health"], lang: "fr" }), { ok: true, code: "" }); assert.equal(asked.length, 1); assert.deepEqual(l.show("Nobody", "a.example", { name: "", note: "", parts: ["health"], lang: "en" }).ok, false);
});
test("whoever opens the link sees the report and when it ends, and a plain word once it has ended", () => {
  const { v, w } = make(); v.page = "shown"; const h = v.draw(); for (const x of ["Hill Hotel", "79/100", w.shown!.until]) assert.ok(h.includes(x), x); assert.ok(!h.includes("data-qy="), "nothing to press leads into the business"); assert.equal(v.doc("en", "ltr")!.sections.length, 3);
  w.shown = null; assert.ok(v.draw().includes(W["qy_gs_end"]!)); assert.equal(v.doc("en", "ltr"), null);
});
test("word ideas from the own pages, hiding a group and bringing it back", () => {
  const { v, w } = make(), q = w.live; v.act("go:words"); let h = v.draw(); assert.ok(h.includes("<b>baked every day</b>")); v.f["ipfrom"] = w.rivals[0]!.rival; assert.ok(!v.draw().includes("<b>baked every day</b>")); v.f["ipfrom"] = "";
  v.act("groupopen:bread"); assert.ok(v.draw().includes("rye bread, rye bread price")); v.act("grouphide:bread"); assert.deepEqual(q.apart(w.site), ["bread"]); h = v.draw(); assert.ok(h.includes('data-qy="groupback:bread"') && !h.includes('data-qy="grouphide:bread"')); assert.deepEqual(q.changes.at(-1)!.data, { site: w.site, term: "bread", on: true });
  v.act("groupback:bread"); assert.deepEqual(q.apart(w.site), []); v.f["finame"] = "mine"; assert.ok(!v.draw().includes('data-qy="tick:bread kigali"'));
});
test("an own Bing file without days counts for the day the person names, and stands beside the place in Google", () => {
  const { v, w } = make(), F = "Keyword,Impressions,Clicks,CTR,Avg. Position\nrye bread,900,40,4.4%,3.1\nbread kigali,500,5,1%,8"; v.act("go:setup"); v.f["hstool"] = "Bing"; v.f["hskind"] = "place"; v.f["hsrows"] = F; v.f["hsday"] = "2099-01-01"; v.act("history"); assert.ok(!w.live.history(w.site).some((h) => h.tool === "Bing"), "no day that has not come");
  v.f["hsday"] = ""; v.act("history"); const h = w.live.history(w.site).find((x) => x.tool === "Bing")!; assert.deepEqual(h.rows.map((r) => [r.word, r.day, r.value]), [["rye bread", w.today, 31], ["bread kigali", w.today, 80]]);
  v.act("go:ranks"); assert.ok(v.draw().includes(`Bing\u2069: 3.1 (${w.today})`)); v.act("go:links"); const n = v.draw(); assert.match(n, /<svg class="qv-net"/); assert.ok(!/NaN|undefined/.test(n));
});
