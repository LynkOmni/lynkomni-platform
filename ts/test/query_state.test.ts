import { test } from "node:test";
import assert from "node:assert/strict";
import { qyCheck, qyFacts } from "../src/querycheck.js";
const ids = (html: string): string[] => { const p = qyFacts({ address: "https://bakery.example/a", status: 200, hops: 0, html, headers: {} } as never); return qyCheck(p.facts, p.address, p.data).findings.map((x) => x.id); };
const own = (html: string): string[] => qyFacts({ address: "https://bakery.example/a", status: 200, hops: 0, html, headers: {} } as never).own;
test("a control says its state, and a name points to a part that is there", () => {
  const bad = ids('<html lang="en"><body><div role="checkbox">Rye</div><p aria-labelledby="gone">x</p></body></html>'); assert.ok(bad.includes("control_state_missing") && bad.includes("name_points_nowhere"));
  const good = ids('<html lang="en"><body><div role="checkbox" aria-checked="false">Rye</div><input type="checkbox" role="switch"><h2 role="heading">H</h2><p id="n">N</p><p aria-labelledby="gone n">x</p></body></html>'); assert.ok(!good.includes("control_state_missing") && !good.includes("name_points_nowhere"));
});
test("a page written from right to left says so, and no other page is asked", () => {
  assert.ok(ids('<html lang="ar"><body>خبز</body></html>').includes("direction_missing")); assert.ok(!ids('<html lang="ar" dir="rtl"><body>خبز</body></html>').includes("direction_missing")); assert.ok(!ids('<html lang="en"><body>Bread</body></html>').includes("direction_missing"));
});
test("a light copy (AMP) on the own website is read like every page, one elsewhere is not", () => {
  const h = (a: string): string => `<html><head><link rel="amphtml" href="${a}"></head><body>x</body></html>`; assert.deepEqual(own(h("/a/amp")), ["https://bakery.example/a/amp"]); assert.deepEqual(own(h("https://copy.example/a")), []);
});
