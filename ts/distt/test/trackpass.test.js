import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { passAdd, passCheck, passFromEpcis, passJoin, passKey, passStart, passToEpcis } from "../src/trackpass.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/tracking-pass.v1.json", import.meta.url), "utf8"));
test("every pass is judged exactly as the reference judges it", async () => { for (const c of V.checks)
    assert.deepEqual(await passCheck(c.pass, V.now), c.out, c.name); assert.ok(V.checks.length > 50); });
test("two copies become one, or say where they part", () => { for (const c of V.joins) {
    const r = passJoin(c.a, c.b);
    assert.deepEqual("pass" in r ? { lines: r.pass.lines.length } : r, c.out);
} });
test("the open standard is read and written the same way", () => {
    assert.deepEqual(passToEpcis(V.checks[0].pass), V.written);
    for (const c of V.epcis) {
        if (c.out.why)
            assert.throws(() => passFromEpcis(c.doc), new RegExp(c.out.why));
        else
            assert.deepEqual(passFromEpcis(c.doc), c.out);
    }
});
test("a company with its own key adds a line, and hands the goods to the next", async () => {
    const a = await passKey(), b = await passKey();
    let p = await passAdd(passStart("https://a.example/1", { pieces: 1 }), a, "A", "created", "2026-12-20T10:00:00Z", { country: "KE" });
    p = await passAdd(p, a, "A", "handed_over", "2026-12-20T11:00:00Z", { to: b.key });
    assert.equal((await passCheck(p, V.now)).holder, b.key);
    p = await passAdd(p, b, "B", "delivered", "2026-12-21T11:00:00Z");
    assert.deepEqual([(await passCheck(p, V.now)).result, p.lines.length], ["intact", 3]);
    await assert.rejects(passAdd(p, b, "B", "held", "2026-12-22T11:00:00Z"), /after_end/);
    await assert.rejects(passAdd(passStart("x", {}), a, "A", "created", "2026-12-20T10:00:00Z"), /shape/);
});
