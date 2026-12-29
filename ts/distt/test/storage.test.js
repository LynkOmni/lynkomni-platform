import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { storageItemFor, keepValue, keptValue, clearMySettings, refusedKeys, flushKept } from "../src/storage.js";
import { STORAGE } from "../src/storage.generated.js";
const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/storage.v1.json`, "utf8"));
test("every kept key belongs to the same register item as in the Python reference (core/storage.py)", () => {
    for (const c of V.item_for)
        assert.equal(storageItemFor(c.a[0], c.a[1])?.id ?? null, c.expect, JSON.stringify(c.a));
    assert.deepEqual(STORAGE.items.filter((i) => i.kind === "your_choice").map((i) => i.id).sort(), V.clearable);
});
test("unlisted keys are never written; Clear my settings keeps drafts", () => {
    keepValue("tracker.id", "x");
    assert.ok(refusedKeys().includes("tracker.id"));
    keepValue("lynk.draft.note", "half a sentence");
    keepValue("lynkomni.sounds.v1", "{}");
    flushKept();
    assert.equal(clearMySettings() >= 1, true);
    assert.equal(keptValue("lynkomni.sounds.v1"), null);
    assert.equal(keptValue("lynk.draft.note"), "half a sentence");
});
