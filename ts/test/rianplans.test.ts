import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildPack } from "../src/assist.js";
import { rpEntry, rpWhich, rpTell } from "../src/rianplans.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/rian-plans.v1.json", import.meta.url) as never, "utf8")) as { cases: { lang: string; usual: string[]; asked: [string, unknown][] }[] };
const words = (lang: string): Record<string, string> => Object.assign({}, ...["plans", "rian", "shell"].map((f) => { const d = JSON.parse(readFileSync(new URL(`../../../web/${f}/${lang === "en" ? "strings.en" : `i18n/${lang}`}.json`, import.meta.url) as never, "utf8")) as Record<string, string> & { texts?: Record<string, string> }; return d.texts ?? d; })) as Record<string, string>;
const tOf = (lang: string) => { const w = words(lang); return (k: string, v: Record<string, string | number> = {}): string => (w[k] ?? k).replace(/\{(\w+)\}/g, (m, x: string) => String(v[x] ?? m)); };
test("the plan finder agrees with the reference in eleven languages", () => {
  let n = 0; for (const c of V.cases) { const t = tOf(c.lang), usual = new Set(c.usual); for (const [q, want] of c.asked) { assert.deepEqual(rpWhich(q, t, usual), want, `${c.lang}: ${q}`); n++; } } assert.ok(n > 90);
});
test("an answer is the price list's own words and figures", () => {
  const t = tOf("en"), ask = (q: string): { q: string; a: string } => rpTell(rpWhich(q, t, new Set(["how", "is", "much", "or"]))!, t, "en", "LynkPOS is described at lynkomni.com/pos.");
  const pro = ask("What do I get with LynkPOS Pro?"); assert.equal(pro.q, "LynkPOS Pro"); assert.match(pro.a, /^LynkPOS plans a month: Pro \$35\.\nEverything in Plus, plus\n• /); assert.match(pro.a, /lynkomni\.com\/pos\.$/);
  const tips = ask("Does LynkPOS Free include tips?"); assert.equal(tips.q, "LynkPOS: Tips"); assert.match(ask("Does LynkPOS Free include barcodes?").q, /Stock at the till/); assert.match(tips.a, /^Free: Not included\nPlus: Included\n/); assert.ok(!/pf_|pv_|undefined/.test(pro.a + tips.a));
  const both = ask("LynkInv Plus or Pro?"); assert.match(both.a, /Plus \$7, Pro \$19/);
});
test("the Ask box gives the same answer, and nothing for another question", () => {
  const t = tOf("en"), pack = buildPack(words("en")), one = rpEntry("Does LynkPOS Free include tips?", pack, t, "en"); assert.deepEqual(one.map((e) => [e.id, e.q, e.a.split("\n").length]), [["plan-lynkpos", "LynkPOS: Tips", 4]]);
  assert.deepEqual(rpEntry("What is LynkPOS?", pack, t, "en"), []); assert.match(rpEntry("LynkPOS Pro", pack, t, "en")[0]!.a, /lynkomni\.com\/pos/);
});
