/** What people meet after an ad, on the page (EVERY OPTION piece 1). Worked by hand; the shared cases come from core/ad_lead.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../src/adlead.js";
import { AdLeadPage, adLeadQuestion } from "../src/adleadview.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-lead.v1.json`, "utf8")) as Record<string, any[]>;
test("the page and the cloud agree on every shared case", () => {
  for (const [v, n, out] of V["wrong"]!) assert.deepEqual(A.adLeadWrong(v, n), out, JSON.stringify([v, n])); for (const [a, out] of V["sent"]!) assert.deepEqual(A.adLeadSent(a[0], a[1], a[2], a[3]), out, JSON.stringify(a));
  for (const [a, out] of V["needs"]!) assert.deepEqual(A.adLeadNeeds(a[0], a[1], a[2]), out); for (const [a, out] of V["misses"]!) assert.deepEqual(A.adLeadMisses(a[0], a[1]), out); for (const [a, out] of V["link"]!) assert.equal(A.adLeadLink(a[0], a[1], a[2]), out);
});
test("a question with answers in any script", () => {
  assert.deepEqual(adLeadQuestion("Which bread? White, Brown"), ["Which bread?", ["White", "Brown"]]); assert.deepEqual(adLeadQuestion("أي خبز؟ أبيض، أسمر"), ["أي خبز؟", ["أبيض", "أسمر"]]); assert.deepEqual(adLeadQuestion("どのパン？白、茶"), ["どのパン？", ["白", "茶"]]); assert.deepEqual(adLeadQuestion("Your town"), ["Your town", []]); assert.deepEqual(adLeadQuestion("When?"), ["When?", []]);
});
const L = { t: (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s: string) => s, locale: "en", btn: { primary: "p", secondary: "s" } } as any;
test("the page asks only what this ad needs, and what was typed is what goes", () => {
  let opens = ["page"], ps = ["meta", "google"], lands = ["RW"];
  const p = new AdLeadPage({ opens: () => opens, platforms: () => ps, lands: () => lands, goal: () => "sales", name: (k) => k, page: () => "", brand: () => "Una", home: () => "RW", phone: () => ({ html: (id) => `<phone ${id}>`, value: (_c, d) => ({ international: `+250${d}`, valid: d.length === 9 }) }) });
  assert.deepEqual(p.ask(), {}); assert.deepEqual(p.wrong(L), []); assert.match(p.html(L), /value="shop">/); assert.doesNotMatch(p.html(L), /adLdCall|adLdGreet|adLdHello|adLdGood|adLdNo_/); p.input("o_ld_button", "shop"); p.input("o_ld_tags", "utm_source=lynk\nutm_term=a=b"); assert.deepEqual(p.ask(), { tags: [["utm_source", "lynk"], ["utm_term", "a=b"]], button: "shop" }); assert.match(p.html(L), /adp_ld_keeps\{"name":"google"\}/);
  opens = ["call"]; assert.equal(p.wrong(L)[0]!.field, "adLdCall"); p.phone("RW", "788123456"); assert.deepEqual(p.wrong(L), []); assert.equal(p.ask().call, "+250788123456"); assert.doesNotMatch(p.html(L), /adLdPage/);
  opens = ["form"]; assert.deepEqual(p.wrong(L).map((x) => x.field), ["adLdPrivacy"]); p.input("o_ld_privacy", "https://a.example/p"); p.input("o_ld_own", "Which bread? White, Brown"); p.act("o_ld_ask", "phone"); assert.deepEqual(p.ask().form, { asks: ["name"], own: [["Which bread?", ["White", "Brown"]]], privacy: "https://a.example/p" }); p.act("o_ld_ask", "name"); p.input("o_ld_own", ""); assert.equal(p.wrong(L)[0]!.text, "adp_ld_e_asks");
  opens = ["page"]; lands = ["FR"]; assert.deepEqual(p.ask().by, { good: "Una", pays: "Una" }); p.input("o_ld_pays", " "); assert.equal(p.wrong(L)[0]!.field, "adLdPays"); ps = ["tiktok"]; p.act("o_ld_no", "share"); assert.deepEqual(p.ask().closed, ["share"]); ps = ["google"]; assert.equal(p.ask().closed, undefined);
});
test("what counts as a result: an order by itself, something else only when chosen and only where the ad opens a page", () => {
  let opens = ["page"], goal = "sales"; const p = new AdLeadPage({ opens: () => opens, platforms: () => ["meta", "lynkomni"], lands: () => ["RW"], goal: () => goal, name: (k) => k, page: () => "", brand: () => "Una", home: () => "RW", phone: () => null });
  assert.equal(p.ask().counts, undefined); assert.match(p.html(L), /value="order" selected/); assert.match(p.html(L), /adp_ct_aims\{"name":"meta"\}/); p.input("o_ld_counts", "sign_up"); assert.equal(p.ask().counts, "sign_up"); assert.deepEqual(AdLeadPage.facts(L, p.ask()).find(([k]) => k === "adp_ct_title")?.[1] ?? AdLeadPage.facts(L, p.ask()).flat(), "adp_ct_sign_up");
  goal = "watch"; assert.equal(p.ask().counts, undefined); assert.doesNotMatch(p.html(L), /adLdCounts/); goal = "sales"; opens = ["call"]; assert.equal(p.ask().counts, undefined);
  goal = "sales"; opens = ["page"]; p.act("o_ld_mine", ""); assert.equal(p.ask().mine, undefined);                                            // nobody there shows it
  const q = new AdLeadPage({ opens: () => ["page"], platforms: () => ["google"], lands: () => ["RW"], goal: () => "sales", name: (k) => k, page: () => "", brand: () => name, home: () => "RW", phone: () => null }); let name = "Kofare Bakery"; q.act("o_ld_mine", ""); assert.equal(q.ask().mine, true); assert.deepEqual(q.wrong(L), []); name = "x".repeat(26); assert.equal(q.wrong(L)[0]!.field, "adLdMine");
});
