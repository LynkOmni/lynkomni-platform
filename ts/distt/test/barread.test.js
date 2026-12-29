import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { barCheck, readBar } from "../src/barread.js";
const CASES = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/barcode.v1.json`, "utf8")).cases;
/** A packet as a camera sees it: turned, small, in shade, noisy, printed in colour, on a patterned table. */
function photo(bars, o = {}) {
    const W = 480, unit = o.size ?? 3, n = bars.length, c = Math.cos(o.turn ?? 0), s = Math.sin(o.turn ?? 0), data = new Uint8ClampedArray(W * W * 4), ink = o.ink ?? [25, 25, 25];
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let y = 0; y < W; y++)
        for (let x = 0; x < W; x++) {
            const px = x - W / 2, py = y - W / 2, u = (c * px + s * py) / unit + n / 2, v = c * py - s * px, i = (y * W + x) * 4, k = Math.floor(u), on = k >= 0 && k < n && Math.abs(v) < 80, paper = u > -11 && u < n + 11 && Math.abs(v) < 100;
            const part = u - k, dark = on ? (bars[k] === "1" ? 1 : 0) : 0, soft = on && part < 0.25 && k > 0 ? (dark + (bars[k - 1] === "1" ? 1 : 0)) / 2 : dark, f = 1 - (o.shade ?? 0) * (x / W), r = (rnd() - 0.5) * (o.noise ?? 0);
            for (let q = 0; q < 3; q++)
                data[i + q] = (paper ? 235 + (ink[q] - 235) * soft : 90 + ((x * 5 + y * 3) % 60)) * f + r;
            data[i + 3] = 255;
        }
    return { data, width: W, height: W };
}
test("every number from the independent encoder is read, upright, upside down, turned and tilted", () => {
    for (const c of CASES)
        for (const turn of [0, Math.PI, Math.PI / 2, 0.12, -0.2, Math.PI + 0.1])
            assert.equal(readBar(photo(c.bars, { turn })), c.number, `${c.number} turned ${turn}`);
});
test("shade, noise, a small picture and coloured ink are read", () => {
    for (const c of CASES)
        for (const o of [{ shade: 0.5 }, { noise: 40 }, { size: 2 }, { ink: [20, 60, 120], shade: 0.3, noise: 20 }])
            assert.equal(readBar(photo(c.bars, o)), c.number, `${c.number} ${JSON.stringify(o)}`);
});
test("a damaged or missing barcode gives nothing, never a wrong number", () => {
    let none = 0;
    const flip = (s, i) => s.slice(0, i) + (s[i] === "1" ? "0" : "1") + s.slice(i + 1);
    for (const c of CASES)
        for (const i of [5, 17, 30, 44, 60]) {
            if (i >= c.bars.length)
                continue;
            const got = readBar(photo(flip(c.bars, i)));
            assert.ok(got === null || got === c.number, `${c.number} read as ${got}`);
            none += got === null ? 1 : 0;
        }
    assert.ok(none > 20);
    assert.equal(readBar(photo("0")), null);
    assert.equal(readBar(photo("0", { noise: 200 })), null);
    assert.equal(readBar({ data: new Uint8ClampedArray(32 * 32 * 4), width: 32, height: 32 }), null);
    assert.ok(barCheck("4006381333931") && !barCheck("4006381333932") && !barCheck("") && !barCheck("40063813339x1"));
});
