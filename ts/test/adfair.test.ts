/** What an ad is about, on the page (ADS piece 5). Worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AdFairPage } from "../src/adfairview.js";

let about = "", text = "Fresh bread", who: Record<string, unknown> = { countries: ["US"] };
const page = new AdFairPage({ about: () => about, texts: () => [text], who: () => who, lands: () => ["US"], platforms: () => ["meta", "google"], name: (k) => k });
const L = { t: (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s: string) => s, locale: "en", country: (c: string) => c, btn: { primary: "p", secondary: "s" } } as any;
const codes = (): string[] => page.wrong(L).map((x) => x.text.replace(/\{.*/, ""));

test("bread is free to choose; a job ad is asked about first and shuts nobody out", () => {
  who = { countries: ["US"], age: [20, 30] }; assert.deepEqual(codes(), []); text = "We are hiring"; assert.deepEqual(codes(), ["adp_fa_looks", "adp_fa_all"]); about = "jobs"; assert.deepEqual(codes(), ["adp_fa_all"]);
  who = { countries: ["US"], age: [18, null] }; assert.deepEqual(codes(), []); assert.deepEqual(page.ask(), { about: "jobs", looks: "" }); assert.equal(page.closed(), true);
});
test("something else: it still waits for a person while it shuts somebody out", () => {
  about = "none"; who = { countries: ["US"], gender: ["men"] }; assert.deepEqual(codes(), ["adp_fa_all"]); page.person(); assert.deepEqual(codes(), ["adp_fa_asked"]); assert.deepEqual(page.ask(), { about: "none", looks: "jobs" }); who = { countries: ["US"] }; assert.deepEqual(codes(), []);
});
test("politics waits, and a point too small is named", () => {
  about = "politics"; assert.deepEqual(codes(), ["adp_fa_law"]); about = "homes"; who = { countries: ["US"], near: [{ cc: "US", place: "p", km: 5 }] }; assert.match(page.html(L), /adp_fa_km\{"name":"meta"\}/);
});
