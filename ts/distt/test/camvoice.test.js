/** The owner's own words for LynkCCTV's spoken warning, worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { voHeard, voWav } from "../src/camvoice.js";
test("a recording is an ordinary sound file", () => {
    const w = voWav([new Float32Array([0, 1]), new Float32Array([-1, 2, 0.5])], 16_000), v = new DataView(w.buffer);
    assert.equal(w.length, 44 + 10);
    assert.equal(new TextDecoder().decode(w.slice(0, 4)) + new TextDecoder().decode(w.slice(8, 12)), "RIFFWAVE");
    assert.deepEqual([v.getUint32(24, true), v.getUint32(28, true), v.getUint16(22, true), v.getUint32(40, true)], [16_000, 32_000, 1, 10]);
    assert.deepEqual([0, 1, 2, 3, 4].map((i) => v.getInt16(44 + i * 2, true)), [0, 32_767, -32_767, 32_767, 16_384]); // louder than possible is cut, never turned round
});
test("silence, a cough and a hum too low are not words", () => {
    const loud = (s, a = 0.2) => new Float32Array(Math.round(8000 * s)).map((_, i) => (i % 2 ? a : -a)), still = new Float32Array(8000);
    assert.equal(voHeard([still], 8000), false);
    assert.equal(voHeard([still, loud(0.5), still], 8000), false);
    assert.equal(voHeard([loud(3, 0.01)], 8000), false);
    assert.equal(voHeard([loud(0.5), still, loud(0.6)], 8000), true);
});
