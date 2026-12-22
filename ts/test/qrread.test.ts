import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { qrDecode, readQr, type QrPicture } from "../src/qrread.js";
import { qrMatrix } from "../src/qr.js";

const load = (f: string) => JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/${f}`, "utf8")) as { cases: { text: string; rows: string[] }[] };
const TEXT = "https://pay.lynkomni.com/listings/LOLST-2026-1222-0014";
const rowsOf = (t: string): boolean[][] => qrMatrix(t)!.rows;

/** A picture of a code as a camera would see it: turned, tilted, in shade and noisy, on a patterned table. */
function photo(rows: readonly (readonly boolean[])[], o: { turn?: number; tilt?: number; noise?: number; shade?: number }): QrPicture {
  const W = 400, n = rows.length, scale = 250 / n, c = Math.cos(o.turn ?? 0), s = Math.sin(o.turn ?? 0), data = new Uint8ClampedArray(W * W * 4);
  let seed = 11; const rnd = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const px = x - W / 2, py = y - W / 2, z = 1 + (o.tilt ?? 0) * (px + py * 0.6) / W, u = Math.floor((c * px + s * py) / z / scale + n / 2), v = Math.floor((c * py - s * px) / z / scale + n / 2);
    const inside = u >= 0 && v >= 0 && u < n && v < n, paper = u >= -4 && v >= -4 && u < n + 4 && v < n + 4;
    const g = (inside ? (rows[v]![u] ? 30 : 225) : paper ? 225 : 120 + (((u * 7 + v * 13) % 5) + 5) % 5 * 18) * (1 - (o.shade ?? 0) * x / W) + (rnd() - 0.5) * (o.noise ?? 0), i = (y * W + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = g; data[i + 3] = 255;
  }
  return { data, width: W, height: W };
}

test("codes from two independent encoders read back exactly", () => {
  for (const c of load("qr.v1.json").cases) assert.equal(qrDecode(c.rows.map((r) => [...r].map((x) => x === "1"))), c.text);
  for (const c of load("qr-read.v1.json").cases) assert.equal(qrDecode(c.rows.map((r) => [...BigInt(`0x${r}`).toString(2).slice(1)].map((x) => x === "1"))), c.text);
});
test("a camera picture reads whichever way the code is held", () => {
  for (const o of [{}, { turn: 0.5 }, { turn: Math.PI }, { turn: 1.8, shade: 0.4 }, { tilt: 0.2, turn: 0.2 }, { tilt: -0.25, turn: -0.4, noise: 30 }, { noise: 90, shade: 0.5 }])
    assert.equal(readQr(photo(rowsOf(TEXT), o)), TEXT, JSON.stringify(o));
});
test("a damaged code is repaired or refused, never read wrongly", () => {
  const spoil = (k: number): string | null => { const r = rowsOf(TEXT).map((x) => [...x]), n = r.length; for (let y = n - k; y < n; y++) for (let x = n - k; x < n; x++) r[y]![x] = false; return qrDecode(r); };
  assert.equal(spoil(6), TEXT);
  for (let k = 7; k < 24; k++) assert.ok([TEXT, null].includes(spoil(k)), `damage of ${k}`);
});
test("a picture without a code gives nothing", () => {
  assert.equal(readQr(photo([[false]], { noise: 120 })), null);
  assert.equal(readQr({ data: new Uint8ClampedArray(64 * 64 * 4), width: 64, height: 64 }), null);
});
