import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { sbBill, sbClose, sbDispute, sbDue, sbPaid, sbRemind, sbSettle, sbState, sbWaits } from "../src/sellerbill.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/seller-bill.v1.json", import.meta.url), "utf-8"));
test("the same bill as the reference, step by step", () => {
    for (const r of V.runs) {
        assert.deepEqual(sbClose(r.lines, r.least), r.close);
        let b = sbBill("s", "2026-12", "USD", r.lines, V.at);
        for (const [what, a, why, due, waits, now, state, remind] of r.steps) {
            let got = "";
            const x = a[0];
            try {
                b = what === "dispute" ? sbDispute(b, x, a[1]) : what === "settle" ? sbSettle(b, x, a[1], a[2]) : sbPaid(b, x, a[1]);
            }
            catch (e) {
                got = e.message;
            }
            assert.deepEqual([got, sbDue(b), sbWaits(b), sbState(b, now), sbRemind(b, now)], [why, due, waits, state, remind]);
        }
    }
});
