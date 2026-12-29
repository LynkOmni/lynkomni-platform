import { test } from "node:test";
import assert from "node:assert/strict";
import { qyBarsPicture, toSlides } from "../src/queryslides.js";
const D = (lines: string[]) => ({ title: "Report", about: ["bakery.example"], sections: [{ heading: "Words", lines }], lang: "ar", dir: "rtl" as const, file: "x" });
test("a long part goes on over more slides and nothing typed becomes code", () => {
  const s = new TextDecoder().decode(toSlides(D(Array.from({ length: 12 }, (_, i) => `<b> & ${i}`))));
  assert.ok(s.startsWith("PK")); assert.ok(s.includes("ppt/slides/slide3.xml") && !s.includes("ppt/slides/slide4.xml")); assert.ok(s.includes("&lt;b&gt; &amp; 11") && !s.includes("<b>")); assert.ok(s.includes('rtl="1"'));
});
test("a row of a table names what each figure is", () => {
  const s = new TextDecoder().decode(toSlides({ ...D([]), sections: [{ heading: "Words", table: { head: ["Word", "Searches", "Cost", ""], rows: [["rye", "900", "$2", "x"]] } }] })); assert.ok(s.includes("rye: Searches 900 · Cost $2 · x"));
});
test("bars as a picture keep their exact figures and hold no code", () => {
  const p = qyBarsPicture("Visits <script>", [{ name: "Search", bp: 6100, text: "61 %" }, { name: "None", bp: 0, text: "0 %" }], "ltr");
  assert.ok(p.includes("61 %") && p.includes("&lt;script&gt;") && !p.includes("<script")); assert.ok(p.includes('width="459"') && p.includes('width="4"'));
});
