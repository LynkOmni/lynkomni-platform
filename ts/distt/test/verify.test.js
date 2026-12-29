import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyText } from "../src/verify.js";
const vec = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/verify.v1.json`, "utf8"));
test("what is found in a pasted text is the same as the Python reference finds", () => {
    assert.ok(vec.cases.length >= 30);
    for (const c of vec.cases)
        assert.deepEqual(verifyText(c.text), c.found, c.text);
});
