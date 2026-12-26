/** A PDF drawing as a picture, and a photo made straight (ts/src/planpdf.ts, planstraight.ts): what is drawn, what is left out, and what is refused. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { px85, pxPage } from "../src/planpdf.js";
import type { PxPen } from "../src/planpdf.js";
import { psAt, psDraw, psFair, psMap, psSize } from "../src/planstraight.js";
import type { PsPoint } from "../src/planstraight.js";

const bytes = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255), text = (b: Uint8Array): string => Array.from(b, (c) => String.fromCharCode(c)).join("");
const pen = (): PxPen & { did: string[] } => { const did: string[] = [], w = (n: string) => (...a: unknown[]): void => { did.push([n, ...a.map((x) => (typeof x === "number" ? Math.round(x * 100) / 100 : x))].join(" ")); }; return { did, save: w("save"), restore: w("restore"), transform: w("cm"), beginPath: w("new"), moveTo: w("m"), lineTo: w("l"), bezierCurveTo: w("c"), closePath: w("h"), stroke: w("S"), fill: w("f"), clip: w("W"), lineWidth: 1, strokeStyle: "", fillStyle: "" }; };
const DRAW = "q 1 0 0 1 10 20 cm 0 0 30 40 re S BT /F1 12 Tf (Private name ET ) Tj ET 5 5 m 9 9 l S Q /P1 Do", file = (body: string, page = "/MediaBox [0 0 200 100]", more = ""): Uint8Array => bytes(`%PDF-1.4\n1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj\n2 0 obj <</Type /Pages /Kids [3 0 R] /Count 1 ${page}>> endobj\n3 0 obj <</Type /Page /Parent 2 0 R /Contents 4 0 R /Resources <</XObject <</P1 5 0 R>>>>>> endobj\n${body}\n${more}\ntrailer <</Root 1 0 R>>`);
const stream = (n: number, dict: string, s: string): string => `${n} 0 obj <<${dict} /Length ${s.length}>> stream\n${s}\nendstream endobj`, pack = async (s: string): Promise<string> => text(new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()));
const FORM = stream(5, "/Type /XObject /Subtype /Form /BBox [0 0 9 9] /Matrix [2 0 0 2 0 0]", "1 0 0 rg 0 0 1 1 re f");
const drawn = async (b: Uint8Array): Promise<string[]> => { const p = await pxPage(b); assert.ok(p); const P = pen(); await p!.draw(P, 1, async () => null); return P.did; };

test("lines, shapes and parts inside parts are drawn; no word is", async () => {
  const a = await drawn(file(stream(4, "", DRAW), undefined, FORM)); assert.ok(a.includes("cm 1 0 0 -1 0 100")); assert.ok(a.includes("m 0 0") && a.includes("l 30 40") && a.includes("l 9 9")); assert.equal(a.filter((x) => x === "S").length, 2); assert.ok(a.includes("cm 2 0 0 2 0 0") && a.includes("f nonzero")); assert.ok(!a.join().includes("Private")); assert.equal(a.filter((x) => x === "save").length, a.filter((x) => x === "restore").length);
  const b = await drawn(file(stream(4, "/Filter /FlateDecode", await pack(DRAW)), undefined, FORM)); assert.deepEqual(b, a);
  const one = "<</Type /Page /Parent 2 0 R /Contents 4 0 R /Resources <</XObject <</P1 5 0 R>>>>>>", packed = `3 0 ${one}`, c = await drawn(bytes(`%PDF-1.5\n1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj\n2 0 obj <</Type /Pages /Kids [3 0 R] /MediaBox [0 0 200 100]>> endobj\n${stream(4, "", DRAW)}\n${FORM}\n${stream(6, "/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode", await pack(packed))}`)); assert.deepEqual(c, a);
});
test("a page on its side is turned, and its size with it", async () => { const p = await pxPage(file(stream(4, "", DRAW), "/MediaBox [0 0 200 100] /Rotate 90")); assert.deepEqual([p!.w, p!.h], [100, 200]); const P = pen(); await p!.draw(P, 1, async () => null); assert.ok(P.did.includes("cm 0 1 1 0 0 0")); });
test("a locked file, another file and a part that calls itself never hang or guess", async () => {
  assert.equal(await pxPage(file(stream(4, "", DRAW), undefined, "9 0 obj <<>> endobj trailer <</Encrypt 9 0 R>>")), null); assert.equal(await pxPage(bytes("hello")), null); assert.equal(await pxPage(bytes("%PDF-1.4\n")), null);
  const a = await drawn(file(stream(4, "", "/P1 Do"), undefined, stream(5, "/Subtype /Form", "/P1 Do 0 0 1 1 re f"))); assert.ok(a.length < 200); await drawn(file(stream(4, "/Filter /FlateDecode", "not packed"))); await drawn(file(stream(4, "", "Q Q Q ] >> ) 1 2 3 re f << /a"))); assert.equal(text(px85(bytes("87cURD]i,\"Ebo80~>"))), "Hello World!");
});
const C: PsPoint[] = [[0.2, 0.1], [0.8, 0.2], [0.95, 0.9], [0.05, 0.85]];
test("the four corners of the paper become the four corners of the picture, and straight lines stay straight", () => {
  const m = psMap(C)!; for (const [i, u, v] of [[0, 0, 0], [1, 1, 0], [2, 1, 1], [3, 0, 1]] as const) { const p = psAt(m, u, v); assert.ok(Math.hypot(p[0] - C[i]![0], p[1] - C[i]![1]) < 1e-9); }
  const [a, b, c] = [psAt(m, 0.1, 0.3), psAt(m, 0.5, 0.3), psAt(m, 0.9, 0.3)]; assert.ok(Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-9); assert.deepEqual(psMap([[0, 0], [1, 0], [1, 1], [0, 1]])!.map((x) => Math.round(x * 1e9) / 1e9 + 0), [1, 0, 0, 0, 1, 0, 0, 0]);
});
test("corners in the wrong order are refused, and nothing is drawn", () => { const bad: PsPoint[] = [C[0]!, C[2]!, C[1]!, C[3]!]; assert.equal(psFair(bad), false); assert.equal(psDraw(new Uint8ClampedArray(16), 2, 2, bad, 2, 2), null); assert.deepEqual(psSize([[0, 0], [1, 0], [1, 1], [0, 1]], 2800, 1400), [1400, 700]); const s = Uint8ClampedArray.from([0, 0, 0, 255, 200, 0, 0, 255, 0, 0, 0, 255, 200, 0, 0, 255]); assert.deepEqual([...psDraw(s, 2, 2, [[0, 0], [1, 0], [1, 1], [0, 1]], 2, 2)!].filter((_, i) => i % 4 === 0), [0, 200, 0, 200]); });
