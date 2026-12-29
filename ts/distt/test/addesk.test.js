/** The Report this ad desk agrees with core/ad_desk.py on every step (contract/vectors/ad-desk.v1.json). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AdDesk } from "../src/addesk.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/ad-desk.v1.json", import.meta.url), "utf8"));
test("every step of every run", () => {
    let n = 0;
    for (const run of V.runs) {
        const d = new AdDesk();
        for (const r of run) {
            const [k, ...a] = r.do;
            const got = k === "look" ? [d.stoppedLately(a[0], a[1]), d.lookAt(a[0], a[1])] : (d[k](...a) ?? "");
            assert.deepEqual(got, r.answer, JSON.stringify(r.do));
            assert.deepEqual(d.waiting(), r.waiting, JSON.stringify(r.do));
            for (const [id, x] of d.ads) {
                assert.equal(x.due, r.due[id]);
                assert.deepEqual(d.toldAdvertiser(id), r.advertiser[id]);
                assert.equal(d.toldShop(id, "s1"), r.shop[id]);
                n += 1;
            }
        }
    }
    assert.ok(n > 60);
});
