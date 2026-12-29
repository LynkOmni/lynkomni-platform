import { test } from "node:test";
import assert from "node:assert/strict";
import { fromLatin, utf8 } from "../src/bytes.js";
import { zip } from "../../ts/src/outputs.js";
import { SEE, seeInto, type Seen } from "../src/see.js";
import { FILES } from "./files.js";
const real = (k: keyof typeof FILES): Promise<Seen> => seeInto(Uint8Array.from(atob(FILES[k]), (c) => c.charCodeAt(0))), says = (s: Seen): string[] => s.blocks.map((b) => b.t === "table" ? `${b.name}|${b.rows.map((r) => r.join(";")).join("/")}` : `${b.t}:${b.s}`);

test("A letter from a word program: headings, lists, the table and every alphabet", async () => {
  const s = await real("docx"); assert.equal(s.kind, "words"); assert.deepEqual(says(s), ["h:Price list 2027", "p:Dear Ms Müller, these prices hold until 31 March. Ærlig talt, garçon, Größe, 5 €.", "li:Paper, 500 sheets", "li:Ink, blue", "|Item;Pieces;Price/Paper;40;$ 5.20/Ink & pens;12;$ 14.00", "h:Delivery", "p:We deliver in three days. Привет, 你好, مرحبا."]);
});
test("A table from two office programs: days as days, no dust behind the numbers, and a hidden sheet stays unseen", async () => {
  const x = await real("xlsx"), o = await real("ods"); assert.deepEqual([x.kind, o.kind], ["table", "table"]); assert.deepEqual(says(x), ["Orders|Date;Customer;Total;Share/2026-12-24;Asha Foods;1250.1;25.5%/2026-12-25;Größe GmbH;0.3;100%/;;;;;far/TRUE", "Second|2026-03-01 14:30"]); assert.match(says(o)[0]!, /2026-12-24;Asha Foods;1250\.1;25\.5%/); assert.ok(!says(o).join().includes("secret"));
});
test("A PDF: words by their place on the page, two pages, own letters, and Arabic in its reading order", async () => {
  assert.deepEqual(says(await real("pdf")), ["h:1", "p:Invoice 2041", "p:Dear customer, thank you for (your) order.\nIt arrives on Tuesday, before noon.", "p:Total: 1,250.00 USD Größe 5", "h:2", "p:Second page"]); assert.deepEqual(says(await real("fonts")), ["p:Müller", "p:Привет, 25 مرحبا, Größe 5 €."]); /* the page looks the same with the number before or after the Arabic word */ assert.equal((await real("locked")).kind, "locked");
});
test("Slides, plain text, tables as text, and any other packed file", async () => {
  const slide = (t: string): string => `<p:sld><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:sld>`, deck = await seeInto(zip([["ppt/presentation.xml", "<p/>"], ["ppt/slides/slide10.xml", slide("Last")], ["ppt/slides/slide2.xml", slide("Open &amp; close")]])); assert.deepEqual([deck.pages, ...says(deck)], [2, "h:1", "p:Open & close", "h:2", "p:Last"]);
  assert.deepEqual(says(await seeInto(utf8("Name;Town\n\"Mensah; Ama\";Kumasi\n"), "list.csv")), ["|Name;Town/Mensah; Ama;Kumasi"]); assert.deepEqual(says(await seeInto(fromLatin("Gr\xfc\xdfe\n\nZwei"), "note.txt")), ["p:Grüße", "p:Zwei"]); assert.deepEqual(says(await seeInto(zip([["a/b.txt", "x"], ["c.bin", "y"]]), "x.zip")), ["li:a/b.txt", "li:c.bin"]);
  for (const [b, n] of [[new Uint8Array([1, 0, 2, 0]), "x.txt"], [utf8("MZ program"), "setup.exe"], [new Uint8Array(0), "nothing.pdf"], [utf8("PK\x03\x04 broken"), "x.docx"], [utf8("%PDF-1.7 broken"), "x.pdf"]] as [Uint8Array, string][]) assert.ok(["none", "pages"].includes((await seeInto(b, n)).kind) && !(await seeInto(b, n)).blocks.length, n);
});
test("A file made to fill or stop the machine costs little and is cut at the limit", async () => {
  const pack = async (n: number): Promise<Uint8Array> => new Uint8Array(await new Response(new Blob([new Uint8Array(n).fill(65)]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()), bomb = await pack(80 * 1024 * 1024), head = utf8(`%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj 2 0 obj <</Type/Pages/Kids[3 0 R]>> endobj 3 0 obj <</Type/Page/Contents 4 0 R>> endobj 4 0 obj <</Filter/FlateDecode/Length ${bomb.length}>> stream\n`), all = new Uint8Array(head.length + bomb.length + 20); all.set(head); all.set(bomb, head.length); all.set(utf8("\nendstream endobj"), head.length + bomb.length);
  const many = (s: string, n: number): string => s.repeat(n), doc = (x: string): Uint8Array => zip([["word/document.xml", x]]); const slow: [string, Uint8Array][] = [["bomb", all], ["objects", utf8("%PDF-1.4 " + many("1 0 obj ", 300_000))], ["streams", utf8("%PDF-1.4 " + many("7 0 obj stream ", 200_000))], ["comments", doc(many("<!--", 400_000))], ["marks", doc(many("<!a ", 400_000))], ["open", doc(many("<w:tbl><w:tr><w:tc>", 100_000))], ["attrs", doc(many("<w:p ", 300_000))], ["ranges", utf8("%PDF-1.4 " + many("beginbfrange<0000><ffff><0041>endbfrange ", 1000))]];
  for (const [n, b] of slow) { const at = Date.now(); await seeInto(b, n); assert.ok(Date.now() - at < 4000, `${n} ${Date.now() - at}`); } const long = await seeInto(utf8(many("many words ", 50_000)), "x.txt"); assert.equal(long.cut, true); assert.ok(says(long).join("").length <= SEE.chars + 10); const wide = await seeInto(utf8(many("a;b\n", 5000)), "x.csv"); assert.equal(wide.cut, true); assert.equal((wide.blocks[0] as { rows: unknown[] }).rows.length, SEE.rows);
});
