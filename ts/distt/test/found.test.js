import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { foChange, foReport, foWay } from "../src/found.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/found.v1.json", import.meta.url), "utf8"));
const plain = (x) => JSON.parse(JSON.stringify(x));
test("How people find you gives the same report as the Python reference on every tier and period", () => {
    for (const c of V.reports) {
        const [rows, tier, period, today, facts] = c.in;
        assert.deepEqual(plain(foReport(rows, tier, period, today, facts)), c.out, `${tier} ${period}`);
    }
    for (const c of V.way)
        assert.equal(foWay(c.in[0], c.in[1]), c.out, c.in[1]);
    for (const c of V.change)
        assert.equal(foChange(c.in[0], c.in[1]), c.out);
    assert.throws(() => foReport([], "plus", "day", 1));
});
