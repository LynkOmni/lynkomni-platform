import { test } from "node:test"; import assert from "node:assert/strict"; import { rwCode, rwHtml, rwParts, rwPlain, rwChart } from "../src/rianrich.js";
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
test("headings, lists, tables, quotes and code are drawn, and words stay words", () => {
  const text = "## Plan\nFirst **call** Contoso.\nThen wait.\n\n- one\n- *two*\n\n1. a\n2. b\n\n| Name | Owed |\n|---|---:|\n| Contoso | 1,200 |\n| Fabrikam |\n\n> kept\n> together\n\n```\nlet x = 1 < 2;\n```\nEnd.";
  assert.deepEqual(rwParts(text).map((p) => p.kind), ["h", "p", "ul", "ol", "table", "quote", "code", "p"]); const h = rwHtml(text, esc, (n) => `[copy ${n}]`);
  for (const x of ["<h4 dir=\"auto\">Plan</h4>", "First <strong>call</strong> Contoso.<br>Then wait.", "<em>two</em>", "<td dir=\"auto\">1,200</td>", "<td dir=\"auto\"></td>", "kept<br>together", "let x = 1 &lt; 2;", "[copy 0]"]) assert.ok(h.includes(x), x);
  assert.equal(rwCode(text, 0), "let x = 1 < 2;"); assert.equal(rwCode(text, 1), ""); assert.ok(rwPlain(text).startsWith("Plan\nFirst call Contoso.\nThen wait.\none\ntwo\n1. a\n2. b\nName \u00b7 Owed"));
});
test("sums, names and money are never taken for marks, and nothing an answer holds becomes page code or a web load", () => {
  for (const x of ["3 * 4 * 5 = 60", "snake_case_name and __init__x", "Pay 5 * 2 now", "29. Dezember", "-5 degrees", "INV-201 | paid"]) assert.equal(rwHtml(x, esc), `<div class="rn-rich" dir="auto"><p dir="auto">${esc(x)}</p></div>`, x);
  const PIC = ["https://evil.example/p", "png"].join(".");
  const bad = rwHtml(`<img src=x onerror=alert(1)> [site](https://evil.example/a) ![p](${PIC}) **<b>**\n\`\`\`\n</code><script>1</script>\n\`\`\``, esc); assert.ok(!/<img|<script|<a |href|src=(?!x)/.test(bad)); assert.ok(bad.includes("site (https://evil.example/a)"));
  assert.equal(rwParts("").length, 0); assert.equal(rwParts("```\nopen")[0]!.kind, "code"); assert.deepEqual(rwParts("3. c\n4. d"), [{ kind: "ol", items: ["c", "d"], start: 3 }]);
});
test("a table is drawn as bars that carry the very figures of the table, and only where there are figures", () => {
  const value = (c: string): number | null => (/^[0-9][0-9,.]*( RWF)?$/.test(c) ? Number(c.replace(/[^0-9.]/g, "")) : null), T = "| Name | Owed |\n|---|---|\n| Ama | 1,200 RWF |\n| **Jean** | 300 RWF |";
  const c = rwChart(T, value)!; assert.equal(c.title, "Owed"); assert.deepEqual(c.bars, [{ label: "Ama", says: "1,200 RWF", size: 100 }, { label: "Jean", says: "300 RWF", size: 25 }]); assert.deepEqual([c.kinds, c.shares, c.total], [["bars", "shares"], [80, 20], -1]);
  assert.equal(rwChart("| A | B |\n|---|---|\n| x | y |\n| z | - |", value), null); assert.equal(rwChart("No table", value), null);
});
test("a chart as a line or as shares: one unit only, the total row is no share, the shares add up to 100", () => {
  const value = (x: string): number | null => (/^\D*[\d,]+\D*$/.test(x) ? Number(x.replace(/[^\d]/g, "")) : null);
  const M = "| Month | Sales | Costs |\n|---|---|---|\n| May | 100 RWF | 40 |\n| June | 100 RWF | 50 |\n| July | 100 RWF | 60 |\n| All | 300 RWF | 150 |", c = rwChart(M, value)!;
  assert.deepEqual(c.cols, ["Sales", "Costs"]); assert.equal(c.total, 3); assert.deepEqual(c.bars.map((b) => b.size), [100, 100, 100, 0]); assert.deepEqual(c.shares, [34, 33, 33]); assert.deepEqual(c.kinds, ["bars", "line", "shares"]);
  const d = rwChart(M, value, 1)!; assert.equal(d.title, "Costs"); assert.deepEqual(d.shares, [27, 33, 40]); assert.equal(rwChart(M, value, 9)!.title, "Costs");
  assert.equal(rwChart("| A | Owed |\n|---|---|\n| Ama | 500 RWF |\n| Jean | 300 USD |", value), null);
  assert.deepEqual(rwChart("| A | Part |\n|---|---|\n| Ama | 50% |\n| Jean | 30% |", value)!.kinds, ["bars"]);
});
