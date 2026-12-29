import { test } from "node:test";
import assert from "node:assert/strict";
import { chatAsk, chatFits, chatMark, chatStyled } from "../src/chatstyle.js";
import { chatWords } from "../src/chatlinks.js";
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
test("bold and lists are drawn, and nothing a person types becomes code", () => {
  assert.equal(chatStyled("*Ready* <b>now</b>", esc), "<strong>Ready</strong> &lt;b&gt;now&lt;/b&gt;");
  assert.equal(chatStyled("*<img src=x>*", esc), "<strong>&lt;img src=x&gt;</strong>");
  assert.equal(chatStyled("2*3*4 and * no *", esc), "2*3*4 and * no *");
  assert.match(chatStyled("Bring:\n- Bread\n- *Milk*\nThanks", esc), /^Bring:<ul [^>]*><li>Bread<\/li><li><strong>Milk<\/strong><\/li><\/ul>Thanks$/);
  assert.match(chatStyled("3. Pay\n4. Collect", esc), /^<ol [^>]*start="3"><li>Pay<\/li><li>Collect<\/li><\/ol>$/);
  assert.equal(chatStyled("20. December", esc), "20. December");
});
test("a web address stays whole beside the marks", () => {
  const html = chatStyled("*See* https://a.example/x_y*z", (x) => chatWords(x, "", (h) => `[${h}]`)); assert.equal(html, "<strong>See</strong> [https://a.example/x_y*z]");
});
test("the buttons put a mark on and take it off", () => {
  let x = chatMark("Hello Kofi", 6, 10, "bold"); assert.deepEqual(x, { text: "Hello *Kofi*", a: 7, b: 11 }); x = chatMark(x.text, x.a, x.b, "bold"); assert.equal(x.text, "Hello Kofi");
  assert.equal(chatMark("a Kofi b", 1, 7, "bold").text, "a *Kofi* b"); assert.equal(chatMark("", 0, 0, "bold").text, "**");
  const l = chatMark("Bread\nMilk", 0, 10, "steps"); assert.equal(l.text, "1. Bread\n2. Milk"); assert.equal(chatMark(l.text, 0, l.text.length, "steps").text, "Bread\nMilk"); assert.equal(chatMark(l.text, 0, l.text.length, "list").text, "- Bread\n- Milk");
});
test("what is asked for while writing", () => {
  assert.deepEqual(chatAsk("Hello /ref"), { sign: "/", words: "ref" }); assert.deepEqual(chatAsk("@"), { sign: "@", words: "" }); for (const no of ["1/2", "a@b", "https://x", "/ref ", ""]) assert.equal(chatAsk(no), null, no);
  const all = [{ name: "Our refund" }, { name: "Refund sent" }, { name: "Hours", more: "no refund on Sundays" }, { name: "Late" }]; assert.deepEqual(chatFits(all, "refund").map((x) => x.name), ["Refund sent", "Our refund", "Hours"]); assert.equal(chatFits(all, "zz").length, 0);
});
