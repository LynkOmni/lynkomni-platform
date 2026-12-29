import { test } from "node:test";
import assert from "node:assert/strict";
import { qyEase, qyParts } from "../src/queryweb.js";
import { qySeenNow } from "../src/queryrun.js";
const page = (body: string): string => `<!doctype html><html lang="en"><head><title>x</title></head><body><nav>Home. Shop. Us.</nav><main>${body}</main></body></html>`;
test("words in a sentence: worked by hand, only the page's own text", () => {
  // six sentences of 4, 6, 5, 3, 4 and 5 words are 27 words: 27 / 6 = 4.5
  const h = page("<p>We bake bread daily. Our rye takes two whole days. It keeps for a week. Order by phone. We bring it home. Is there a shop near?</p>");
  assert.deepEqual(qyEase(qyParts(h)), { per: 45, video: false });
});
test("a short text, or one written without spaces, says nothing", () => {
  assert.equal(qyEase(qyParts(page("<p>One line. Two lines.</p>"))).per, null);
  assert.equal(qyEase(qyParts(page("<p>パンを焼きます。毎日です。おいしいです。安いです。近いです。来てください。</p>"))).per, null);
});
test("a film on the page, and a rival's page keeps both facts", () => {
  assert.equal(qyEase(qyParts(page('<video src="/a.mp4"></video>'))).video, true);
  assert.equal(qyEase(qyParts(page('<iframe src="https://films.example/embed/7"></iframe>'))).video, true);
  assert.equal(qyEase(qyParts(page('<iframe src="https://maps.example/view"></iframe>'))).video, false);
  const r = qySeenNow({ address: "https://a.example/", status: 200, hops: 0, html: page('<video src="/a.mp4"></video>'), old: null }).page; assert.equal(r.video, true); assert.equal(r.per, null);
});
