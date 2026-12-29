import test from "node:test";
import assert from "node:assert/strict";
import { explainHtml, explainLines } from "../src/explain.js";
import type { ExRaw } from "../src/explain.js";
const r = (label: string, act = "", kind: ExRaw["kind"] = "press", off = ""): ExRaw => ({ kind, label, act, off, at: 0 });
const t = (k: string, v?: Record<string, string | number>): string => (v ? `${k}(${Object.values(v).join(",")})` : k), esc = (s: string): string => s.replace(/</g, "&lt;");

test("a screen's own words in its own order; the same thing twice is said once; nothing without words", () => {
  assert.deepEqual(explainLines([r("Pay", "pay"), r("", "x"), r("Pay", "pay2"), r("Pay", "", "fill")]).map((l) => [l.label, l.kind, l.more]), [["Pay", "press", 0], ["Pay", "fill", 0]]);
});
test("more than three of one family are one line with how many more; three stay apart", () => {
  const keys = ["1", "2", "3", "4", "5"].map((k) => r(k, `pin:${k}`)), digits = ["7", "8", "9", "0"].map((k) => r(k, `d${k}`)), three = ["a", "b", "c"].map((k) => r(k, `tab:${k}`));
  assert.deepEqual(explainLines([...keys, ...digits, ...three, r("Lock", "lock")]).map((l) => [l.label, l.more]), [["1", 4], ["7", 3], ["a", 0], ["b", 0], ["c", 0], ["Lock", 0]]);
  const rows = ["Rice", "Beans", "Salt", "Milk"].map((k) => ({ ...r(k, `view:${k}`), look: "BUTTON.row" }));   // the bell opens a page too, but it is not one of the rows
  assert.deepEqual(explainLines([{ ...r("Notifications", "view:bell"), look: "BUTTON.iconbtn" }, ...rows]).map((l) => [l.label, l.more]), [["Notifications", 0], ["Rice", 3]]);
});
test("the panel says nothing is pressed, why something is off, and never runs an act of the screen", () => {
  const html = explainHtml(explainLines([{ ...r("<Pay>", "pay:now", "press", "No internet"), at: 7 }, { ...r("Amount", "", "fill"), at: 8 }]), t, esc);
  assert.ok(html.includes("ex_tap") && html.includes("ex_off(No internet)") && html.includes("&lt;Pay>") && html.includes('data-act="dsh:show:7"') && html.includes("ex_fill")); assert.ok(!html.includes("pay:now"));
  assert.ok(explainHtml([], t, esc).includes("ex_empty"));
});
