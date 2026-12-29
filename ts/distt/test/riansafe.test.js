import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { rsAct, rsFlat, rsFound, rsTopic } from "../src/riansafe.js";
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian-safe.v1.json", import.meta.url)), "utf8"));
test("what a person writes is checked the same as in the reference", () => { for (const [t, flat, found, act] of V.texts) {
    assert.equal(rsFlat(t), flat);
    assert.deepEqual(rsFound(t), found, t);
    assert.equal(rsAct(t), act, t);
} });
test("a question about tax is known in every finished language", () => { for (const [t, lang, want] of V.topics)
    assert.equal(rsTopic(t, lang), want, `${lang} ${t}`); });
