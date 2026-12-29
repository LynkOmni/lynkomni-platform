/** Food and drinks to somebody's place: the same steps and answers as core/seat_orders.py (contract/vectors/seat-orders.v1.json). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SoBad, soBring, soClose, soMoved, soOrder, soPaid, soStep } from "../src/seatorder.js";
import type { SoMenu, SoOrder, SoPay } from "../src/seatorder.js";

type Step = [string, ...unknown[]];
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/seat-orders.v1.json", import.meta.url).pathname, "utf8")) as { menu: SoMenu; end: number; cases: { steps: Step[]; out: { why: string; orders: SoOrder[]; menu: SoMenu; bring: object[] }[] }[] };
test("every step gives what core/seat_orders.py gives", () => {
  for (const c of V.cases) {
    let l: SoOrder[] = [], menu = structuredClone(V.menu); c.steps.forEach(([k, ...a], i) => {
      let why = ""; try {
        if (k === "order") { const [o, m] = soOrder(a[0] as string, a[1] as string, a[2] as string, a[3] as Record<string, number>, menu, a[4] as SoPay, a[5] as number, V.end); l = [...l, o]; menu = m; } else if (k === "paid") l = l.map((o) => (o.id === a[0] ? soPaid(o, a[1] as number) : o)); else if (k === "moved") l = soMoved(l, a[0] as string, a[1] as string);
        else if (k === "step") { const n = l.findIndex((o) => o.id === a[0]), [o, m] = soStep(l[n]!, a[1] as "making", menu); l = l.map((x, j) => (j === n ? o : x)); menu = m; } else [l, menu] = soClose(l, menu);
      } catch (x) { if (!(x instanceof SoBad)) throw x; why = x.message; }
      assert.deepEqual(JSON.parse(JSON.stringify({ why, orders: l, menu, bring: soBring(l) })), { why: c.out[i]!.why, orders: c.out[i]!.orders, menu: c.out[i]!.menu, bring: c.out[i]!.bring }, `${k} ${i}`);
    });
  }
});
