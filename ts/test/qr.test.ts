import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { qrMatrix, qrSvg, QR_MAX_BYTES } from "../src/qr.js";

const root = `${process.cwd()}/..`;
const vec = JSON.parse(readFileSync(join(root, "contract", "vectors", "qr.v1.json"), "utf8")) as { cases: { text: string; version: number; mask: number; rows: string[] }[] };
const rows = (m: boolean[][]): string[] => m.map((r) => r.map((c) => (c ? "1" : "0")).join(""));

test("the QR matrix is the standard's for every vector, with the same mask (an independent encoder made them)", () => {
  for (const c of vec.cases) {
    const forced = qrMatrix(c.text, c.mask)!;
    assert.equal(forced.version, c.version, c.text);
    assert.deepEqual(rows(forced.rows), c.rows, `${c.text}: matrix with mask ${c.mask}`);
    const auto = qrMatrix(c.text)!;
    assert.equal(auto.mask, c.mask, `${c.text}: the penalty rules choose the same mask`);
  }
});

test("a text too long for version 10 gives no QR, and the SVG is one currentColor path with its name", () => {
  assert.equal(qrMatrix("a".repeat(QR_MAX_BYTES)) !== null, true);
  assert.equal(qrMatrix("a".repeat(QR_MAX_BYTES + 1)), null);
  const svg = qrSvg("https://x.com/LynkOmni", "QR code", (s) => s);
  assert.match(svg, /^<svg class="qr-code"[^>]*role="img" aria-label="QR code"/);
  assert.match(svg, /fill="currentColor"/);
  assert.equal(qrSvg("a".repeat(400), "x", (s) => s), "");
});
