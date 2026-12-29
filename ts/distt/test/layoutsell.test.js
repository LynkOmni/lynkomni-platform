import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { lsOffered } from "../src/layoutfit.js";
import { lsFigures, lsOwnWork, lsWorkers } from "../src/layoutsell.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/layout-sell.v1.json", import.meta.url), "utf8")), attempt = (f) => { try {
    return f();
}
catch (e) {
    return e.message;
} };
test("workers, places, own work and figures are the same in both languages", () => {
    for (const [r, a, q, out] of V.workers)
        assert.deepEqual(attempt(() => lsWorkers(r, a, q)), out);
    for (const [l, k, t, out] of V.offered)
        assert.deepEqual(lsOffered(l, k, t), out);
    for (const [a, b, out] of V.own)
        assert.equal(lsOwnWork(a, [b]), out);
    for (const [x, out] of V.figures)
        assert.deepEqual(lsFigures(x[0], x[1], x[2]), out);
});
