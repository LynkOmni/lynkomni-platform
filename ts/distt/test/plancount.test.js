/** What a layout needs, the set-up order, going back, and a layout from a budget (LL piece 2; ts/src/plancount.ts): counted by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PL_KINDS, plKind, plPut } from "../src/placekinds.js";
import { PlacePlan } from "../src/placeplan.js";
import { PcReturn, pcAny, pcBudget, pcCost, pcKey, pcNeeds, pcSteps } from "../src/plancount.js";
const w = (k) => k, plan = (kind, i = 0) => { const P = new PlacePlan(() => 0, (n) => `Table ${n}`); plPut(P, kind, plKind(kind).templates[i].answers, "x", w); return P; };
test("every template: chairs, sofas and wheelchair places together are exactly its places, and every table has its cover", () => {
    for (const k of PL_KINDS)
        plKind(k).templates.forEach((T, i) => {
            const P = plan(k, i), l = pcNeeds(P);
            if (!pcAny(P)) {
                assert.deepEqual(l, []);
                return;
            }
            const n = (x) => l.filter((y) => y.item === x).reduce((a, y) => a + y.n, 0), marks = P.places().filter((x) => P.part(x.part).marks[x.id.slice(x.part.length + 1)] === "wheelchair").length;
            assert.equal(n("chair") + n("sofa") + marks, P.places().length, `${k} ${T.id}`);
            const tables = P.parts.filter((p) => p.kind === "table");
            assert.equal(n("round_table") + n("long_table"), tables.length);
            assert.equal(n("cover"), tables.length);
            assert.equal(n("plate"), P.places().filter((x) => P.part(x.part).kind === "table").length);
        });
    assert.deepEqual(pcNeeds(plan("cinema")), []);
    assert.deepEqual(pcNeeds(plan("bus")), []);
});
test("a layout counted by hand: 2 round tables for 8, one for 6 with a wheelchair place, a row of 10 with 2 sofas, one seat taken out, a stage", () => {
    const P = new PlacePlan(() => 0, (n) => `Table ${n}`);
    P.b.kind = "wedding";
    P.add("table", 0, 0, { chairs: 8 });
    P.add("table", 400, 0, { chairs: 8 });
    const c = P.add("table", 800, 0, { chairs: 6 }), r = P.add("rows", 0, 600, { seats: [10] });
    P.mark([`${c}:1`], "wheelchair");
    P.mark([`${r}:0-1`, `${r}:0-2`], "sofa");
    P.mark([`${r}:0-10`], "gone");
    P.add("thing", 0, -400, { what: "stage" });
    const l = pcNeeds(P);
    assert.deepEqual(l.map((x) => [pcKey(x), x.n]), [["round_table:6", 1], ["round_table:8", 2], ["chair", 8 + 8 + 5 + 7], ["sofa", 2], ["cover", 3], ["plate", 22], ["stage", 1]]);
    const price = new Map([["round_table:6", 500], ["round_table:8", 700], ["chair", 200], ["sofa", 900], ["cover", 150], ["plate", 30]]), cost = pcCost(l, price);
    assert.equal(cost.total, 500 + 1400 + 5600 + 1800 + 450 + 660);
    assert.deepEqual(cost.none.map((x) => x.item), ["stage"]);
    const s = pcSteps(P);
    assert.equal(s[0].part, P.parts.find((p) => p.what === "stage").id);
    assert.equal(s.at(-1).part, r);
    assert.ok(s.every((x) => x.x >= 0 && x.y >= 0));
    assert.equal(s.find((x) => x.part === c).chairs, 5);
    const R = new PcReturn(() => l);
    assert.equal(R.left().length, 7);
    assert.ok(R.set("chair", 27));
    assert.equal(R.left().find((x) => x.need.item === "chair").n, 1);
    assert.equal(R.set("chair", 29), false);
    for (const x of l)
        R.set(pcKey(x), x.n);
    assert.deepEqual(R.left(), []);
});
test("a budget: only what fits, the cheapest first; when nothing fits it says by how much, and a missing price is named", () => {
    const price = (x) => ({ chair: 200, plate: 50, cover: 300, round_table: 600 + 50 * x.size, long_table: 500 + 40 * x.size }[x.item] ?? 2500), all = pcBudget("wedding", 150, 100_000_00, price, w);
    assert.ok(all.fits.length >= 3);
    for (const f of all.fits) {
        assert.ok(f.P.totals().places >= 150);
        assert.equal(f.total, pcCost(pcNeeds(f.P), new Map(pcNeeds(f.P).map((x) => [pcKey(x), price(x)]))).total);
    }
    const t = all.fits.map((f) => f.total);
    assert.deepEqual(t, [...t].sort((a, b) => a - b));
    const tight = pcBudget("wedding", 150, t[0], price, w);
    assert.equal(tight.fits.length, 1);
    const no = pcBudget("wedding", 150, t[0] - 1, price, w);
    assert.deepEqual([no.fits.length, no.short.by], [0, 1]);
    const gap = pcBudget("wedding", 150, 1e9, (x) => (x.item === "chair" ? undefined : 1), w);
    assert.deepEqual([gap.fits.length, gap.short, gap.none.map((x) => x.item)], [0, null, ["chair"]]);
    assert.deepEqual(pcBudget("wedding", 0, 5, price, w).fits, []);
});
