import { test } from "node:test";
import assert from "node:assert/strict";
import { addressIn, pathOf, usd } from "../src/site.js";
import { langUrl } from "../src/pagehead.js";

test("the website's addresses follow the page head's rule in every language", () => {
  for (const path of ["/", "/pricing", "/motion/land"]) for (const lang of ["en", "fr", "zh-Hans", "ar", "hr"])
    assert.equal(addressIn(`https://lynkomni.com${path}`, lang), langUrl(`https://lynkomni.com${path}`, lang), `${path} ${lang}`);
});
test("a language folder is in small letters and never a product's address", () => {
  assert.equal(addressIn("https://lynkomni.com/pricing", "zh-Hans"), "https://lynkomni.com/zh-hans/pricing");
  assert.equal(addressIn("https://lynkomni.com/pricing", "hr"), "https://lynkomni.com/hr-hr/pricing");
});
test("prices come from whole cents and keep their cents only when there are some", () => {
  assert.equal(usd(1200, "en-US"), "$12");
  assert.equal(usd(199, "en-US"), "$1.99");
  assert.equal(usd(4950, "en-US"), "$49.50");
});
test("a product on its own host has no website path", () => {
  const p = { family: "x", name: "x", page: "https://booking.lynkomni.com", group: "", tiers: [], cents: [], gate: null, picture: { light: "", dark: "" } };
  assert.equal(pathOf(p), null);
  assert.equal(pathOf({ ...p, page: "/pos" }), "/pos");
});
test("every mark on the network carries its name and its plain word in the reader's language for the label that pops up", async () => {
  const { networkHtml } = await import("../src/site.js");
  const products = ["lynkpos", "lynkacc"].map((f, i) => ({ family: f, name: i ? "LynkAcc" : "LynkPOS", page: i ? "/accounting" : "/pos", group: "g", tiers: [], cents: [], gate: null, picture: { light: "", dark: "" } }));
  const d = { products, groups: [{ id: "g", label: "g", families: ["lynkpos", "lynkacc"] }] } as unknown as Parameters<typeof networkHtml>[0];
  for (const lang of ["en", "fr"]) {
    const t = (k: string): string => `${lang}:${k}`;
    const html = networkHtml(d, { t, icon: () => "", emblem: "" } as unknown as Parameters<typeof networkHtml>[1]);
    assert.equal((html.match(/class="ws-ntip"/g) ?? []).length, 1, "one label for the whole network");
    assert.match(html, /class="ws-ntip" aria-hidden="true" data-names="off" hidden/);
    for (const p of products) {
      assert.ok(html.includes(`data-tip-name="${p.name}"`), p.name);                       // the Lynk name is never translated
      const plain = /data-tip-name="([^"]+)" data-tip-plain="([^"]+)"/g;
      for (const m of html.matchAll(plain)) assert.ok(m[2]?.startsWith(`${lang}:`), `${m[1]} ${lang}`);   // the plain word is in the reader's words
    }
  }
});
