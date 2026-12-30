/** LynkBlog, every option of its leader (ts/src/bloglive.ts, ts/src/blogedit.ts): marks in a text, a button, a table, versions, notes, deleted drafts, finding, corrected translations. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { blBodyWords, blChecks, blDiff, blRows } from "../src/bloglive.js";
import { blMarkText } from "../src/blogedit.js";
import { blInl, blockHtml, blogFactsFrom, blogPageHtml, sampleBlog, type BlogPage } from "../src/blogview.js";
import { blMarks, blPlain } from "../src/blogmarks.js";
import type { SiteData } from "../src/site.js";

const EN = JSON.parse(readFileSync(new URL("../../../web/blog/strings.en.json", import.meta.url), "utf8")) as Record<string, string>, en = (k: string): string => EN[k] ?? k;
const pr = (family: string, page: string): unknown => ({ family, name: family, page, tiers: ["free", "plus"], cents: [0, 1500] });
const site = { pages: [], products: [pr("lynkpos", "/pos"), pr("lynkacc", "/accounting"), pr("lynkinv", "/invoicing")], counts: { languages: 52, products: 3, countries: 200 } } as unknown as SiteData, facts = blogFactsFrom(site), NOON = Date.UTC(2026, 11, 17, 12), DAY = 86_400_000;
const page = (lang = "en"): BlogPage => ({ L: { t: (k: string) => k, lang, locale: "en", icon: () => "", emblem: "" }, site, blog: sampleBlog(facts, en), en, art: "ART", original: false, q: "", asked: null, voted: {}, sub: { choice: "weekly", topics: [], done: false, email: "", valid: false, consent: false, tried: false } }) as unknown as BlogPage;

test("marks: bold, italic and links are drawn, everything else stays as typed, and nothing typed becomes code", () => {
  assert.deepEqual(blMarks("See **this** and *that* on [LynkPOS](/pos)."), [{ m: "text", text: "See " }, { m: "bold", text: "this" }, { m: "text", text: " and " }, { m: "italic", text: "that" }, { m: "text", text: " on " }, { m: "link", text: "LynkPOS", href: "/pos" }, { m: "text", text: "." }]);
  assert.equal(blPlain("2 * 3 * 4 is **24**"), "2 * 3 * 4 is 24"); const P = page(); assert.equal(blInl(P, "<b>[x](javascript:1)</b>"), "&lt;b&gt;[x](javascript:1)&lt;/b&gt;"); assert.ok(blInl(P, "[a](/pos)").includes('href="/pos"')); assert.ok(!blInl(P, "[a](https://x.org/y)").includes("href"), "no outside link where the page gives no leaving notice"); P.out = (h, l) => `<OUT ${h} ${l}>`; assert.equal(blInl(P, "[a](https://x.org/y)"), "<OUT https://x.org/y a>");
  assert.equal(blMarkText("one two three", 4, 7, "bold"), "one **two** three"); assert.equal(blMarkText("one two three", 3, 8, "italic"), "one *two* three"); assert.equal(blMarkText("go ", 3, 3, "/pos", "LynkPOS"), "go [LynkPOS](/pos)"); assert.equal(blMarkText("go here", 3, 7, "/pos", "LynkPOS"), "go [here](/pos)"); assert.equal(blMarkText("x", 1, 1, "bold"), "x");
});
test("a table is typed as lines, a button leads only to our own pages, and both are checked", () => {
  assert.deepEqual(blRows("Plan | For\nFree | One shop | extra\n\nPlus"), [["Plan", "For"], ["Free", "One shop"], ["Plus", ""]]); assert.equal(blBodyWords([{ k: "table", rows: [["Plan", "For"], ["Free", "One shop"]] }, { k: "button", text: "See it", href: "/pos" }]), 5);
  const h = blockHtml(page(), { k: "table", rows: [["Plan", "For"], ["Free", "One shop"]] }); assert.ok(h.includes('<th scope="col">Plan</th>') && h.includes('<td data-tier="For">One shop</td>'));
  const B = page().blog, p = B.published()[0]!, bad = blChecks({ ...p, blocks: [...p.blocks, { k: "button", text: "", href: "/pos" }, { k: "button", text: "Go", href: "/nowhere" }, { k: "table", rows: [["Price"], ["$5"]] }] }, [], facts).map((x) => x.check); assert.equal(bad.filter((x) => x === "inside_links").length, 2); assert.ok(bad.includes("typed_figures"));
});
test("versions: each change keeps the words before it, shows what changed, and a published post goes back only by a correction", () => {
  const B = page().blog, k = B.create("johnny", NOON, { kind: "guide", topic: "sell", title: "First", blocks: [{ k: "paragraph", text: "A" }] }).id!, p = B.get(k)!; B.edit("johnny", NOON + 1, k, { title: "Second" }); B.edit("johnny", NOON + 2, k, { title: "Second" }); B.edit("johnny", NOON + 3, k, { blocks: [{ k: "paragraph", text: "B" }] }); assert.deepEqual(p.versions.map((v) => [v.version, v.title]), [[1, "First"], [3, "Second"]], "saving without a change keeps nothing"); assert.deepEqual(blDiff(p.versions[0]!, p), { gone: ["First", "A"], came: ["Second", "B"] });
  const q = B.published()[0]!, was = q.title; assert.equal(B.edit("johnny", NOON, q.key, { title: "x" }).why, "use_correction"); assert.equal(B.correct("johnny", NOON, q.key, "Clearer", { title: `${was} today` }).ok, true); assert.equal(q.versions.length, 0); B.approveCorrection("ana", NOON, q.key); assert.equal(q.versions[0]!.title, was);
});
test("drafts are copied, deleted, brought back and gone after 30 days; a published post is never deleted", () => {
  const B = page().blog, pub = B.published()[0]!, c = B.copy("johnny", NOON, pub.key).id!, d = B.get(c)!; assert.deepEqual([d.state, d.title, d.slug, d.editor, d.versions.length], ["draft", pub.title, `${pub.slug}-2`, null, 0]); assert.equal(B.bin("grace", NOON, pub.key).why, "state"); assert.equal(B.bin("sam", NOON, c).why, "role"); assert.equal(B.bin("johnny", NOON, c).ok, true); assert.ok(!B.list().includes(d)); assert.deepEqual(B.list("", "", true), [d]); B.bin("johnny", NOON, c, true); assert.ok(B.list().includes(d)); B.bin("johnny", NOON, c); B.tick(NOON + 29 * DAY); assert.ok(B.get(c)); B.tick(NOON + 30 * DAY); assert.equal(B.get(c), undefined);
  const e = B.create("ana", NOON, { kind: "guide", topic: "sell", title: "Not his" }).id!; assert.equal(B.bin("johnny", NOON, e).why, "role", "a writer deletes only their own draft");
});
test("the list is found by words and state with planned posts first; notes stay with the team", () => {
  const B = page().blog, k = B.create("johnny", NOON, { kind: "guide", topic: "sell", title: "Counting stock at night" }).id!; assert.deepEqual(B.list("night stock").map((p) => p.key), [k]); assert.deepEqual(B.list("", "draft").map((p) => p.key), [k]); assert.equal(B.list("", "published").length, 2); const p = B.get(k)!; p.state = "scheduled"; p.scheduledAt = NOON + 5 * DAY; assert.equal(B.list()[0]!.key, k);
  assert.equal(B.addNote("sam", NOON, k, "x").why, "role"); assert.equal(B.addNote("ana", NOON, k, " ").ok, false); B.addNote("ana", NOON, k, "Add a picture"); B.settleNote("johnny", NOON, k, 1); assert.deepEqual([p.notes[0]!.text, p.notes[0]!.done], ["Add a picture", "johnny"]); const pub = B.published()[0]!; B.addNote("ana", NOON, pub.key, "Secret words"); const P = page(); P.blog = B; assert.ok(!blogPageHtml(P, `/blog/${pub.slug}`)!.includes("Secret words"));
});
test("a corrected translation is what readers see, and newer and older posts lead on", () => {
  const P = page("de"), B = P.blog, [a, b] = B.published(); assert.equal(B.editTranslation("johnny", NOON, a!.key, "de", { text: "not in the post", to: "x" }).ok, false); assert.equal(B.editTranslation("johnny", NOON, a!.key, "de", { text: a!.title, to: "Besserer Titel" }).ok, true); assert.equal(a!.translations["de"], "edited"); const h = blogPageHtml(P, `/blog/${a!.slug}`)!; assert.ok(h.includes("Besserer Titel") && h.includes("lb_older") && !h.includes("lb_newer")); assert.deepEqual(B.beside(b!.key), { newer: a, older: null }); P.original = true; assert.ok(!blogPageHtml(P, `/blog/${a!.slug}`)!.includes("Besserer Titel"));
});
