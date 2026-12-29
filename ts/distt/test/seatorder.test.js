/** Food and drinks to somebody's place: the same steps and answers as core/seat_orders.py (contract/vectors/seat-orders.v1.json). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SoBad, soBring, soClose, soMoved, soOrder, soPaid, soStep } from "../src/seatorder.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/seat-orders.v1.json", import.meta.url).pathname, "utf8"));
test("every step gives what core/seat_orders.py gives", () => {
    for (const c of V.cases) {
        let l = [], menu = structuredClone(V.menu);
        c.steps.forEach(([k, ...a], i) => {
            let why = "";
            try {
                if (k === "order") {
                    const [o, m] = soOrder(a[0], a[1], a[2], a[3], menu, a[4], a[5], V.end);
                    l = [...l, o];
                    menu = m;
                }
                else if (k === "paid")
                    l = l.map((o) => (o.id === a[0] ? soPaid(o, a[1]) : o));
                else if (k === "moved")
                    l = soMoved(l, a[0], a[1]);
                else if (k === "step") {
                    const n = l.findIndex((o) => o.id === a[0]), [o, m] = soStep(l[n], a[1], menu);
                    l = l.map((x, j) => (j === n ? o : x));
                    menu = m;
                }
                else
                    [l, menu] = soClose(l, menu);
            }
            catch (x) {
                if (!(x instanceof SoBad))
                    throw x;
                why = x.message;
            }
            assert.deepEqual(JSON.parse(JSON.stringify({ why, orders: l, menu, bring: soBring(l) })), { why: c.out[i].why, orders: c.out[i].orders, menu: c.out[i].menu, bring: c.out[i].bring }, `${k} ${i}`);
        });
    }
});
