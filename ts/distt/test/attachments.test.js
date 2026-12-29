/** The attachment engine agrees with core/attachments.py on every shared case (contract/vectors/attachments.v1.json). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as A from "../src/attachments.js";
import { ATTACHMENTS as R } from "../src/attachments.generated.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/attachments.v1.json", import.meta.url), "utf8"));
const bytes = (h) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const tried = (f) => { try {
    return { value: f() };
}
catch {
    return { error: true };
} };
test("menus, file pictures and what the bytes say", () => {
    for (const c of V.menu)
        assert.deepEqual(A.attachMenu(R, c), c.expect, JSON.stringify([c.place, c.role, c.online, c.has]));
    for (const c of V.tile)
        assert.deepEqual(A.fileTile(R, c.name), c.expect, c.name);
    for (const c of V.kind)
        assert.equal(A.kindOfBytes(R, bytes(c.hex)), c.expect, c.hex);
});
test("every judgement", () => {
    assert.ok(V.judge.length > 900);
    for (const c of V.judge)
        assert.deepEqual(A.judgeFile(R, c.name, bytes(c.hex), c.size, c.limit, c.own), c.expect, `${c.name} ${c.hex} ${c.size}`);
    for (const c of V.limit)
        assert.equal(A.attachLimitMb(R, c.role, c.tier), c.expect);
});
test("uploads, badges, sent before, versions and requests", () => {
    for (const c of V.upload)
        assert.deepEqual(A.uploadState(R, c.size, c.got, c.failed), c.expect, JSON.stringify(c));
    for (const c of V.wifi)
        assert.equal(A.asksWifi(R, c.size, c.wifi, c.chosen), c.expect);
    for (const c of V.badges)
        assert.deepEqual(A.fileBadges(R, c.file, c.today), c.expect);
    for (const c of V.before)
        assert.equal(A.sentBefore(c.sha, c.sent), c.expect);
    for (const c of V.versions)
        assert.deepEqual(tried(() => A.fileVersions(c.files)), c.expect);
    for (const c of V.requests)
        assert.deepEqual(tried(() => A.fileRequestState(R, c)), c.expect, JSON.stringify(c));
});
test("what a person adds for LynkSupport, and card numbers in files", () => {
    for (const c of V.context)
        assert.deepEqual(A.contextProblems(R, c.kind, c.facts, c.consent), c.expect, JSON.stringify(c));
    for (const c of V.secret)
        assert.equal(A.secretRule(R, c.name), c.expect, c.name);
});
