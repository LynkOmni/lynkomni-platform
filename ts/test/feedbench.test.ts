import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fnBeside, type FnRow, type FnSeen } from "../src/feedbench.js";
import { FbView } from "../src/feedview.js";
import type { FbMetric } from "../src/feedlive.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/benchmarks.v1.json", import.meta.url), "utf8")) as { cases: { rows: FnRow[]; me: string; metric: FbMetric; field: string; country: string; seen: FnSeen }[] };
test("the comparison is the same as the Python reference", () => { for (const c of V.cases) assert.deepEqual(fnBeside(c.rows, c.me, c.metric, c.field, c.country), c.seen); assert.ok(V.cases.some((c) => c.seen.state === "shown") && V.cases.some((c) => c.seen.state === "few")); });
test("only the owner shares, the sample is among the middle half, and stopping takes it away", () => {
  const v = new FbView({ t: (k, x) => `${k}${x ? JSON.stringify(x) : ""}`, icon: () => "", today: "2026-12-26" }); v.act("of:fb:sample");
  let h = v.draw("fb_results"); assert.match(h, /fb_b_among/); assert.match(h, /fb_b_country/); assert.doesNotMatch(h, /of:fb:unshare/);
  v.act("of:fb:unshare"); assert.match(v.draw("fb_results"), /fb_b_among/);
  v.who = "owner"; v.act("of:fb:unshare"); h = v.draw("fb_results"); assert.match(h, /of:fb:share/); assert.doesNotMatch(h, /fb_b_among/);
  v.f["field"] = "services"; v.act("of:fb:share"); assert.match(v.draw("fb_results"), /fb_b_few/); v.who = "paul"; assert.doesNotMatch(v.draw("fb_results"), /fb_b_title/);
});
test("the line for the business's own website keeps to the numbers the rules allow and carries the reader's words safely", () => {
  const v = new FbView({ t: (k) => (k === "fb_w_ask" ? 'One "question"?' : k), icon: () => "", today: "2026-12-26" }); assert.doesNotMatch(v.draw("fb_surveys"), /fb_w_title/); v.act("of:fb:sample"); v.f["share"] = "500"; v.f["after"] = "12";
  const h = v.draw("fb_surveys"); assert.match(h, /fb_w_title/); assert.match(h, /data-share=&quot;20&quot; data-after=&quot;12&quot;/); assert.match(h, /data-ask=&quot;One &amp;quot;question&amp;quot;\?&quot;/); assert.match(h, /integrity=&quot;sha384-/);
});
