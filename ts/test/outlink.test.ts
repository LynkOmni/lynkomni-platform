import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyLink, outLinkHtml, outAddressHtml, noticeCardHtml, shownHost } from "../src/outlink.js";
import { OUTSIDE_LINKS } from "../src/outlink.generated.js";

const root = `${process.cwd()}/..`;
const vec = JSON.parse(readFileSync(`${root}/contract/vectors/outlinks.v1.json`, "utf8")) as { cases: ({ url: string } & Record<string, unknown>)[] };
const t = (k: string, v?: Record<string, string | number>): string => `${k}${v ? JSON.stringify(v) : ""}`;

test("outside or inside, the host and how it is shown agree with the Python reference", () => {
  for (const c of vec.cases) {
    const { url, ...want } = c;
    assert.deepEqual(classifyLink(url), want, url);
  }
  assert.equal(shownHost("xn--mgbh0fb.example"), "مثال.example");
});

test("an outside link opens in a new tab with no opener and no referrer and asks first; inside stays a plain link", () => {
  const out = outLinkHtml({ href: "https://x.com/LynkOmni", label: "X", newTab: "(opens in a new tab)" });
  assert.match(out, /target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" data-outlink/);
  assert.match(out, /<span class="sr"> \(opens in a new tab\)<\/span>/);
  assert.equal(outLinkHtml({ href: "/pricing", label: "Pricing" }), '<a href="/pricing">Pricing</a>');
  assert.equal(outLinkHtml({ href: "javascript:alert(1)", label: "x" }), "<span>x</span>");
  assert.equal(OUTSIDE_LINKS.ask, "every_time");
});

test("the notice names the site, says LynkOmni is not responsible, and warns harder on a look-alike", () => {
  const plain = noticeCardHtml(t, classifyLink("https://x.com/LynkOmni"));
  assert.match(plain, /role="alertdialog"/); assert.match(plain, /ol_leaving/); assert.match(plain, /<bdi dir="auto">x\.com<\/bdi>/);
  assert.match(plain, /ol_not_ours/); assert.match(plain, /data-ol="stay"/); assert.match(plain, /data-ol="go"/);
  const look = noticeCardHtml(t, classifyLink("https://lynk0mni.co/login"));
  assert.match(look, /ol-look/); assert.match(look, /ol_lookalike_title/); assert.match(look, /ol_lookalike"|ol_lookalike</);
  const idn = noticeCardHtml(t, classifyLink("https://xn--mgbh0fb.example/"));
  assert.match(idn, /مثال\.example/); assert.match(idn, /xn--mgbh0fb\.example/);     // the real host is shown under the readable one
});

test("a device with no browser shows the address and its QR, and opens nothing", () => {
  const d = outAddressHtml(t, "https://x.com/LynkOmni");
  assert.match(d, /data-outaddress/); assert.match(d, /<svg class="qr-code"/); assert.match(d, /ol_on_phone/);
  assert.doesNotMatch(d, /<a\b/);
  assert.equal(outAddressHtml(t, "javascript:alert(1)"), "");
});
