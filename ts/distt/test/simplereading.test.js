/** Simple reading (build section 6, plain-language mode of blueprint 71.9): one sentence to a line, nothing left out, plain words first. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { easyAct, easyButtonHtml, easyHtml, easyReading, sentencesOf, setEasyReading } from "../src/readaloud.js";
const t = (k) => (k === "nm_pos" ? "Point of sale" : k), esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
test("sentences end where they end in every script, never inside a number, an address or a version", () => {
    assert.deepEqual(sentencesOf("Pay 2.50 at pay.lynkomni.com. Then wait! Is it there? Yes."), ["Pay 2.50 at pay.lynkomni.com.", "Then wait!", "Is it there?", "Yes."]);
    assert.deepEqual(sentencesOf("这是第一句。这是第二句！好吗？"), ["这是第一句。", "这是第二句！", "好吗？"]);
    assert.deepEqual(sentencesOf("पहला वाक्य। दूसरा वाक्य।"), ["पहला वाक्य।", "दूसरा वाक्य।"]);
    assert.deepEqual(sentencesOf("هل وصل؟ نعم."), ["هل وصل؟", "نعم."]);
    assert.deepEqual(sentencesOf("አንድ። ሁለት።"), ["አንድ።", "ሁለት።"]);
    assert.deepEqual(sentencesOf('He said "wait." Then he left.'), ['He said "wait."', "Then he left."]);
    assert.deepEqual(sentencesOf("ข้อความเดียว"), ["ข้อความเดียว"]);
    assert.deepEqual(sentencesOf("  "), []);
});
test("nothing is left out or reworded; each Lynk name has its plain word first, once", () => {
    const src = ["Never pay outside LynkOmni. Use <b>.", "LynkPOS works offline. LynkPOS sends later."], html = easyHtml(t, esc, src);
    assert.equal((html.match(/<li>/g) ?? []).length, 4);
    assert.ok(html.includes("&lt;b>") && html.includes("(LynkPOS)"));
    assert.equal((html.match(/\(LynkPOS\)/g) ?? []).length, 1);
    const words = (s) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    assert.equal(words(easyHtml(t, esc, ["One. Two."])), "One. Two.");
});
test("one switch, kept for every text; other acts are left alone", () => {
    assert.equal(easyReading(), false);
    assert.equal(easyAct("ra:report"), false);
    assert.equal(easyAct("ra-easy"), true);
    assert.equal(easyReading(), true);
    assert.ok(easyButtonHtml(t, esc).includes('aria-pressed="true"'));
    setEasyReading(false);
    assert.equal(easyReading(), false);
});
