import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rpEven, rpRead, rpStraight, rpText, rpTilt, rpToCheck, rpValue, type RpWord } from "../src/rianphoto.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/rian-photo.v1.json", import.meta.url), "utf8")) as { values: [string, number | null][]; pictures: { w: number; h: number; grey: number[]; even: number[]; tilt: number; straight: number[] }[]; readings: { a: RpWord[]; b: RpWord[]; read: unknown; check: number[][]; answers: Record<string, string>; text: string | null }[] };
test("photos: figures, light, straightening and readings are the same as in the Python reference", () => {
  for (const [t, v] of V.values) assert.equal(rpValue(t), v, t);
  for (const p of V.pictures) { const e = rpEven(p.w, p.h, p.grey); assert.deepEqual([...e], p.even); assert.equal(rpTilt(p.w, p.h, e), p.tilt); assert.deepEqual([...rpStraight(p.w, p.h, e, p.tilt)], p.straight); }
  for (const c of V.readings) { const r = rpRead(c.a, c.b); assert.deepEqual(r, c.read); if (r.ok) { assert.deepEqual(rpToCheck(r.rows), c.check); assert.equal(rpText(r.rows, c.answers), c.text); } }
});
